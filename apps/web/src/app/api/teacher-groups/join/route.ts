import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/session";
import { getDb } from "@/lib/db/sqlite";

export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Vui lòng đăng nhập." }, { status: 401 });
  if (user.role === "student") {
    return NextResponse.json({ error: "Chỉ giáo viên mới tham gia được nhóm." }, { status: 403 });
  }

  const body = (await req.json().catch(() => ({}))) as { code?: string };
  const code = (body.code || "").trim().toUpperCase();
  if (!code) return NextResponse.json({ error: "Vui lòng nhập mã nhóm." }, { status: 400 });

  const db = getDb();
  const group = db
    .prepare("SELECT id, name FROM teacher_groups WHERE UPPER(join_code) = UPPER(?)")
    .get(code) as { id: string; name: string } | undefined;
  if (!group) return NextResponse.json({ error: "Không tìm thấy nhóm với mã này." }, { status: 404 });

  db.prepare(
    `INSERT OR IGNORE INTO teacher_group_members (group_id, user_id, role, joined_at)
     VALUES (?, ?, 'member', ?)`
  ).run(group.id, user.id, new Date().toISOString());

  return NextResponse.json({ ok: true, group });
}
