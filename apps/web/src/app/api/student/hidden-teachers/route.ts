import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth/session";
import { getDb } from "@/lib/db/sqlite";

const HideSchema = z.object({
  teacher_id: z.string().trim().min(1).max(120),
  hidden: z.boolean(),
});

function listHidden(userId: string) {
  return getDb()
    .prepare(
      `SELECT u.id, u.display_name
       FROM student_hidden_teachers sht
       JOIN users u ON u.id = sht.teacher_id
       WHERE sht.user_id = ?
       ORDER BY u.display_name COLLATE NOCASE ASC`
    )
    .all(userId);
}

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ hidden_teachers: [] });
  return NextResponse.json({ hidden_teachers: listHidden(user.id) });
}

export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Vui lòng đăng nhập." }, { status: 401 });

  const body = await req.json().catch(() => ({}));
  const parsed = HideSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Dữ liệu không hợp lệ." },
      { status: 400 }
    );
  }

  const db = getDb();
  const { teacher_id, hidden } = parsed.data;
  if (hidden) {
    const exists = db.prepare("SELECT id FROM users WHERE id = ?").get(teacher_id);
    if (!exists) {
      return NextResponse.json({ error: "Không tìm thấy giáo viên." }, { status: 404 });
    }
    db.prepare(
      `INSERT OR IGNORE INTO student_hidden_teachers (user_id, teacher_id, created_at)
       VALUES (?, ?, ?)`
    ).run(user.id, teacher_id, new Date().toISOString());
  } else {
    db.prepare(
      "DELETE FROM student_hidden_teachers WHERE user_id = ? AND teacher_id = ?"
    ).run(user.id, teacher_id);
  }

  return NextResponse.json({ ok: true, hidden_teachers: listHidden(user.id) });
}
