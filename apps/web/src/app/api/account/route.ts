import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth/session";
import { getDb } from "@/lib/db/sqlite";

const UpdateProfileSchema = z.object({
  display_name: z.string().trim().min(2).max(60).optional(),
  birth_date: z.string().max(20).nullable().optional(),
  gender: z.enum(["male", "female", "other"]).nullable().optional(),
  phone: z.string().max(30).nullable().optional(),
  school: z.string().max(120).nullable().optional(),
  date_format: z.enum(["dd/MM/yyyy", "MM/dd/yyyy"]).optional(),
});

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Chưa đăng nhập." }, { status: 401 });
  const db = getDb();
  const row = db
    .prepare(
      `SELECT id, email, display_name, role, can_teach, is_admin, birth_date, gender, phone, school, date_format, created_at
       FROM users WHERE id = ?`
    )
    .get(user.id);
  return NextResponse.json({ profile: row });
}

export async function PATCH(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Chưa đăng nhập." }, { status: 401 });

  const body = await req.json();
  const parsed = UpdateProfileSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message || "Dữ liệu không hợp lệ." }, { status: 400 });
  }

  const db = getDb();
  const cur = db.prepare("SELECT * FROM users WHERE id = ?").get(user.id) as Record<string, unknown>;
  const d = parsed.data;

  db.prepare(
    `UPDATE users
     SET display_name = ?, birth_date = ?, gender = ?, phone = ?, school = ?, date_format = ?
     WHERE id = ?`
  ).run(
    d.display_name ?? (cur.display_name as string),
    d.birth_date !== undefined ? d.birth_date : (cur.birth_date as string | null),
    d.gender !== undefined ? d.gender : (cur.gender as string | null),
    d.phone !== undefined ? d.phone : (cur.phone as string | null),
    d.school !== undefined ? d.school : (cur.school as string | null),
    d.date_format ?? (cur.date_format as string) ?? "dd/MM/yyyy",
    user.id
  );

  const updated = db
    .prepare(
      `SELECT id, email, display_name, role, can_teach, is_admin, birth_date, gender, phone, school, date_format, created_at
       FROM users WHERE id = ?`
    )
    .get(user.id);
  return NextResponse.json({ profile: updated });
}

export async function DELETE() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Chưa đăng nhập." }, { status: 401 });
  if (user.is_admin) {
    return NextResponse.json(
      { error: "Không thể xóa tài khoản quản trị viên mặc định." },
      { status: 403 }
    );
  }
  const db = getDb();
  db.prepare("DELETE FROM users WHERE id = ?").run(user.id);
  const res = NextResponse.json({ ok: true });
  res.cookies.delete("epiozota_session");
  return res;
}
