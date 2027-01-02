import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser, hashPassword, verifyPassword } from "@/lib/auth/session";
import { getDb } from "@/lib/db/sqlite";

const Schema = z.object({
  current_password: z.string().min(1),
  new_password: z.string().min(6, "Mật khẩu mới tối thiểu 6 ký tự."),
});

export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Chưa đăng nhập." }, { status: 401 });

  const body = await req.json();
  const parsed = Schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message || "Dữ liệu không hợp lệ." }, { status: 400 });
  }

  const db = getDb();
  const row = db.prepare("SELECT password_hash FROM users WHERE id = ?").get(user.id) as
    | { password_hash: string }
    | undefined;
  if (!row || !(await verifyPassword(parsed.data.current_password, row.password_hash))) {
    return NextResponse.json({ error: "Mật khẩu hiện tại không đúng." }, { status: 403 });
  }

  const nextHash = await hashPassword(parsed.data.new_password);
  db.prepare("UPDATE users SET password_hash = ? WHERE id = ?").run(nextHash, user.id);
  return NextResponse.json({ ok: true });
}
