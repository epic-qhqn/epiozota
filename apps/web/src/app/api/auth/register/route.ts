import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getSystemSettings, purgeExpiredArchivedUsers } from "@/lib/admin/adminService";
import { consumeTeacherInviteCode } from "@/lib/auth/inviteCodes";
import {
  createSession,
  getSessionCookieName,
  getSessionCookieOptions,
  hashPassword,
} from "@/lib/auth/session";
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
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Dữ liệu không hợp lệ." },
        { status: 400 }
      );
    }

    purgeExpiredArchivedUsers();
    if (!getSystemSettings().allow_registration) {
      return NextResponse.json(
        { error: "Hệ thống hiện đang tạm đóng đăng ký tài khoản mới." },
        { status: 403 }
      );
    }

    const role = parsed.data.role;
    const db = getDb();
    const email = parsed.data.email.trim().toLowerCase();
    const existing = db
      .prepare("SELECT id, deleted_at FROM users WHERE lower(email) = ?")
      .get(email) as { id: string; deleted_at: string | null } | undefined;
    if (existing) {
      if (existing.deleted_at) {
        return NextResponse.json(
          {
            error:
              "Email này thuộc tài khoản đang trong mục lưu trữ 30 ngày. Vui lòng liên hệ quản trị viên để khôi phục hoặc chờ xóa vĩnh viễn.",
          },
          { status: 409 }
        );
      }
      return NextResponse.json({ error: "Email này đã được đăng ký." }, { status: 409 });
    }

    let usedInviteCode: string | null = null;
    if (role === "teacher") {
      const check = consumeTeacherInviteCode(parsed.data.invite_code);
      if (!check.ok) {
        return NextResponse.json({ error: check.error }, { status: 403 });
      }
      usedInviteCode = check.normalizedCode || null;
    }

    const id = crypto.randomUUID();
    const hash = await hashPassword(parsed.data.password);
    const now = new Date().toISOString();
    const canTeach = role === "teacher" ? 1 : 0;

    db.prepare(
      `INSERT INTO users (id, email, password_hash, display_name, role, can_teach, is_admin, used_invite_code, created_at)
       VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?)`
    ).run(id, email, hash, parsed.data.display_name, role, canTeach, usedInviteCode, now);

    const { token, expiresAt } = createSession(id);
    const res = NextResponse.json({
      user: {
        id,
        email,
        display_name: parsed.data.display_name,
        role,
        can_teach: role === "teacher",
        is_admin: false,
        created_at: now,
      },
    });
    res.cookies.set(getSessionCookieName(), token, getSessionCookieOptions(expiresAt));
    return res;
  } catch (err) {
    console.error("register error:", err);
    return NextResponse.json({ error: "Không thể đăng ký tài khoản." }, { status: 500 });
  }
}
