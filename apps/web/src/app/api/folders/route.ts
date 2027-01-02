import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/session";
import { getDb } from "@/lib/db/sqlite";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ folders: [] });
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT f.id, f.name, f.created_at,
              (SELECT COUNT(*) FROM exams e WHERE e.folder_id = f.id) AS exam_count
       FROM folders f
       WHERE f.owner_id = ?
       ORDER BY f.created_at DESC`
    )
    .all(user.id);
  return NextResponse.json({ folders: rows });
}

export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Vui lòng đăng nhập." }, { status: 401 });
  const body = (await req.json()) as { name?: string };
  const name = (body.name || "").trim();
  if (!name) return NextResponse.json({ error: "Tên thư mục trống." }, { status: 400 });

  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  const db = getDb();
  db.prepare("INSERT INTO folders (id, owner_id, name, created_at) VALUES (?, ?, ?, ?)").run(
    id,
    user.id,
    name,
    now
  );
  return NextResponse.json({ folder: { id, name, created_at: now, exam_count: 0 } }, { status: 201 });
}

export async function PATCH(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Vui lòng đăng nhập." }, { status: 401 });
  const body = (await req.json()) as { id?: string; name?: string };
  const id = (body.id || "").trim();
  const name = (body.name || "").trim();
  if (!id || !name) return NextResponse.json({ error: "Thiếu id hoặc tên thư mục." }, { status: 400 });

  const db = getDb();
  db.prepare("UPDATE folders SET name = ? WHERE id = ? AND owner_id = ?").run(name, id, user.id);
  return NextResponse.json({ ok: true, id, name });
}

export async function DELETE(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Vui lòng đăng nhập." }, { status: 401 });
  const url = new URL(req.url);
  const id = url.searchParams.get("id");
  if (!id) return NextResponse.json({ error: "Thiếu id." }, { status: 400 });

  const db = getDb();
  db.prepare("UPDATE exams SET folder_id = NULL WHERE folder_id = ? AND owner_id = ?").run(id, user.id);
  db.prepare("DELETE FROM folders WHERE id = ? AND owner_id = ?").run(id, user.id);
  return NextResponse.json({ ok: true });
}
