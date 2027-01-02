import { NextResponse } from "next/server";
import { z } from "zod";
import { getSystemSettings } from "@/lib/admin/adminService";
import {
  decryptApiKey,
  encryptApiKey,
  extractApiKeyFromText,
  getUserAiSettingsRow,
  maskApiKey,
  type ScannedGeminiModel,
} from "@/lib/ai/userGeminiKey";
import { getCurrentUser } from "@/lib/auth/session";
import { getDb } from "@/lib/db/sqlite";
import { getParserBaseUrl } from "@/lib/exam/exams";

const ScanBodySchema = z.object({
  api_key: z.string().max(4000).optional(),
  rescan: z.boolean().optional(),
});

const SelectModelSchema = z.object({
  selected_model: z.string().trim().min(1).max(120),
});

function buildResponsePayload(userId: string) {
  const row = getUserAiSettingsRow(userId);
  const usage = getDb()
    .prepare(
      `SELECT COUNT(*) AS calls, COALESCE(SUM(total_tokens), 0) AS total_tokens
       FROM ai_usage_logs WHERE user_id = ?`
    )
    .get(userId) as { calls: number; total_tokens: number } | undefined;

  const settings = getSystemSettings();
  return {
    configured: Boolean(row),
    key_hint: row?.key_hint || "",
    is_valid: Boolean(row?.is_valid),
    selected_model: row?.selected_model || "",
    default_lowest_model: row?.default_lowest_model || "",
    available_models: row?.available_models || [],
    last_scanned_at: row?.last_scanned_at || null,
    updated_at: row?.updated_at || null,
    ai_globally_enabled: settings.ai_enabled,
    usage: {
      calls: Number(usage?.calls || 0),
      total_tokens: Number(usage?.total_tokens || 0),
    },
  };
}

export async function GET() {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Vui lòng đăng nhập." }, { status: 401 });
  }
  return NextResponse.json(buildResponsePayload(user.id));
}

export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Vui lòng đăng nhập." }, { status: 401 });
  }

  const body = await req.json().catch(() => ({}));
  const parsed = ScanBodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { valid: false, error: parsed.error.issues[0]?.message || "Dữ liệu không hợp lệ." },
      { status: 400 }
    );
  }

  let plainKey = extractApiKeyFromText(parsed.data.api_key || "");
  if (!plainKey && parsed.data.rescan) {
    const existing = getUserAiSettingsRow(user.id);
    if (existing?.encrypted_api_key) {
      try {
        plainKey = decryptApiKey(existing.encrypted_api_key);
      } catch {
        return NextResponse.json(
          { valid: false, error: "Không giải mã được API key đã lưu. Vui lòng nhập lại." },
          { status: 400 }
        );
      }
    }
  }

  if (!plainKey || plainKey.length < 10) {
    return NextResponse.json(
      { valid: false, error: "Vui lòng nhập hoặc tải lên Gemini API Key hợp lệ." },
      { status: 400 }
    );
  }

  let scan: {
    valid: boolean;
    error: string | null;
    available: ScannedGeminiModel[];
    default_model: string | null;
  };
  try {
    const parserRes = await fetch(`${getParserBaseUrl()}/ai/scan-key`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ api_key: plainKey }),
      cache: "no-store",
    });
    if (!parserRes.ok) {
      return NextResponse.json(
        { valid: false, error: "Không quét được API key qua Parser Service." },
        { status: 502 }
      );
    }
    scan = await parserRes.json();
  } catch {
    return NextResponse.json(
      { valid: false, error: "Không kết nối được Python Parser Service (cổng 8001)." },
      { status: 502 }
    );
  }

  if (!scan.valid || !scan.default_model || !Array.isArray(scan.available) || scan.available.length === 0) {
    return NextResponse.json(
      {
        valid: false,
        error: scan.error || "API key không hợp lệ hoặc không có model khả dụng.",
      },
      { status: 400 }
    );
  }

  const now = new Date().toISOString();
  const encrypted = encryptApiKey(plainKey);
  const keyHint = maskApiKey(plainKey);
  const defaultLowest = scan.default_model;

  getDb()
    .prepare(
      `INSERT INTO user_ai_settings
        (user_id, encrypted_api_key, key_hint, selected_model, default_lowest_model, available_models_json, is_valid, last_scanned_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?)
       ON CONFLICT(user_id) DO UPDATE SET
        encrypted_api_key = excluded.encrypted_api_key,
        key_hint = excluded.key_hint,
        selected_model = excluded.selected_model,
        default_lowest_model = excluded.default_lowest_model,
        available_models_json = excluded.available_models_json,
        is_valid = 1,
        last_scanned_at = excluded.last_scanned_at,
        updated_at = excluded.updated_at`
    )
    .run(
      user.id,
      encrypted,
      keyHint,
      defaultLowest,
      defaultLowest,
      JSON.stringify(scan.available),
      now,
      now
    );

  return NextResponse.json({
    valid: true,
    ...buildResponsePayload(user.id),
  });
}

export async function PATCH(req: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Vui lòng đăng nhập." }, { status: 401 });
  }

  const body = await req.json().catch(() => ({}));
  const parsed = SelectModelSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Model không hợp lệ." },
      { status: 400 }
    );
  }

  const row = getUserAiSettingsRow(user.id);
  if (!row || !row.is_valid) {
    return NextResponse.json(
      { error: "Bạn chưa cấu hình Gemini API Key hợp lệ." },
      { status: 400 }
    );
  }

  const allowed = row.available_models.some((m) => m.id === parsed.data.selected_model);
  if (!allowed) {
    return NextResponse.json(
      { error: "Model này không nằm trong danh sách được API key của bạn cho phép." },
      { status: 400 }
    );
  }

  getDb()
    .prepare("UPDATE user_ai_settings SET selected_model = ?, updated_at = ? WHERE user_id = ?")
    .run(parsed.data.selected_model, new Date().toISOString(), user.id);

  return NextResponse.json(buildResponsePayload(user.id));
}

export async function DELETE() {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Vui lòng đăng nhập." }, { status: 401 });
  }
  getDb().prepare("DELETE FROM user_ai_settings WHERE user_id = ?").run(user.id);
  return NextResponse.json({ ok: true, ...buildResponsePayload(user.id) });
}
