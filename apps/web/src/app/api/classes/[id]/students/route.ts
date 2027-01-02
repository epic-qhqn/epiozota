import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/session";
import { getDb } from "@/lib/db/sqlite";

function verifyOwner(classId: string, userId: string) {
  const db = getDb();
  return db
    .prepare("SELECT id, name FROM classrooms WHERE id = ? AND owner_id = ?")
    .get(classId, userId) as { id: string; name: string } | undefined;
}

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Vui lòng đăng nhập." }, { status: 401 });
  if (!verifyOwner(id, user.id)) {
    return NextResponse.json({ error: "Không tìm thấy lớp." }, { status: 404 });
  }
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT cs.id, cs.classroom_id, cs.full_name, cs.student_code, cs.user_id,
              u.email AS linked_email, cs.created_at
       FROM classroom_students cs
       LEFT JOIN users u ON u.id = cs.user_id
       WHERE cs.classroom_id = ?
       ORDER BY cs.full_name COLLATE NOCASE ASC`
    )
    .all(id);
  return NextResponse.json({ students: rows });
}

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Vui lòng đăng nhập." }, { status: 401 });
  if (!verifyOwner(id, user.id)) {
    return NextResponse.json({ error: "Không tìm thấy lớp." }, { status: 404 });
  }

  const body = (await req.json()) as { names?: string; full_name?: string; student_code?: string };
  const rawNames = body.names
    ? body.names.split(/\r?\n/).map((s) => s.trim()).filter(Boolean)
    : body.full_name?.trim()
    ? [body.full_name.trim()]
    : [];

  if (rawNames.length === 0) {
    return NextResponse.json({ error: "Vui lòng nhập ít nhất 1 tên học sinh." }, { status: 400 });
  }

  const db = getDb();
  const now = new Date().toISOString();
  const ins = db.prepare(
    "INSERT INTO classroom_students (id, classroom_id, full_name, student_code, created_at) VALUES (?, ?, ?, ?, ?)"
  );
  let added = 0;
  for (const name of rawNames) {
    ins.run(crypto.randomUUID(), id, name, (body.student_code || "").trim(), now);
    added += 1;
  }
  return NextResponse.json({ ok: true, added }, { status: 201 });
}

export async function DELETE(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Vui lòng đăng nhập." }, { status: 401 });
  if (!verifyOwner(id, user.id)) {
    return NextResponse.json({ error: "Không tìm thấy lớp." }, { status: 404 });
  }
  const studentId = new URL(req.url).searchParams.get("studentId");
  if (!studentId) return NextResponse.json({ error: "Thiếu studentId." }, { status: 400 });

  const db = getDb();
  db.prepare("DELETE FROM classroom_students WHERE id = ? AND classroom_id = ?").run(studentId, id);
  return NextResponse.json({ ok: true });
}
