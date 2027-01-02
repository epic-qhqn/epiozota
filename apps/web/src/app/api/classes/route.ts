import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/session";
import { generateJoinCode, getDb } from "@/lib/db/sqlite";
import { permanentDeleteTrashItem, softDeleteItem } from "@/lib/trash/trashService";

function createUniqueJoinCode(): string {
  const db = getDb();
  let code = generateJoinCode();
  for (let i = 0; i < 12; i++) {
    const exists = db
      .prepare("SELECT id FROM classrooms WHERE UPPER(join_code) = UPPER(?)")
      .get(code);
    if (!exists) return code;
    code = generateJoinCode();
  }
  return code;
}

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ classes: [] });
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT c.id, c.name, c.grade, c.school_year, c.join_code, c.created_at,
              (SELECT COUNT(*) FROM classroom_students s WHERE s.classroom_id = c.id) AS student_count,
              (SELECT COUNT(*) FROM classroom_students s WHERE s.classroom_id = c.id AND s.user_id IS NOT NULL) AS linked_count
       FROM classrooms c
       WHERE c.owner_id = ? AND c.deleted_at IS NULL
       ORDER BY c.created_at DESC`
    )
    .all(user.id);
  return NextResponse.json({ classes: rows });
}

export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Vui lòng đăng nhập." }, { status: 401 });
  if (user.role === "student") {
    return NextResponse.json(
      { error: "Tài khoản học sinh không có quyền tạo lớp học." },
      { status: 403 }
    );
  }
  const body = (await req.json()) as { name?: string; grade?: string; school_year?: string };
  const name = (body.name || "").trim();
  if (!name) return NextResponse.json({ error: "Vui lòng nhập tên lớp." }, { status: 400 });

  const id = crypto.randomUUID();
  const joinCode = createUniqueJoinCode();
  const now = new Date().toISOString();
  const grade = (body.grade || "").trim();
  const schoolYear = (body.school_year || "").trim();
  const db = getDb();
  db.prepare(
    `INSERT INTO classrooms (id, owner_id, name, grade, school_year, join_code, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  ).run(id, user.id, name, grade, schoolYear, joinCode, now);

  return NextResponse.json(
    {
      classroom: {
        id,
        name,
        grade,
        school_year: schoolYear,
        join_code: joinCode,
        student_count: 0,
        linked_count: 0,
        created_at: now,
      },
    },
    { status: 201 }
  );
}

export async function PATCH(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Vui lòng đăng nhập." }, { status: 401 });
  if (user.role === "student") {
    return NextResponse.json(
      { error: "Tài khoản học sinh không có quyền sửa lớp học." },
      { status: 403 }
    );
  }
  const body = (await req.json()) as {
    id?: string;
    name?: string;
    grade?: string;
    school_year?: string;
    regenerate_code?: boolean;
  };
  const id = (body.id || "").trim();
  if (!id) return NextResponse.json({ error: "Thiếu id lớp." }, { status: 400 });

  const db = getDb();
  if (body.regenerate_code) {
    const nextCode = createUniqueJoinCode();
    const res = db
      .prepare("UPDATE classrooms SET join_code = ? WHERE id = ? AND owner_id = ?")
      .run(nextCode, id, user.id);
    if (res.changes === 0) {
      return NextResponse.json({ error: "Không tìm thấy lớp." }, { status: 404 });
    }
    return NextResponse.json({ ok: true, join_code: nextCode });
  }

  const name = (body.name || "").trim();
  if (!name) return NextResponse.json({ error: "Thiếu tên lớp." }, { status: 400 });

  const res = db
    .prepare(
      "UPDATE classrooms SET name = ?, grade = ?, school_year = ? WHERE id = ? AND owner_id = ?"
    )
    .run(name, (body.grade || "").trim(), (body.school_year || "").trim(), id, user.id);
  if (res.changes === 0) return NextResponse.json({ error: "Không tìm thấy lớp." }, { status: 404 });
  return NextResponse.json({ ok: true });
}

export async function DELETE(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Vui lòng đăng nhập." }, { status: 401 });
  if (user.role === "student") {
    return NextResponse.json(
      { error: "Tài khoản học sinh không có quyền xóa lớp học." },
      { status: 403 }
    );
  }
  const url = new URL(req.url);
  const id = url.searchParams.get("id");
  if (!id) return NextResponse.json({ error: "Thiếu id." }, { status: 400 });

  const permanent = url.searchParams.get("permanent") === "1";
  if (permanent) {
    permanentDeleteTrashItem(user.id, "classroom", id);
    return NextResponse.json({ ok: true, permanent: true });
  }
  softDeleteItem(user.id, "classroom", id);
  return NextResponse.json({ ok: true, trashed: true });
}
