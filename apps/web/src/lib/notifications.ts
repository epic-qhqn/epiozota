import crypto from "node:crypto";
import { getDb } from "./db/sqlite";

export type NotificationType = "exam" | "grade" | "assignment" | "class" | "info";

export function createNotification(input: {
  userId: string;
  type?: NotificationType;
  title: string;
  body?: string;
  link?: string;
}): void {
  if (!input.userId || !input.title) return;
  try {
    getDb()
      .prepare(
        `INSERT INTO notifications (id, user_id, type, title, body, link, is_read, created_at)
         VALUES (?, ?, ?, ?, ?, ?, 0, ?)`
      )
      .run(
        crypto.randomUUID(),
        input.userId,
        input.type || "info",
        input.title.slice(0, 180),
        (input.body || "").slice(0, 500),
        (input.link || "").slice(0, 300),
        new Date().toISOString()
      );
  } catch (err) {
    console.error("createNotification error:", err);
  }
}

export function createBulkNotifications(
  userIds: string[],
  input: {
    type?: NotificationType;
    title: string;
    body?: string;
    link?: string;
  }
): void {
  const uniqueIds = Array.from(new Set(userIds.filter(Boolean)));
  for (const userId of uniqueIds) {
    createNotification({ userId, ...input });
  }
}

export function getClassroomStudentUserIds(classroomIds: string[]): string[] {
  const ids = classroomIds.filter(Boolean);
  if (ids.length === 0) return [];
  try {
    const placeholders = ids.map(() => "?").join(",");
    const rows = getDb()
      .prepare(
        `SELECT DISTINCT user_id FROM classroom_students
         WHERE classroom_id IN (${placeholders}) AND user_id IS NOT NULL`
      )
      .all(...ids) as { user_id: string }[];
    return rows.map((r) => String(r.user_id)).filter(Boolean);
  } catch (err) {
    console.error("getClassroomStudentUserIds error:", err);
    return [];
  }
}
