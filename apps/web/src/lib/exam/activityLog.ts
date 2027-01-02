import crypto from "node:crypto";
import { getDb } from "../db/sqlite";

export interface ExamActivityLogRow {
  id: string;
  exam_id: string;
  actor_id: string | null;
  actor_name: string;
  action: string;
  detail: Record<string, unknown>;
  created_at: string;
}

export function logExamActivity(
  examId: string,
  actorId: string | null,
  actorName: string,
  action: string,
  detail: Record<string, unknown> = {}
): void {
  try {
    getDb()
      .prepare(
        `INSERT INTO exam_activity_logs (id, exam_id, actor_id, actor_name, action, detail_json, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        crypto.randomUUID(),
        examId,
        actorId || null,
        (actorName || "Hệ thống").slice(0, 80),
        action,
        JSON.stringify(detail || {}),
        new Date().toISOString()
      );
  } catch {
    // Activity logging should never break primary exam actions
  }
}

export function getExamActivityLogs(examId: string, limit = 100): ExamActivityLogRow[] {
  const rows = getDb()
    .prepare(
      `SELECT id, exam_id, actor_id, actor_name, action, detail_json, created_at
       FROM exam_activity_logs
       WHERE exam_id = ?
       ORDER BY created_at DESC
       LIMIT ?`
    )
    .all(examId, Math.max(1, Math.min(300, limit))) as {
    id: string;
    exam_id: string;
    actor_id: string | null;
    actor_name: string;
    action: string;
    detail_json: string;
    created_at: string;
  }[];

  return rows.map((r) => {
    let detail: Record<string, unknown> = {};
    try {
      const parsed = JSON.parse(r.detail_json || "{}");
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        detail = parsed as Record<string, unknown>;
      }
    } catch {
      detail = {};
    }
    return {
      id: r.id,
      exam_id: r.exam_id,
      actor_id: r.actor_id,
      actor_name: r.actor_name,
      action: r.action,
      detail,
      created_at: r.created_at,
    };
  });
}
