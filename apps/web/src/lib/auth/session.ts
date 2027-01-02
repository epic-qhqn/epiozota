import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import { cookies } from "next/headers";
import { getDb } from "../db/sqlite";
import type { UserDTO } from "../types";

const SESSION_COOKIE = "epiozota_session";
const SESSION_TTL_DAYS = 30;

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 10);
}

export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

export function createSession(userId: string): { token: string; expiresAt: string } {
  const db = getDb();
  const token = crypto.randomBytes(32).toString("hex");
  const now = new Date();
  const exp = new Date(now.getTime() + SESSION_TTL_DAYS * 24 * 60 * 60 * 1000);
  db.prepare(
    "INSERT INTO sessions (token, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)"
  ).run(token, userId, exp.toISOString(), now.toISOString());
  return { token, expiresAt: exp.toISOString() };
}

export function destroySession(token: string): void {
  const db = getDb();
  db.prepare("DELETE FROM sessions WHERE token = ?").run(token);
}

export function getBanStatus(
  bannedUntil: string | null | undefined,
  banReason?: string | null
): { isBanned: boolean; isPermanent: boolean; until: string | null; reason: string; message: string } {
  const reason = (banReason || "").trim();
  if (!bannedUntil) {
    return { isBanned: false, isPermanent: false, until: null, reason, message: "" };
  }
  if (bannedUntil === "PERMANENT") {
    return {
      isBanned: true,
      isPermanent: true,
      until: "PERMANENT",
      reason,
      message: reason
        ? `Tài khoản đã bị cấm vĩnh viễn. Lý do: ${reason}`
        : "Tài khoản đã bị cấm vĩnh viễn.",
    };
  }
  const ms = new Date(bannedUntil).getTime();
  if (!Number.isFinite(ms) || ms <= Date.now()) {
    return { isBanned: false, isPermanent: false, until: null, reason, message: "" };
  }
  const untilStr = new Date(ms).toLocaleString("vi-VN");
  return {
    isBanned: true,
    isPermanent: false,
    until: bannedUntil,
    reason,
    message: reason
      ? `Tài khoản bị tạm khóa đến ${untilStr}. Lý do: ${reason}`
      : `Tài khoản bị tạm khóa đến ${untilStr}.`,
  };
}

export async function getCurrentUser(): Promise<UserDTO | null> {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (!token) return null;

  const db = getDb();
  const row = db
    .prepare(
      `SELECT u.id, u.email, u.display_name, u.role, u.can_teach, u.is_admin,
              u.banned_until, u.ban_reason, u.deleted_at, u.avatar_url, u.provider, u.created_at, s.expires_at
       FROM sessions s
       JOIN users u ON u.id = s.user_id
       WHERE s.token = ?`
    )
    .get(token) as
    | {
        id: string;
        email: string;
        display_name: string;
        role?: string;
        can_teach?: number;
        is_admin?: number;
        banned_until?: string | null;
        ban_reason?: string | null;
        deleted_at?: string | null;
        avatar_url?: string | null;
        provider?: string;
        created_at: string;
        expires_at: string;
      }
    | undefined;

  if (!row) return null;
  if (new Date(row.expires_at).getTime() < Date.now()) {
    destroySession(token);
    return null;
  }
  if (!row.is_admin && row.deleted_at) {
    return null;
  }
  if (!row.is_admin && getBanStatus(row.banned_until, row.ban_reason).isBanned) {
    return null;
  }

  return {
    id: row.id,
    email: row.email,
    display_name: row.display_name,
    role: row.role === "student" ? "student" : "teacher",
    can_teach: Boolean(row.can_teach || row.role === "teacher" || row.is_admin),
    is_admin: Boolean(row.is_admin),
    avatar_url: row.avatar_url || null,
    provider: row.provider || "local",
    created_at: row.created_at,
  };
}

export function getSessionCookieName() {
  return SESSION_COOKIE;
}

export function getSessionCookieOptions(expiresAt: string) {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.COOKIE_SECURE === "true",
    path: "/",
    expires: new Date(expiresAt),
  };
}
