import { NextResponse } from "next/server";
import { z } from "zod";
import { createSession, getSessionCookieName, getSessionCookieOptions, verifyPassword } from "@/lib/auth/session";
import { getDb } from "@/lib/db/sqlite";

const LoginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const parsed = LoginSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Vui lòng nhập đúng email và mật khẩu." }, { status: 400 });
    }

    const db = getDb();
    const row = db
      .prepare("SELECT id, email, password_hash, display_name, created_at FROM users WHERE email = ?")
      .get(parsed.data.email.toLowerCase()) as
      | { id: string; email: string; password_hash: string; display_name: string; created_at: string }
      | undefined;

    if (!row || !(await verifyPassword(parsed.data.password, row.password_hash))) {
      return NextResponse.json({ error: "Email hoặc mật khẩu không đúng." }, { status: 401 });
    }

    const { token, expiresAt } = createSession(row.id);
    const res = NextResponse.json({
      user: {
        id: row.id,
        email: row.email,
        display_name: row.display_name,
        created_at: row.created_at,
      },
    });
    res.cookies.set(getSessionCookieName(), token, getSessionCookieOptions(expiresAt));
    return res;
  } catch (err) {
    console.error("login error:", err);
    return NextResponse.json({ error: "Không thể đăng nhập." }, { status: 500 });
  }
}
