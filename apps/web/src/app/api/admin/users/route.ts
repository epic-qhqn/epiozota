import { NextResponse } from "next/server";
import { z } from "zod";
import { getBanStatus, getCurrentUser } from "@/lib/auth/session";
import { getDb } from "@/lib/db/sqlite";

const AdminUserActionSchema = z.object({
  user_id: z.string().trim().min(1),
  action: z.enum(["ban", "unban", "set_teacher"]),
  duration_hours: z.number().nonnegative().nullable().optional(),
  reason: z.string().trim().max(300).optional(),
  can_teach: z.boolean().optional(),
});

async function requireAdmin() {
  const user = await getCurrentUser();
  if (!user) return { error: NextResponse.json({ error: "Vui lòng đăng nhập." }, { status: 401 }) };
  if (!user.is_admin) {
    return {
      error: NextResponse.json(
        { error: "Chỉ quản trị viên mới được truy cập." },
        { status: 403 }
      ),
    };
  }
  return { user };
}

export async function GET(req: Request) {
  const auth = await requireAdmin();
  if ("error" in auth) return auth.error;

  const url = new URL(req.url);
  const q = (url.searchParams.get("q") || "").trim().toLowerCase();
  const roleFilter = (url.searchParams.get("role") || "all").trim();
  const statusFilter = (url.searchParams.get("status") || "all").trim();

  const db = getDb();
  const rawUsers = db
    .prepare(
      `SELECT u.id, u.email, u.display_name, u.role, u.can_teach, u.is_admin,
              u.used_invite_code, u.banned_until, u.ban_reason, u.provider, u.created_at,
              (SELECT COUNT(*) FROM exams e WHERE e.owner_id = u.id) AS exam_count,
              (SELECT COUNT(*) FROM assignments a WHERE a.owner_id = u.id) AS assignment_count
       FROM users u
       ORDER BY u.is_admin DESC, u.created_at DESC`
    )
    .all() as Record<string, unknown>[];

  const activeCodes = db
    .prepare("SELECT COUNT(*) AS c FROM teacher_invite_codes WHERE is_active = 1")
    .get() as { c: number };

  const mapped = rawUsers.map((u) => {
    const isAdmin = Boolean(u.is_admin);
    const ban = isAdmin
      ? { isBanned: false, isPermanent: false, until: null, reason: "", message: "" }
      : getBanStatus(u.banned_until as string | null, u.ban_reason as string | null);
    return {
      id: String(u.id),
      email: String(u.email),
      display_name: String(u.display_name),
      role: String(u.role || "student"),
      can_teach: Boolean(u.can_teach || u.role === "teacher" || isAdmin),
      is_admin: isAdmin,
      used_invite_code: u.used_invite_code ? String(u.used_invite_code) : null,
      banned_until: ban.until,
      ban_reason: ban.reason,
      is_banned: ban.isBanned,
      is_permanent_ban: ban.isPermanent,
      provider: String(u.provider || "local"),
      exam_count: Number(u.exam_count || 0),
      assignment_count: Number(u.assignment_count || 0),
      created_at: String(u.created_at),
    };
  });

  const stats = {
    total: mapped.length,
    teachers: mapped.filter((u) => u.can_teach).length,
    students: mapped.filter((u) => !u.can_teach).length,
    banned: mapped.filter((u) => u.is_banned).length,
    active_codes: activeCodes.c,
  };

  const users = mapped.filter((u) => {
    if (roleFilter === "teacher" && !u.can_teach) return false;
    if (roleFilter === "student" && u.can_teach) return false;
    if (statusFilter === "banned" && !u.is_banned) return false;
    if (statusFilter === "active" && u.is_banned) return false;
    if (q) {
      const hay = `${u.display_name} ${u.email} ${u.used_invite_code || ""}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  return NextResponse.json({ users, stats });
}

export async function PATCH(req: Request) {
  const auth = await requireAdmin();
  if ("error" in auth) return auth.error;

  const body = await req.json().catch(() => ({}));
  const parsed = AdminUserActionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Dữ liệu không hợp lệ." },
      { status: 400 }
    );
  }

  const db = getDb();
  const d = parsed.data;
  const target = db
    .prepare("SELECT id, is_admin FROM users WHERE id = ?")
    .get(d.user_id) as { id: string; is_admin: number } | undefined;

  if (!target) {
    return NextResponse.json({ error: "Không tìm thấy tài khoản." }, { status: 404 });
  }
  if (target.is_admin) {
    return NextResponse.json(
      { error: "Không thể khóa hoặc thay đổi quyền tài khoản quản trị viên." },
      { status: 400 }
    );
  }

  if (d.action === "ban") {
    const hours = d.duration_hours ?? 0;
    const bannedUntil =
      hours && hours > 0
        ? new Date(Date.now() + hours * 3600_000).toISOString()
        : "PERMANENT";
    db.prepare("UPDATE users SET banned_until = ?, ban_reason = ? WHERE id = ?").run(
      bannedUntil,
      d.reason || "",
      d.user_id
    );
    db.prepare("DELETE FROM sessions WHERE user_id = ?").run(d.user_id);
    return NextResponse.json({ ok: true, banned_until: bannedUntil });
  }

  if (d.action === "unban") {
    db.prepare("UPDATE users SET banned_until = NULL, ban_reason = NULL WHERE id = ?").run(
      d.user_id
    );
    return NextResponse.json({ ok: true });
  }

  // set_teacher
  const nextCanTeach = Boolean(d.can_teach);
  if (nextCanTeach) {
    db.prepare("UPDATE users SET can_teach = 1, role = 'teacher' WHERE id = ?").run(d.user_id);
  } else {
    db.prepare("UPDATE users SET can_teach = 0, role = 'student' WHERE id = ?").run(d.user_id);
  }
  return NextResponse.json({ ok: true, can_teach: nextCanTeach });
}

export async function DELETE(req: Request) {
  const auth = await requireAdmin();
  if ("error" in auth) return auth.error;

  const id = (new URL(req.url).searchParams.get("id") || "").trim();
  if (!id) return NextResponse.json({ error: "Thiếu id." }, { status: 400 });

  const db = getDb();
  const target = db
    .prepare("SELECT id, is_admin FROM users WHERE id = ?")
    .get(id) as { id: string; is_admin: number } | undefined;
  if (!target) return NextResponse.json({ error: "Không tìm thấy tài khoản." }, { status: 404 });
  if (target.is_admin) {
    return NextResponse.json(
      { error: "Không thể xóa tài khoản quản trị viên mặc định." },
      { status: 400 }
    );
  }

  db.prepare("DELETE FROM users WHERE id = ?").run(id);
  return NextResponse.json({ ok: true });
}
