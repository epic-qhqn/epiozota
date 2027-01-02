import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth/session";
import { getDb } from "@/lib/db/sqlite";

const UpdateCourseSchema = z.object({
  title: z.string().trim().min(1).max(160).optional(),
  subject: z.string().trim().max(80).optional(),
  grade_level: z.string().trim().max(60).optional(),
  description: z.string().trim().max(1000).optional(),
  classroom_ids: z.array(z.string()).optional(),
  status: z.enum(["draft", "published"]).optional(),
});

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const user = await getCurrentUser();
  const db = getDb();

  const row = db
    .prepare(
      `SELECT c.*, u.display_name AS owner_name
       FROM courses c
       LEFT JOIN users u ON u.id = c.owner_id
       WHERE c.id = ? OR LOWER(c.code) = LOWER(?)`
    )
    .get(id, id) as Record<string, unknown> | undefined;

  if (!row) return NextResponse.json({ error: "Không tìm thấy khóa học." }, { status: 404 });

  const isOwner = Boolean(user && user.id === row.owner_id);
  if (row.status === "draft" && !isOwner) {
    return NextResponse.json({ error: "Khóa học chưa xuất bản." }, { status: 403 });
  }

  const courseId = String(row.id);
  const secRows = db
    .prepare(
      "SELECT * FROM course_sections WHERE course_id = ? ORDER BY order_index ASC, created_at ASC"
    )
    .all(courseId) as Record<string, unknown>[];

  const lesRows = db
    .prepare(
      `SELECT l.*,
              e.code AS linked_exam_code, e.title AS linked_exam_title,
              a.code AS linked_assignment_code, a.title AS linked_assignment_title
       FROM course_lessons l
       LEFT JOIN exams e ON e.id = l.linked_exam_id
       LEFT JOIN assignments a ON a.id = l.linked_assignment_id
       WHERE l.course_id = ?
       ORDER BY l.order_index ASC, l.created_at ASC`
    )
    .all(courseId) as Record<string, unknown>[];

  const lessonsBySec = new Map<string, Record<string, unknown>[]>();
  for (const l of lesRows) {
    const sid = String(l.section_id);
    const arr = lessonsBySec.get(sid) || [];
    arr.push(l);
    lessonsBySec.set(sid, arr);
  }

  const sections = secRows.map((s) => ({
    id: String(s.id),
    course_id: courseId,
    order_index: Number(s.order_index || 0),
    title: String(s.title),
    lessons: (lessonsBySec.get(String(s.id)) || []).map((l) => ({
      id: String(l.id),
      course_id: courseId,
      section_id: String(l.section_id),
      order_index: Number(l.order_index || 0),
      title: String(l.title),
      kind: String(l.kind || "text"),
      content_text: String(l.content_text || ""),
      resource_url: String(l.resource_url || ""),
      linked_exam_id: l.linked_exam_id ? String(l.linked_exam_id) : null,
      linked_assignment_id: l.linked_assignment_id ? String(l.linked_assignment_id) : null,
      linked_exam_code: l.linked_exam_code ? String(l.linked_exam_code) : null,
      linked_exam_title: l.linked_exam_title ? String(l.linked_exam_title) : null,
      linked_assignment_code: l.linked_assignment_code ? String(l.linked_assignment_code) : null,
      linked_assignment_title: l.linked_assignment_title ? String(l.linked_assignment_title) : null,
      created_at: String(l.created_at),
    })),
  }));

  let enrolled = false;
  let completedLessonIds: string[] = [];
  if (user) {
    const enr = db
      .prepare("SELECT 1 FROM course_enrollments WHERE course_id = ? AND user_id = ?")
      .get(courseId, user.id);
    enrolled = Boolean(enr);
    const prog = db
      .prepare("SELECT lesson_id FROM course_progress WHERE course_id = ? AND user_id = ?")
      .all(courseId, user.id) as { lesson_id: string }[];
    completedLessonIds = prog.map((p) => p.lesson_id);
  }

  return NextResponse.json({
    course: {
      id: courseId,
      code: String(row.code),
      owner_id: String(row.owner_id),
      owner_name: row.owner_name ? String(row.owner_name) : "Giáo viên",
      title: String(row.title),
      subject: String(row.subject || "Tổng hợp"),
      grade_level: String(row.grade_level || ""),
      description: String(row.description || ""),
      classroom_ids: JSON.parse(String(row.classroom_ids_json || "[]")),
      status: row.status === "draft" ? "draft" : "published",
      created_at: String(row.created_at),
      updated_at: String(row.updated_at),
    },
    sections,
    is_owner: isOwner,
    enrolled,
    completed_lesson_ids: completedLessonIds,
  });
}

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Vui lòng đăng nhập." }, { status: 401 });

  const db = getDb();
  const cur = db
    .prepare("SELECT * FROM courses WHERE id = ? OR LOWER(code) = LOWER(?)")
    .get(id, id) as Record<string, unknown> | undefined;
  if (!cur) return NextResponse.json({ error: "Không tìm thấy khóa học." }, { status: 404 });
  if (cur.owner_id !== user.id) {
    return NextResponse.json({ error: "Không có quyền sửa khóa học." }, { status: 403 });
  }

  const body = await req.json().catch(() => ({}));
  const parsed = UpdateCourseSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Dữ liệu không hợp lệ." },
      { status: 400 }
    );
  }
  const d = parsed.data;
  db.prepare(
    `UPDATE courses
     SET title = ?, subject = ?, grade_level = ?, description = ?,
         classroom_ids_json = ?, status = ?, updated_at = ?
     WHERE id = ?`
  ).run(
    d.title ?? String(cur.title),
    d.subject ?? String(cur.subject),
    d.grade_level !== undefined ? d.grade_level : String(cur.grade_level || ""),
    d.description !== undefined ? d.description : String(cur.description || ""),
    d.classroom_ids !== undefined ? JSON.stringify(d.classroom_ids) : String(cur.classroom_ids_json || "[]"),
    d.status ?? String(cur.status),
    new Date().toISOString(),
    String(cur.id)
  );
  return NextResponse.json({ ok: true });
}

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Vui lòng đăng nhập." }, { status: 401 });

  const db = getDb();
  const cur = db
    .prepare("SELECT id, owner_id FROM courses WHERE id = ? OR LOWER(code) = LOWER(?)")
    .get(id, id) as { id: string; owner_id: string } | undefined;
  if (!cur) return NextResponse.json({ error: "Không tìm thấy khóa học." }, { status: 404 });
  if (cur.owner_id !== user.id) {
    return NextResponse.json({ error: "Không có quyền xóa khóa học." }, { status: 403 });
  }
  db.prepare("DELETE FROM courses WHERE id = ?").run(cur.id);
  return NextResponse.json({ ok: true });
}
