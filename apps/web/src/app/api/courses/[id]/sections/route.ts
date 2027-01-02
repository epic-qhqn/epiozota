import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/session";
import { getDb } from "@/lib/db/sqlite";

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

  const body = (await req.json().catch(() => ({}))) as { title?: string };
  const title = (body.title || "").trim();
  if (!title) return NextResponse.json({ error: "Vui lòng nhập tên chương." }, { status: 400 });

  const db = getDb();
  const maxRow = db
    .prepare("SELECT COALESCE(MAX(order_index), 0) AS m FROM course_sections WHERE course_id = ?")
    .get(course.id) as { m: number };
  const secId = crypto.randomUUID();
  const now = new Date().toISOString();
  db.prepare(
    "INSERT INTO course_sections (id, course_id, order_index, title, created_at) VALUES (?, ?, ?, ?, ?)"
  ).run(secId, course.id, Number(maxRow.m || 0) + 1, title, now);
  db.prepare("UPDATE courses SET updated_at = ? WHERE id = ?").run(now, course.id);
  return NextResponse.json({ ok: true, id: secId }, { status: 201 });
}

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Vui lòng đăng nhập." }, { status: 401 });
  const course = findOwnedCourse(id, user.id);
  if (!course) return NextResponse.json({ error: "Không có quyền sửa khóa học." }, { status: 403 });

  const body = (await req.json().catch(() => ({}))) as { section_id?: string; title?: string };
  if (!body.section_id || !body.title?.trim()) {
    return NextResponse.json({ error: "Thiếu dữ liệu." }, { status: 400 });
  }
  getDb()
    .prepare("UPDATE course_sections SET title = ? WHERE id = ? AND course_id = ?")
    .run(body.title.trim(), body.section_id, course.id);
  return NextResponse.json({ ok: true });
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

  const sectionId = (new URL(req.url).searchParams.get("sectionId") || "").trim();
  if (!sectionId) return NextResponse.json({ error: "Thiếu sectionId." }, { status: 400 });
  getDb()
    .prepare("DELETE FROM course_sections WHERE id = ? AND course_id = ?")
    .run(sectionId, course.id);
  return NextResponse.json({ ok: true });
}
