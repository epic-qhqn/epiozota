import crypto from "node:crypto";
import { getSystemSettings } from "../admin/adminService";
import { getDb } from "../db/sqlite";
import { parseJsonFromAiText, selectVisionCapableModel } from "./rubricTypes";
import { getUserAiSettingsRow, getUserDecryptedAiConfig } from "./userGeminiKey";

export interface GeminiInlineImage {
  mimeType: string;
  base64Data: string;
}

export class AiServiceError extends Error {
  code: string;
  status: number;
  constructor(code: string, message: string, status = 400) {
    super(message);
    this.code = code;
    this.status = status;
  }
}

export interface CallGeminiJsonResult<T = unknown> {
  data: T;
  model: string;
  cached: boolean;
  prompt_tokens: number;
  output_tokens: number;
  total_tokens: number;
  switched_to_vision: boolean;
}

const MAX_CACHE_ROWS = 2000;

function computeCacheKey(params: {
  kind: string;
  model: string;
  systemPrompt: string;
  userPrompt: string;
  images: GeminiInlineImage[];
}): string {
  const h = crypto.createHash("sha256");
  h.update(params.kind);
  h.update("\0");
  h.update(params.model);
  h.update("\0");
  h.update(params.systemPrompt);
  h.update("\0");
  h.update(params.userPrompt);
  for (const img of params.images) {
    h.update("\0");
    h.update(img.mimeType);
    h.update(":");
    h.update(crypto.createHash("sha256").update(img.base64Data).digest("hex"));
  }
  return h.digest("hex");
}

function logUsage(params: {
  userId: string;
  kind: string;
  model: string;
  promptTokens: number;
  outputTokens: number;
  totalTokens: number;
  cached: boolean;
}) {
  try {
    getDb()
      .prepare(
        `INSERT INTO ai_usage_logs (id, user_id, kind, model, prompt_tokens, output_tokens, total_tokens, cached, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        crypto.randomUUID(),
        params.userId,
        params.kind,
        params.model,
        params.promptTokens,
        params.outputTokens,
        params.totalTokens,
        params.cached ? 1 : 0,
        new Date().toISOString()
      );
  } catch {
    // Non-fatal logging failure
  }
}

function pruneCacheIfNeeded() {
  try {
    const db = getDb();
    const row = db.prepare("SELECT COUNT(*) AS c FROM ai_response_cache").get() as { c: number };
    if (Number(row?.c || 0) > MAX_CACHE_ROWS) {
      db.prepare(
        `DELETE FROM ai_response_cache
         WHERE cache_key IN (
           SELECT cache_key FROM ai_response_cache
           ORDER BY created_at ASC
           LIMIT ?
         )`
      ).run(Number(row.c) - MAX_CACHE_ROWS);
    }
  } catch {}
}

export async function callUserGeminiJson<T = unknown>(params: {
  userId: string;
  kind: string;
  systemPrompt: string;
  userPrompt: string;
  images?: GeminiInlineImage[];
  forceRefresh?: boolean;
  temperature?: number;
  fetchImpl?: typeof fetch;
}): Promise<CallGeminiJsonResult<T>> {
  if (!getSystemSettings().ai_enabled) {
    throw new AiServiceError(
      "AI_DISABLED",
      "Tính năng AI đang tạm tắt bởi quản trị viên.",
      403
    );
  }

  // STRICT BYOK: never fall back to process.env.GEMINI_API_KEY
  const settingsRow = getUserAiSettingsRow(params.userId);
  const aiCfg = getUserDecryptedAiConfig(params.userId);
  if (!aiCfg || !settingsRow) {
    throw new AiServiceError(
      "AI_KEY_REQUIRED",
      "Bạn chưa cấu hình Gemini API Key hợp lệ. Vào Tài khoản > Gemini API Key để tải lên và quét key.",
      400
    );
  }

  const images = (params.images || []).slice(0, 4);
  let targetModel = aiCfg.model;
  let switchedToVision = false;

  if (images.length > 0) {
    const pick = selectVisionCapableModel({
      selectedModel: aiCfg.model,
      availableModels: settingsRow.available_models || [],
    });
    if (!pick.ok || !pick.model) {
      throw new AiServiceError(
        "AI_VISION_UNSUPPORTED",
        pick.error || "Không tìm thấy model Gemini hỗ trợ Vision.",
        400
      );
    }
    targetModel = pick.model;
    switchedToVision = Boolean(pick.switched);
  }

  const cacheKey = computeCacheKey({
    kind: params.kind,
    model: targetModel,
    systemPrompt: params.systemPrompt,
    userPrompt: params.userPrompt,
    images,
  });

  const db = getDb();
  if (!params.forceRefresh) {
    const cachedRow = db
      .prepare(
        `SELECT response_json, model FROM ai_response_cache WHERE cache_key = ?`
      )
      .get(cacheKey) as { response_json: string; model: string } | undefined;
    if (cachedRow) {
      try {
        const parsed = JSON.parse(cachedRow.response_json) as T;
        logUsage({
          userId: params.userId,
          kind: params.kind,
          model: cachedRow.model || targetModel,
          promptTokens: 0,
          outputTokens: 0,
          totalTokens: 0,
          cached: true,
        });
        return {
          data: parsed,
          model: cachedRow.model || targetModel,
          cached: true,
          prompt_tokens: 0,
          output_tokens: 0,
          total_tokens: 0,
          switched_to_vision: switchedToVision,
        };
      } catch {
        // Ignore corrupted cache row and refetch
      }
    }
  }

  const parts: Array<Record<string, unknown>> = [{ text: params.userPrompt }];
  for (const img of images) {
    parts.push({
      inline_data: {
        mime_type: img.mimeType,
        data: img.base64Data,
      },
    });
  }

  const fetchFn = params.fetchImpl || fetch;
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    targetModel
  )}:generateContent`;

  const res = await fetchFn(endpoint, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-goog-api-key": aiCfg.apiKey,
    },
    body: JSON.stringify({
      system_instruction: { parts: [{ text: params.systemPrompt }] },
      contents: [{ role: "user", parts }],
      generationConfig: {
        temperature: params.temperature ?? 0.2,
        responseMimeType: "application/json",
      },
    }),
  });

  const payload = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) {
    const errObj = payload.error as { message?: string } | undefined;
    throw new AiServiceError(
      "AI_UPSTREAM_ERROR",
      errObj?.message || `Gemini API trả về lỗi (${res.status}).`,
      res.status >= 400 && res.status < 600 ? res.status : 502
    );
  }

  const candidates = (payload.candidates || []) as Array<{
    content?: { parts?: Array<{ text?: string }> };
  }>;
  const rawText = candidates[0]?.content?.parts?.[0]?.text || "";
  let parsed: T;
  try {
    parsed = parseJsonFromAiText(rawText) as T;
  } catch {
    throw new AiServiceError(
      "AI_PARSE_ERROR",
      "AI trả về dữ liệu JSON không hợp lệ. Vui lòng thử lại.",
      502
    );
  }

  const usage = (payload.usageMetadata || {}) as {
    promptTokenCount?: number;
    candidatesTokenCount?: number;
    totalTokenCount?: number;
  };
  const promptTokens = Number(usage.promptTokenCount || 0);
  const outputTokens = Number(usage.candidatesTokenCount || 0);
  const totalTokens = Number(usage.totalTokenCount || promptTokens + outputTokens);

  try {
    db.prepare(
      `INSERT INTO ai_response_cache (cache_key, kind, model, response_json, prompt_tokens, output_tokens, total_tokens, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(cache_key)
       DO UPDATE SET response_json = excluded.response_json,
                     prompt_tokens = excluded.prompt_tokens,
                     output_tokens = excluded.output_tokens,
                     total_tokens = excluded.total_tokens,
                     created_at = excluded.created_at`
    ).run(
      cacheKey,
      params.kind,
      targetModel,
      JSON.stringify(parsed),
      promptTokens,
      outputTokens,
      totalTokens,
      new Date().toISOString()
    );
    pruneCacheIfNeeded();
  } catch {}

  logUsage({
    userId: params.userId,
    kind: params.kind,
    model: targetModel,
    promptTokens,
    outputTokens,
    totalTokens,
    cached: false,
  });

  return {
    data: parsed,
    model: targetModel,
    cached: false,
    prompt_tokens: promptTokens,
    output_tokens: outputTokens,
    total_tokens: totalTokens,
    switched_to_vision: switchedToVision,
  };
}
