import { NextResponse } from "next/server";
import { z } from "zod";
import {
  getArchivedDaysRemaining,
  purgeExpiredArchivedUsers,
} from "@/lib/admin/adminService";
import {
  createSession,
  getBanStatus,
  getSessionCookieName,
  getSessionCookieOptions,
  verifyPassword,
} from "@/lib/auth/session";
import { getDb } from "@/lib/db/sqlite";
import { checkRateLimit } from "@/lib/security/rateLimit";

const LoginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const parsed = LoginSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Vui lòng nhập đúng email và mật khẩu." },
        { status: 400 }
      );
    }

    purgeExpiredArchivedUsers();
    const ip =
      req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
      req.headers.get("x-real-ip") ||
      "local";
    const rl = checkRateLimit(
      `login:${ip}:${parsed.data.email.trim().toLowerCase()}`,
      20,
      60_000
    );
    if (!rl.allowed) {
      return NextResponse.json(
        { error: `Quá nhiều lần thử đăng nhập. Vui lòng chờ ${rl.retryAfterSec}s.` },
        { status: 429, headers: { "Retry-After": String(rl.retryAfterSec) } }
      );
    }
    const db = getDb();
    const row = db
      .prepare(
        `SELECT id, email, password_hash, display_name, role, can_teach, is_admin,
                banned_until, ban_reason, deleted_at, purge_after, avatar_url, created_at
         FROM users WHERE lower(email) = ?`
      )
      .get(parsed.data.email.trim().toLowerCase()) as
      | {
          id: string;
          email: string;
          password_hash: string;
          display_name: string;
          role: string;
          can_teach: number;
          is_admin: number;
          banned_until: string | null;
          ban_reason: string | null;
          deleted_at: string | null;
          purge_after: string | null;
          avatar_url: string | null;
          created_at: string;
        }
      | undefined;

    if (!row || !(await verifyPassword(parsed.data.password, row.password_hash))) {
      return NextResponse.json({ error: "Email hoặc mật khẩu không đúng." }, { status: 401 });
    }

    if (!row.is_admin && row.deleted_at) {
      const daysLeft = getArchivedDaysRemaining(row.purge_after);
      return NextResponse.json(
        {
          error: `Tài khoản này đang trong mục lưu trữ (còn ${daysLeft} ngày trước khi xóa vĩnh viễn). Liên hệ quản trị viên để khôi phục.`,
        },
        { status: 403 }
      );
    }

    if (!row.is_admin) {
      const ban = getBanStatus(row.banned_until, row.ban_reason);
      if (ban.isBanned) {
        return NextResponse.json({ error: ban.message }, { status: 403 });
      }
    }

    const { token, expiresAt } = createSession(row.id);
    const res = NextResponse.json({
      user: {
        id: row.id,
        email: row.email,
        display_name: row.display_name,
        role: row.role === "student" ? "student" : "teacher",
        can_teach: Boolean(row.can_teach || row.role === "teacher" || row.is_admin),
        is_admin: Boolean(row.is_admin),
        avatar_url: row.avatar_url || null,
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
