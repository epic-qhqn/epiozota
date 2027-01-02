import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { createSession, getSessionCookieName, getSessionCookieOptions, hashPassword } from "@/lib/auth/session";
import { getDb } from "@/lib/db/sqlite";

const RegisterSchema = z.object({
  email: z.string().email("Email không hợp lệ."),
  password: z.string().min(6, "Mật khẩu tối thiểu 6 ký tự."),
  display_name: z.string().trim().min(2, "Tên hiển thị tối thiểu 2 ký tự.").max(60),
  role: z.enum(["student", "teacher"]).default("student"),
  invite_code: z.string().optional(),
});

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const parsed = RegisterSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.issues[0]?.message || "Dữ liệu không hợp lệ." }, { status: 400 });
    }

    const role = parsed.data.role;
    if (role === "teacher") {
      const expectedCode = (process.env.TEACHER_INVITE_CODE || "EPI27").trim();
      const providedCode = (parsed.data.invite_code || "").trim();
      if (!providedCode || providedCode !== expectedCode) {
        return NextResponse.json(
          { error: "Mã mời giáo viên không đúng. Vui lòng liên hệ quản trị viên." },
          { status: 403 }
        );
      }
    }

    const db = getDb();
    const email = parsed.data.email.toLowerCase();
    const existing = db.prepare("SELECT id FROM users WHERE email = ?").get(email);
    if (existing) {
      return NextResponse.json({ error: "Email này đã được đăng ký." }, { status: 409 });
    }

    const id = crypto.randomUUID();
    const hash = await hashPassword(parsed.data.password);
    const now = new Date().toISOString();

    db.prepare(
      "INSERT INTO users (id, email, password_hash, display_name, role, created_at) VALUES (?, ?, ?, ?, ?, ?)"
    ).run(id, email, hash, parsed.data.display_name, role, now);

    const { token, expiresAt } = createSession(id);
    const res = NextResponse.json({
      user: { id, email, display_name: parsed.data.display_name, role, created_at: now },
    });
    res.cookies.set(getSessionCookieName(), token, getSessionCookieOptions(expiresAt));
    return res;
  } catch (err) {
    console.error("register error:", err);
    return NextResponse.json({ error: "Không thể đăng ký tài khoản." }, { status: 500 });
  }
}
