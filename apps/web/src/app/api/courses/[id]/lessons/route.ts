import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth/session";
import { getDb } from "@/lib/db/sqlite";

const CreateLessonSchema = z.object({
  section_id: z.string().min(1),
  title: z.string().trim().min(1, "Vui lòng nhập tên bài học.").max(180),
  kind: z.enum(["text", "video", "file", "exam", "assignment"]).default("text"),
  content_text: z.string().max(15000).default(""),
  resource_url: z.string().max(500).default(""),
  linked_exam_id: z.string().nullable().optional(),
  linked_assignment_id: z.string().nullable().optional(),
});

function findOwnedCourse(idOrCode: string, userId: string) {
  return getDb()
    .prepare("SELECT id FROM courses WHERE (id = ? OR LOWER(code) = LOWER(?)) AND owner_id = ?")
    .get(idOrCode, idOrCode, userId) as { id: string } | undefined;
}

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Vui lòng đăng nhập." }, { status: 401 });
  const course = findOwnedCourse(id, user.id);
  if (!course) return NextResponse.json({ error: "Không có quyền sửa khóa học." }, { status: 403 });

  const body = await req.json().catch(() => ({}));
  const parsed = CreateLessonSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Dữ liệu không hợp lệ." },
      { status: 400 }
    );
  }
  const d = parsed.data;
  const db = getDb();
  const maxRow = db
    .prepare("SELECT COALESCE(MAX(order_index), 0) AS m FROM course_lessons WHERE section_id = ?")
    .get(d.section_id) as { m: number };
  const lessonId = crypto.randomUUID();
  const now = new Date().toISOString();

  db.prepare(
    `INSERT INTO course_lessons (
      id, course_id, section_id, order_index, title, kind,
      content_text, resource_url, linked_exam_id, linked_assignment_id, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    lessonId,
    course.id,
    d.section_id,
    Number(maxRow.m || 0) + 1,
    d.title,
    d.kind,
    d.content_text,
    d.resource_url,
    d.linked_exam_id || null,
    d.linked_assignment_id || null,
    now
  );
  db.prepare("UPDATE courses SET updated_at = ? WHERE id = ?").run(now, course.id);
  return NextResponse.json({ ok: true, id: lessonId }, { status: 201 });
}

export async function DELETE(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Vui lòng đăng nhập." }, { status: 401 });
  const course = findOwnedCourse(id, user.id);
  if (!course) return NextResponse.json({ error: "Không có quyền sửa khóa học." }, { status: 403 });

  const lessonId = (new URL(req.url).searchParams.get("lessonId") || "").trim();
  if (!lessonId) return NextResponse.json({ error: "Thiếu lessonId." }, { status: 400 });
  getDb()
    .prepare("DELETE FROM course_lessons WHERE id = ? AND course_id = ?")
    .run(lessonId, course.id);
  return NextResponse.json({ ok: true });
}
