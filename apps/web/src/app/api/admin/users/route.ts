import { NextResponse } from "next/server";
import { z } from "zod";
import {
  getArchivedDaysRemaining,
  logAdminAction,
  purgeArchivedUserNow,
  purgeExpiredArchivedUsers,
  restoreArchivedUser,
  softDeleteUser,
} from "@/lib/admin/adminService";
import { getBanStatus, getCurrentUser, hashPassword } from "@/lib/auth/session";
import { getDb } from "@/lib/db/sqlite";

const AdminUserActionSchema = z.object({
  user_id: z.string().trim().min(1),
  action: z.enum([
    "ban",
    "unban",
    "set_teacher",
    "reset_password",
    "force_logout",
    "edit_profile",
    "restore",
  ]),
  duration_hours: z.number().nonnegative().nullable().optional(),
  reason: z.string().trim().max(300).optional(),
  can_teach: z.boolean().optional(),
  new_password: z.string().min(6, "Mật khẩu mới tối thiểu 6 ký tự.").optional(),
  display_name: z.string().trim().min(2).max(60).optional(),
  phone: z.string().trim().max(30).nullable().optional(),
  school: z.string().trim().max(120).nullable().optional(),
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

  purgeExpiredArchivedUsers();

  const url = new URL(req.url);
  const view = (url.searchParams.get("view") || "active").trim();
  const q = (url.searchParams.get("q") || "").trim().toLowerCase();
  const roleFilter = (url.searchParams.get("role") || "all").trim();
  const statusFilter = (url.searchParams.get("status") || "all").trim();

  const db = getDb();
  const rawUsers = db
    .prepare(
      `SELECT u.id, u.email, u.display_name, u.role, u.can_teach, u.is_admin,
              u.used_invite_code, u.banned_until, u.ban_reason, u.provider,
              u.phone, u.school, u.created_at,
              u.deleted_at, u.purge_after, u.deleted_by, u.delete_reason,
              (SELECT COUNT(*) FROM exams e WHERE e.owner_id = u.id) AS exam_count,
              (SELECT COUNT(*) FROM assignments a WHERE a.owner_id = u.id) AS assignment_count,
              (SELECT COUNT(*) FROM classrooms c WHERE c.owner_id = u.id) AS class_count,
              (SELECT COUNT(*) FROM exam_attempts ea WHERE ea.user_id = u.id) AS attempt_count,
              (SELECT COUNT(*) FROM sessions s WHERE s.user_id = u.id) AS active_sessions,
              (SELECT COUNT(*) FROM ai_usage_logs l WHERE l.user_id = u.id) AS ai_calls,
              ai.is_valid AS ai_is_valid,
              ai.selected_model AS ai_model,
              ai.key_hint AS ai_key_hint,
              deleter.email AS deleted_by_email
       FROM users u
       LEFT JOIN user_ai_settings ai ON ai.user_id = u.id
       LEFT JOIN users deleter ON deleter.id = u.deleted_by
       ORDER BY u.is_admin DESC, u.deleted_at DESC, u.created_at DESC`
    )
    .all() as Record<string, unknown>[];

  const activeCodes = db
    .prepare("SELECT COUNT(*) AS c FROM teacher_invite_codes WHERE is_active = 1")
    .get() as { c: number };
  const totalExams = db.prepare("SELECT COUNT(*) AS c FROM exams").get() as { c: number };
  const totalAssignments = db.prepare("SELECT COUNT(*) AS c FROM assignments").get() as { c: number };
  const totalClasses = db.prepare("SELECT COUNT(*) AS c FROM classrooms").get() as { c: number };
  const totalAttempts = db.prepare("SELECT COUNT(*) AS c FROM exam_attempts").get() as { c: number };
  const totalSessions = db.prepare("SELECT COUNT(*) AS c FROM sessions").get() as { c: number };

  const mapped = rawUsers.map((u) => {
    const isAdmin = Boolean(u.is_admin);
    const deletedAt = u.deleted_at ? String(u.deleted_at) : null;
    const purgeAfter = u.purge_after ? String(u.purge_after) : null;
    const ban = isAdmin
      ? { isBanned: false, isPermanent: false, until: null, reason: "", message: "" }
      : getBanStatus(u.banned_until as string | null, u.ban_reason as string | null);
    const deletedByRaw = u.deleted_by ? String(u.deleted_by) : null;
    const deletedByLabel = deletedByRaw
      ? u.deleted_by_email
        ? String(u.deleted_by_email)
        : deletedByRaw === String(u.id) || deletedByRaw === "self"
        ? "Tự yêu cầu"
        : "Quản trị viên"
      : "";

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
      phone: u.phone ? String(u.phone) : "",
      school: u.school ? String(u.school) : "",
      exam_count: Number(u.exam_count || 0),
      assignment_count: Number(u.assignment_count || 0),
      class_count: Number(u.class_count || 0),
      attempt_count: Number(u.attempt_count || 0),
      active_sessions: Number(u.active_sessions || 0),
      has_ai_key: Boolean(u.ai_is_valid),
      ai_model: u.ai_model ? String(u.ai_model) : "",
      ai_key_hint: u.ai_key_hint ? String(u.ai_key_hint) : "",
      ai_calls: Number(u.ai_calls || 0),
      deleted_at: deletedAt,
      purge_after: purgeAfter,
      days_remaining: deletedAt ? getArchivedDaysRemaining(purgeAfter) : 0,
      delete_reason: u.delete_reason ? String(u.delete_reason) : "",
      deleted_by_label: deletedByLabel,
      created_at: String(u.created_at),
    };
  });

  const activeUsers = mapped.filter((u) => !u.deleted_at);
  const archivedUsers = mapped.filter((u) => Boolean(u.deleted_at));

  const stats = {
    total: activeUsers.length,
    teachers: activeUsers.filter((u) => u.can_teach).length,
    students: activeUsers.filter((u) => !u.can_teach).length,
    banned: activeUsers.filter((u) => u.is_banned).length,
    archived: archivedUsers.length,
    active_codes: activeCodes.c,
    total_exams: totalExams.c,
    total_assignments: totalAssignments.c,
    total_classes: totalClasses.c,
    total_attempts: totalAttempts.c,
    active_sessions: totalSessions.c,
    ai_configured_users: activeUsers.filter((u) => u.has_ai_key).length,
  };

  const pool = view === "archived" ? archivedUsers : activeUsers;
  const users = pool.filter((u) => {
    if (view !== "archived") {
      if (roleFilter === "teacher" && !u.can_teach) return false;
      if (roleFilter === "student" && u.can_teach) return false;
      if (statusFilter === "banned" && !u.is_banned) return false;
      if (statusFilter === "active" && u.is_banned) return false;
    }
    if (q) {
      const hay = `${u.display_name} ${u.email} ${u.used_invite_code || ""} ${u.school || ""} ${u.phone || ""}`.toLowerCase();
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
    .prepare("SELECT id, email, display_name, is_admin FROM users WHERE id = ?")
    .get(d.user_id) as
    | { id: string; email: string; display_name: string; is_admin: number }
    | undefined;

  if (!target) {
    return NextResponse.json({ error: "Không tìm thấy tài khoản." }, { status: 404 });
  }

  if (d.action === "restore") {
    const res = restoreArchivedUser(target.id, auth.user.id, auth.user.email);
    if (!res.ok) return NextResponse.json({ error: res.error }, { status: res.status });
    return NextResponse.json({ ok: true });
  }

  if (target.is_admin && d.action !== "edit_profile") {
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
    logAdminAction({
      adminId: auth.user.id,
      adminEmail: auth.user.email,
      action: "ban_user",
      targetType: "user",
      targetId: target.id,
      targetLabel: target.email,
      details: { banned_until: bannedUntil, reason: d.reason || "" },
    });
    return NextResponse.json({ ok: true, banned_until: bannedUntil });
  }

  if (d.action === "unban") {
    db.prepare("UPDATE users SET banned_until = NULL, ban_reason = NULL WHERE id = ?").run(
      d.user_id
    );
    logAdminAction({
      adminId: auth.user.id,
      adminEmail: auth.user.email,
      action: "unban_user",
      targetType: "user",
      targetId: target.id,
      targetLabel: target.email,
    });
    return NextResponse.json({ ok: true });
  }

  if (d.action === "force_logout") {
    db.prepare("DELETE FROM sessions WHERE user_id = ?").run(d.user_id);
    logAdminAction({
      adminId: auth.user.id,
      adminEmail: auth.user.email,
      action: "force_logout",
      targetType: "user",
      targetId: target.id,
      targetLabel: target.email,
    });
    return NextResponse.json({ ok: true });
  }

  if (d.action === "reset_password") {
    if (!d.new_password || d.new_password.length < 6) {
      return NextResponse.json(
        { error: "Mật khẩu mới tối thiểu 6 ký tự." },
        { status: 400 }
      );
    }
    const hash = await hashPassword(d.new_password);
    db.prepare("UPDATE users SET password_hash = ? WHERE id = ?").run(hash, d.user_id);
    db.prepare("DELETE FROM sessions WHERE user_id = ?").run(d.user_id);
    logAdminAction({
      adminId: auth.user.id,
      adminEmail: auth.user.email,
      action: "reset_password",
      targetType: "user",
      targetId: target.id,
      targetLabel: target.email,
    });
    return NextResponse.json({ ok: true });
  }

  if (d.action === "edit_profile") {
    const cur = db
      .prepare("SELECT display_name, phone, school FROM users WHERE id = ?")
      .get(d.user_id) as { display_name: string; phone: string | null; school: string | null };
    db.prepare("UPDATE users SET display_name = ?, phone = ?, school = ? WHERE id = ?").run(
      d.display_name ?? cur.display_name,
      d.phone !== undefined ? d.phone : cur.phone,
      d.school !== undefined ? d.school : cur.school,
      d.user_id
    );
    logAdminAction({
      adminId: auth.user.id,
      adminEmail: auth.user.email,
      action: "edit_profile",
      targetType: "user",
      targetId: target.id,
      targetLabel: target.email,
      details: {
        display_name: d.display_name ?? cur.display_name,
        phone: d.phone,
        school: d.school,
      },
    });
    return NextResponse.json({ ok: true });
  }

  // set_teacher
  const nextCanTeach = Boolean(d.can_teach);
  if (nextCanTeach) {
    db.prepare("UPDATE users SET can_teach = 1, role = 'teacher' WHERE id = ?").run(d.user_id);
  } else {
    db.prepare("UPDATE users SET can_teach = 0, role = 'student' WHERE id = ?").run(d.user_id);
  }
  logAdminAction({
    adminId: auth.user.id,
    adminEmail: auth.user.email,
    action: "set_teacher",
    targetType: "user",
    targetId: target.id,
    targetLabel: target.email,
    details: { can_teach: nextCanTeach },
  });
  return NextResponse.json({ ok: true, can_teach: nextCanTeach });
}

export async function DELETE(req: Request) {
  const auth = await requireAdmin();
  if ("error" in auth) return auth.error;

  const url = new URL(req.url);
  const id = (url.searchParams.get("id") || "").trim();
  const permanent = url.searchParams.get("permanent") === "1";
  const reason = (url.searchParams.get("reason") || "").trim();

  if (!id) return NextResponse.json({ error: "Thiếu id." }, { status: 400 });

  if (permanent) {
    const res = purgeArchivedUserNow(id, auth.user.id, auth.user.email);
    if (!res.ok) return NextResponse.json({ error: res.error }, { status: res.status });
    return NextResponse.json({ ok: true, permanent: true });
  }

  const res = softDeleteUser(id, auth.user.id, auth.user.email, reason);
  if (!res.ok) return NextResponse.json({ error: res.error }, { status: res.status });
  return NextResponse.json({ ok: true, archived: true, purge_after: res.purge_after });
}
