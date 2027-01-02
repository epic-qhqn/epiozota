import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/session";
import { getDb } from "@/lib/db/sqlite";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ attempts: [], ai_usage: { calls: 0, total_tokens: 0 } });
  }
  const db = getDb();
  const attempts = db
    .prepare(
      `SELECT a.id, a.exam_id, e.code AS exam_code, e.title AS exam_title, e.subject,
              a.participant_name, a.score, a.max_score, a.started_at, a.submitted_at, a.status
       FROM exam_attempts a
       JOIN exams e ON e.id = a.exam_id
       WHERE a.user_id = ?
       ORDER BY a.submitted_at DESC, a.started_at DESC
       LIMIT 100`
    )
    .all(user.id);

  const aiUsage = db
    .prepare(
      `SELECT COUNT(*) AS calls, COALESCE(SUM(total_tokens), 0) AS total_tokens
       FROM ai_usage_logs WHERE user_id = ?`
    )
    .get(user.id) as { calls: number; total_tokens: number };

  return NextResponse.json({ attempts, ai_usage: aiUsage });
}
