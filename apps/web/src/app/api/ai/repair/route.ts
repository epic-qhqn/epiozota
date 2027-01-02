import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { getSystemSettings } from "@/lib/admin/adminService";
import { getUserDecryptedAiConfig } from "@/lib/ai/userGeminiKey";
import { getCurrentUser } from "@/lib/auth/session";
import { getDb } from "@/lib/db/sqlite";
import { getParserBaseUrl } from "@/lib/exam/exams";
import { checkRateLimit } from "@/lib/security/rateLimit";

export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Vui lòng đăng nhập để dùng hỗ trợ AI." }, { status: 401 });
  }

  const rl = checkRateLimit(`ai:${user.id}`, 30, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: `Bạn thao tác AI quá nhanh. Vui lòng thử lại sau ${rl.retryAfterSec}s.` },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSec) } }
    );
  }

  if (!getSystemSettings().ai_enabled) {
    return NextResponse.json(
      { error: "Tính năng AI đang tạm tắt bởi quản trị viên.", code: "AI_DISABLED" },
      { status: 403 }
    );
  }

  const aiCfg = getUserDecryptedAiConfig(user.id);
  if (!aiCfg) {
    return NextResponse.json(
      {
        error:
          "Bạn chưa cấu hình Gemini API Key hợp lệ. Vào Tài khoản > Gemini API Key để tải lên và quét key.",
        code: "AI_KEY_REQUIRED",
      },
      { status: 400 }
    );
  }

  const body = await req.json().catch(() => ({}));
  const mode = body.mode === "explain" ? "explain" : "repair";
  const parserRes = await fetch(`${getParserBaseUrl()}/ai/repair-block`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      raw_text: body.raw_text || "",
      api_key: aiCfg.apiKey,
      model: aiCfg.model,
      mode,
    }),
  });
  const data = await parserRes.json();
  if (!parserRes.ok) {
    return NextResponse.json(
      { error: data.detail || "AI repair thất bại." },
      { status: parserRes.status }
    );
  }

  const db = getDb();
  db.prepare(
    `INSERT INTO ai_usage_logs (id, user_id, kind, model, prompt_tokens, output_tokens, total_tokens, cached, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    crypto.randomUUID(),
    user.id,
    mode === "explain" ? "explain_block" : "repair_block",
    data.model || aiCfg.model,
    data.prompt_tokens || 0,
    data.output_tokens || 0,
    data.total_tokens || 0,
    data.cached ? 1 : 0,
    new Date().toISOString()
  );

  return NextResponse.json(data);
}
