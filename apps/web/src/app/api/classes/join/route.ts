import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth/session";
import { getDb } from "@/lib/db/sqlite";
import { createNotification } from "@/lib/notifications";

const JoinSchema = z.object({
  code: z.string().trim().min(3, "Vui lòng nhập mã lớp hợp lệ.").max(16),
  roster_student_id: z.string().optional(),
  full_name: z.string().trim().max(100).optional(),
});

interface ClassLookupRow {
  id: string;
  name: string;
  grade: string;
  school_year: string;
  join_code: string;
  owner_id: string;
  teacher_name: string | null;
}

export async function GET(req: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Vui lòng đăng nhập để tham gia lớp." }, { status: 401 });
  }
  const code = (new URL(req.url).searchParams.get("code") || "").trim().toUpperCase();
  if (!code) {
    return NextResponse.json({ error: "Vui lòng nhập mã lớp." }, { status: 400 });
  }

  const db = getDb();
  const cls = db
    .prepare(
      `SELECT c.id, c.name, c.grade, c.school_year, c.join_code, c.owner_id,
              u.display_name AS teacher_name
       FROM classrooms c
       LEFT JOIN users u ON u.id = c.owner_id
       WHERE UPPER(c.join_code) = UPPER(?) AND c.deleted_at IS NULL`
    )
    .get(code) as ClassLookupRow | undefined;

  if (!cls) {
    return NextResponse.json({ error: "Không tìm thấy lớp học với mã này." }, { status: 404 });
  }

  const already = db
    .prepare("SELECT id, full_name FROM classroom_students WHERE classroom_id = ? AND user_id = ?")
    .get(cls.id, user.id) as { id: string; full_name: string } | undefined;

  const unclaimed = db
    .prepare(
      `SELECT id, full_name, student_code
       FROM classroom_students
       WHERE classroom_id = ? AND user_id IS NULL
       ORDER BY full_name COLLATE NOCASE ASC`
    )
    .all(cls.id);

  return NextResponse.json({
    classroom: {
      id: cls.id,
      name: cls.name,
      grade: cls.grade,
      school_year: cls.school_year,
      join_code: cls.join_code,
      teacher_id: cls.owner_id,
      teacher_name: cls.teacher_name || "Giáo viên",
    },
    already_joined: Boolean(already),
    linked_name: already?.full_name || null,
    unclaimed_students: unclaimed,
  });
}

export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Vui lòng đăng nhập để tham gia lớp." }, { status: 401 });
  }

  const body = await req.json().catch(() => ({}));
  const parsed = JoinSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Dữ liệu không hợp lệ." },
      { status: 400 }
    );
  }

  const db = getDb();
  const code = parsed.data.code.toUpperCase();
  const cls = db
    .prepare(
      `SELECT c.id, c.name, c.grade, c.school_year, c.join_code, c.owner_id,
              u.display_name AS teacher_name
       FROM classrooms c
       LEFT JOIN users u ON u.id = c.owner_id
       WHERE UPPER(c.join_code) = UPPER(?) AND c.deleted_at IS NULL`
    )
    .get(code) as ClassLookupRow | undefined;

  if (!cls) {
    return NextResponse.json({ error: "Không tìm thấy lớp học với mã này." }, { status: 404 });
  }

  const existing = db
    .prepare("SELECT id FROM classroom_students WHERE classroom_id = ? AND user_id = ?")
    .get(cls.id, user.id) as { id: string } | undefined;

  if (existing) {
    return NextResponse.json({
      ok: true,
      already_joined: true,
      classroom: {
        id: cls.id,
        name: cls.name,
        grade: cls.grade,
        school_year: cls.school_year,
        join_code: cls.join_code,
        teacher_name: cls.teacher_name || "Giáo viên",
      },
    });
  }

  if (parsed.data.roster_student_id) {
    const res = db
      .prepare(
        `UPDATE classroom_students
         SET user_id = ?
         WHERE id = ? AND classroom_id = ? AND user_id IS NULL`
      )
      .run(user.id, parsed.data.roster_student_id, cls.id);
    if (res.changes === 0) {
      return NextResponse.json(
        { error: "Tên học sinh này đã được tài khoản khác nhận hoặc không tồn tại." },
        { status: 409 }
      );
    }
  } else {
    const fullName = (parsed.data.full_name || user.display_name || "Học sinh").trim();
    db.prepare(
      `INSERT INTO classroom_students (id, classroom_id, full_name, student_code, user_id, created_at)
       VALUES (?, ?, ?, '', ?, ?)`
    ).run(crypto.randomUUID(), cls.id, fullName, user.id, new Date().toISOString());
  }

  if (cls.owner_id !== user.id) {
    createNotification({
      userId: cls.owner_id,
      type: "class",
      title: `${user.display_name} đã tham gia lớp`,
      body: cls.name,
      link: "/classes",
    });
  }

  return NextResponse.json({
    ok: true,
    already_joined: false,
    classroom: {
      id: cls.id,
      name: cls.name,
      grade: cls.grade,
      school_year: cls.school_year,
      join_code: cls.join_code,
      teacher_name: cls.teacher_name || "Giáo viên",
    },
  });
}

export async function DELETE(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Vui lòng đăng nhập." }, { status: 401 });
  const classroomId = (new URL(req.url).searchParams.get("classroomId") || "").trim();
  if (!classroomId) {
    return NextResponse.json({ error: "Thiếu classroomId." }, { status: 400 });
  }
  getDb()
    .prepare("DELETE FROM classroom_students WHERE classroom_id = ? AND user_id = ?")
    .run(classroomId, user.id);
  return NextResponse.json({ ok: true });
}
