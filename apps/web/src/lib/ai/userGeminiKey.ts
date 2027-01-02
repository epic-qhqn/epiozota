import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { getDataDir, getDb } from "../db/sqlite";

export interface ScannedGeminiModel {
  id: string;
  display_name: string;
  tier: "lowest" | "standard" | "pro";
  is_lowest: boolean;
  supports_vision: boolean;
  input_token_limit?: number | null;
  output_token_limit?: number | null;
}

export interface UserAiSettingsRow {
  user_id: string;
  encrypted_api_key: string;
  key_hint: string;
  selected_model: string;
  default_lowest_model: string;
  available_models: ScannedGeminiModel[];
  is_valid: boolean;
  last_scanned_at: string | null;
  updated_at: string;
}

function getEncryptionKey(): Buffer {
  const envSecret = (process.env.GEMINI_KEY_ENCRYPTION_SECRET || "").trim();
  if (envSecret) {
    return crypto.createHash("sha256").update(envSecret, "utf8").digest();
  }
  const secretPath = path.join(getDataDir(), ".ai_key_secret");
  try {
    if (fs.existsSync(secretPath)) {
      const hex = fs.readFileSync(secretPath, "utf8").trim();
      if (/^[0-9a-f]{64}$/i.test(hex)) {
        return Buffer.from(hex, "hex");
      }
    }
  } catch {
    // regenerate below if unreadable
  }
  const fresh = crypto.randomBytes(32);
  fs.mkdirSync(path.dirname(secretPath), { recursive: true });
  fs.writeFileSync(secretPath, fresh.toString("hex"), { encoding: "utf8", mode: 0o600 });
  return fresh;
}

export function encryptApiKey(plainKey: string): string {
  const key = getEncryptionKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const enc = Buffer.concat([cipher.update(plainKey, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `v1:${iv.toString("hex")}:${tag.toString("hex")}:${enc.toString("hex")}`;
}

export function decryptApiKey(payload: string): string {
  const parts = (payload || "").split(":");
  if (parts.length !== 4 || parts[0] !== "v1") {
    throw new Error("Invalid encrypted key format");
  }
  const [, ivHex, tagHex, dataHex] = parts;
  const key = getEncryptionKey();
  const decipher = crypto.createDecipheriv("aes-256-gcm", key, Buffer.from(ivHex, "hex"));
  decipher.setAuthTag(Buffer.from(tagHex, "hex"));
  const dec = Buffer.concat([
    decipher.update(Buffer.from(dataHex, "hex")),
    decipher.final(),
  ]);
  return dec.toString("utf8");
}

export function maskApiKey(plainKey: string): string {
  const clean = (plainKey || "").trim();
  if (clean.length <= 10) return clean ? "***" : "";
  return `${clean.slice(0, 6)}...${clean.slice(-4)}`;
}

export function extractApiKeyFromText(raw: string): string {
  const text = (raw || "").trim();
  if (!text) return "";

  // Try JSON format: {"api_key":"..."} / {"gemini_api_key":"..."} / {"GEMINI_API_KEY":"..."}
  if (text.startsWith("{")) {
    try {
      const obj = JSON.parse(text) as Record<string, unknown>;
      for (const k of ["api_key", "gemini_api_key", "GEMINI_API_KEY", "GOOGLE_API_KEY", "key"]) {
        const v = obj[k];
        if (typeof v === "string" && v.trim()) {
          return v.trim();
        }
      }
    } catch {
      // fall through to line/raw parsing
    }
  }

  // Try .env style lines
  const lines = text.split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const match = trimmed.match(/^(?:export\s+)?(?:GEMINI_API_KEY|GOOGLE_API_KEY|API_KEY)\s*=\s*(.+)$/i);
    if (match) {
      return match[1].trim().replace(/^['"]|['"]$/g, "").trim();
    }
  }

  // Fallback: first non-empty non-comment token
  const firstLine = lines.map((l) => l.trim()).find((l) => l && !l.startsWith("#")) || "";
  return firstLine.replace(/^['"]|['"]$/g, "").trim();
}

export function getUserAiSettingsRow(userId: string): UserAiSettingsRow | null {
  const row = getDb()
    .prepare(
      `SELECT user_id, encrypted_api_key, key_hint, selected_model, default_lowest_model,
              available_models_json, is_valid, last_scanned_at, updated_at
       FROM user_ai_settings WHERE user_id = ?`
    )
    .get(userId) as
    | {
        user_id: string;
        encrypted_api_key: string;
        key_hint: string;
        selected_model: string;
        default_lowest_model: string;
        available_models_json: string;
        is_valid: number;
        last_scanned_at: string | null;
        updated_at: string;
      }
    | undefined;

  if (!row) return null;
  let models: ScannedGeminiModel[] = [];
  try {
    const parsed = JSON.parse(row.available_models_json || "[]");
    if (Array.isArray(parsed)) models = parsed;
  } catch {
    models = [];
  }

  return {
    user_id: row.user_id,
    encrypted_api_key: row.encrypted_api_key,
    key_hint: row.key_hint || "",
    selected_model: row.selected_model || "",
    default_lowest_model: row.default_lowest_model || "",
    available_models: models,
    is_valid: Boolean(row.is_valid),
    last_scanned_at: row.last_scanned_at || null,
    updated_at: row.updated_at,
  };
}

export function getUserDecryptedAiConfig(userId: string): {
  apiKey: string;
  model: string;
  defaultLowestModel: string;
  keyHint: string;
} | null {
  const row = getUserAiSettingsRow(userId);
  if (!row || !row.is_valid || !row.encrypted_api_key) return null;
  try {
    const apiKey = decryptApiKey(row.encrypted_api_key);
    if (!apiKey) return null;
    const model = row.selected_model || row.default_lowest_model || "";
    if (!model) return null;
    return {
      apiKey,
      model,
      defaultLowestModel: row.default_lowest_model || model,
      keyHint: row.key_hint,
    };
  } catch {
    return null;
  }
}
