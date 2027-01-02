import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth/session";
import { getDb } from "@/lib/db/sqlite";

const ProgressSchema = z.object({
  action: z.enum(["enroll", "toggle"]).default("toggle"),
  lesson_id: z.string().optional(),
  completed: z.boolean().optional(),
});

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Vui lòng đăng nhập để lưu tiến độ học." }, { status: 401 });
  }

  const db = getDb();
  const course = db
    .prepare("SELECT id, status FROM courses WHERE id = ? OR LOWER(code) = LOWER(?)")
    .get(id, id) as { id: string; status: string } | undefined;
  if (!course) return NextResponse.json({ error: "Không tìm thấy khóa học." }, { status: 404 });

  const body = await req.json().catch(() => ({}));
  const parsed = ProgressSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Dữ liệu không hợp lệ." }, { status: 400 });
  }

  const now = new Date().toISOString();
  db.prepare(
    "INSERT OR IGNORE INTO course_enrollments (course_id, user_id, enrolled_at) VALUES (?, ?, ?)"
  ).run(course.id, user.id, now);

  if (parsed.data.action === "toggle" && parsed.data.lesson_id) {
    if (parsed.data.completed) {
      db.prepare(
        `INSERT OR IGNORE INTO course_progress (course_id, lesson_id, user_id, completed_at)
         VALUES (?, ?, ?, ?)`
      ).run(course.id, parsed.data.lesson_id, user.id, now);
    } else {
      db.prepare(
        "DELETE FROM course_progress WHERE course_id = ? AND lesson_id = ? AND user_id = ?"
      ).run(course.id, parsed.data.lesson_id, user.id);
    }
  }

  const totalRow = db
    .prepare("SELECT COUNT(*) AS c FROM course_lessons WHERE course_id = ?")
    .get(course.id) as { c: number };
  const doneRows = db
    .prepare("SELECT lesson_id FROM course_progress WHERE course_id = ? AND user_id = ?")
    .all(course.id, user.id) as { lesson_id: string }[];
  const total = Number(totalRow.c || 0);
  const progressPct = total > 0 ? Math.min(100, Math.round((doneRows.length / total) * 100)) : 0;

  return NextResponse.json({
    ok: true,
    enrolled: true,
    completed_lesson_ids: doneRows.map((r) => r.lesson_id),
    progress_pct: progressPct,
  });
}
