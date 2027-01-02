import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/session";
import { getDb } from "@/lib/db/sqlite";
import { getParserBaseUrl } from "@/lib/exam/exams";

export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Vui lòng đăng nhập để dùng hỗ trợ AI." }, { status: 401 });
  }

  const body = await req.json();
  const parserRes = await fetch(`${getParserBaseUrl()}/ai/repair-block`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ raw_text: body.raw_text || "" }),
  });
  const data = await parserRes.json();
  if (!parserRes.ok) {
    return NextResponse.json({ error: data.detail || "AI repair thất bại." }, { status: parserRes.status });
  }

  const db = getDb();
  db.prepare(
    `INSERT INTO ai_usage_logs (id, user_id, kind, model, prompt_tokens, output_tokens, total_tokens, cached, created_at)
     VALUES (?, ?, 'repair_block', ?, ?, ?, ?, ?, ?)`
  ).run(
    crypto.randomUUID(),
    user.id,
    data.model || "unknown",
    data.prompt_tokens || 0,
    data.output_tokens || 0,
    data.total_tokens || 0,
    data.cached ? 1 : 0,
    new Date().toISOString()
  );

  return NextResponse.json(data);
}
