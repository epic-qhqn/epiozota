import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/session";
import { getDb } from "@/lib/db/sqlite";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ classes: [] });
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT c.id, c.name, c.grade, c.school_year, c.created_at,
              (SELECT COUNT(*) FROM classroom_students s WHERE s.classroom_id = c.id) AS student_count
       FROM classrooms c
       WHERE c.owner_id = ?
       ORDER BY c.created_at DESC`
    )
    .all(user.id);
  return NextResponse.json({ classes: rows });
}

export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Vui lòng đăng nhập." }, { status: 401 });
  const body = (await req.json()) as { name?: string; grade?: string; school_year?: string };
  const name = (body.name || "").trim();
  if (!name) return NextResponse.json({ error: "Vui lòng nhập tên lớp." }, { status: 400 });

  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  const grade = (body.grade || "").trim();
  const schoolYear = (body.school_year || "").trim();
  const db = getDb();
  db.prepare(
    "INSERT INTO classrooms (id, owner_id, name, grade, school_year, created_at) VALUES (?, ?, ?, ?, ?, ?)"
  ).run(id, user.id, name, grade, schoolYear, now);

  return NextResponse.json(
    { classroom: { id, name, grade, school_year: schoolYear, student_count: 0, created_at: now } },
    { status: 201 }
  );
}

export async function PATCH(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Vui lòng đăng nhập." }, { status: 401 });
  const body = (await req.json()) as { id?: string; name?: string; grade?: string; school_year?: string };
  const id = (body.id || "").trim();
  const name = (body.name || "").trim();
  if (!id || !name) return NextResponse.json({ error: "Thiếu id hoặc tên lớp." }, { status: 400 });

  const db = getDb();
  const res = db
    .prepare("UPDATE classrooms SET name = ?, grade = ?, school_year = ? WHERE id = ? AND owner_id = ?")
    .run(name, (body.grade || "").trim(), (body.school_year || "").trim(), id, user.id);
  if (res.changes === 0) return NextResponse.json({ error: "Không tìm thấy lớp." }, { status: 404 });
  return NextResponse.json({ ok: true });
}

export async function DELETE(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Vui lòng đăng nhập." }, { status: 401 });
  const id = new URL(req.url).searchParams.get("id");
  if (!id) return NextResponse.json({ error: "Thiếu id." }, { status: 400 });

  const db = getDb();
  db.prepare("DELETE FROM classrooms WHERE id = ? AND owner_id = ?").run(id, user.id);
  return NextResponse.json({ ok: true });
}
