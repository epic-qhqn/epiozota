import crypto from "node:crypto";
import { getDb } from "../db/sqlite";

export const ARCHIVE_RETENTION_DAYS = 30;

export interface SystemSettingsDTO {
  allow_registration: boolean;
  ai_enabled: boolean;
  announcement_banner: string;
  retention_days: number;
}

const DEFAULT_SETTINGS: SystemSettingsDTO = {
  allow_registration: true,
  ai_enabled: true,
  announcement_banner: "",
  retention_days: ARCHIVE_RETENTION_DAYS,
};

export function logAdminAction(input: {
  adminId: string | null;
  adminEmail: string;
  action: string;
  targetType: string;
  targetId?: string;
  targetLabel?: string;
  details?: Record<string, unknown>;
}): void {
  try {
    getDb()
      .prepare(
        `INSERT INTO admin_audit_logs
          (id, admin_id, admin_email, action, target_type, target_id, target_label, details_json, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        crypto.randomUUID(),
        input.adminId,
        input.adminEmail || "",
        input.action,
        input.targetType,
        input.targetId || "",
        input.targetLabel || "",
        JSON.stringify(input.details || {}),
        new Date().toISOString()
      );
  } catch (err) {
    console.error("logAdminAction error:", err);
  }
}

export function getSystemSettings(): SystemSettingsDTO {
  try {
    const rows = getDb()
      .prepare("SELECT key, value FROM system_settings")
      .all() as { key: string; value: string }[];
    const map = new Map(rows.map((r) => [r.key, r.value]));
    return {
      allow_registration: map.has("allow_registration")
        ? map.get("allow_registration") !== "0"
        : DEFAULT_SETTINGS.allow_registration,
      ai_enabled: map.has("ai_enabled")
        ? map.get("ai_enabled") !== "0"
        : DEFAULT_SETTINGS.ai_enabled,
      announcement_banner: map.get("announcement_banner") ?? DEFAULT_SETTINGS.announcement_banner,
      retention_days: ARCHIVE_RETENTION_DAYS,
    };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function updateSystemSettings(
  patch: Partial<{
    allow_registration: boolean;
    ai_enabled: boolean;
    announcement_banner: string;
  }>,
  adminUser: { id: string; email: string }
): SystemSettingsDTO {
  const db = getDb();
  const now = new Date().toISOString();
  const upsert = db.prepare(
    `INSERT INTO system_settings (key, value, updated_by, updated_at)
     VALUES (?, ?, ?, ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_by = excluded.updated_by, updated_at = excluded.updated_at`
  );

  if (patch.allow_registration !== undefined) {
    upsert.run("allow_registration", patch.allow_registration ? "1" : "0", adminUser.id, now);
  }
  if (patch.ai_enabled !== undefined) {
    upsert.run("ai_enabled", patch.ai_enabled ? "1" : "0", adminUser.id, now);
  }
  if (patch.announcement_banner !== undefined) {
    upsert.run("announcement_banner", patch.announcement_banner.trim().slice(0, 400), adminUser.id, now);
  }

  logAdminAction({
    adminId: adminUser.id,
    adminEmail: adminUser.email,
    action: "update_system_settings",
    targetType: "system",
    targetId: "settings",
    targetLabel: "Cài đặt hệ thống",
    details: patch as Record<string, unknown>,
  });

  return getSystemSettings();
}

export function purgeExpiredArchivedUsers(): number {
  const db = getDb();
  const now = new Date().toISOString();
  const expired = db
    .prepare(
      `SELECT id, email, display_name, purge_after
       FROM users
       WHERE is_admin = 0 AND deleted_at IS NOT NULL AND purge_after IS NOT NULL AND purge_after <= ?`
    )
    .all(now) as { id: string; email: string; display_name: string; purge_after: string }[];

  for (const row of expired) {
    db.prepare("DELETE FROM users WHERE id = ? AND is_admin = 0").run(row.id);
    logAdminAction({
      adminId: null,
      adminEmail: "system",
      action: "auto_purge_user",
      targetType: "user",
      targetId: row.id,
      targetLabel: row.email,
      details: { display_name: row.display_name, purge_after: row.purge_after },
    });
  }
  return expired.length;
}

export function softDeleteUser(
  targetUserId: string,
  actorId: string | null,
  actorEmail: string,
  reason = ""
): { ok: true; purge_after: string } | { ok: false; status: number; error: string } {
  const db = getDb();
  const target = db
    .prepare("SELECT id, email, display_name, is_admin, deleted_at FROM users WHERE id = ?")
    .get(targetUserId) as
    | { id: string; email: string; display_name: string; is_admin: number; deleted_at: string | null }
    | undefined;

  if (!target) {
    return { ok: false, status: 404, error: "Không tìm thấy tài khoản." };
  }
  if (target.is_admin) {
    return { ok: false, status: 400, error: "Không thể xóa tài khoản quản trị viên mặc định." };
  }
  if (target.deleted_at) {
    return { ok: false, status: 409, error: "Tài khoản đã nằm trong mục lưu trữ." };
  }

  const now = new Date();
  const purgeDate = new Date(now.getTime() + ARCHIVE_RETENTION_DAYS * 24 * 60 * 60 * 1000);
  const purgeIso = purgeDate.toISOString();
  const cleanReason = reason.trim().slice(0, 300);

  db.prepare(
    `UPDATE users
     SET deleted_at = ?, purge_after = ?, deleted_by = ?, delete_reason = ?
     WHERE id = ? AND is_admin = 0`
  ).run(now.toISOString(), purgeIso, actorId || "self", cleanReason, targetUserId);
  db.prepare("DELETE FROM sessions WHERE user_id = ?").run(targetUserId);

  logAdminAction({
    adminId: actorId,
    adminEmail: actorEmail,
    action: "soft_delete_user",
    targetType: "user",
    targetId: target.id,
    targetLabel: target.email,
    details: { display_name: target.display_name, reason: cleanReason, purge_after: purgeIso },
  });

  return { ok: true, purge_after: purgeIso };
}

export function restoreArchivedUser(
  targetUserId: string,
  adminId: string,
  adminEmail: string
): { ok: true } | { ok: false; status: number; error: string } {
  const db = getDb();
  const target = db
    .prepare("SELECT id, email, display_name, deleted_at FROM users WHERE id = ?")
    .get(targetUserId) as
    | { id: string; email: string; display_name: string; deleted_at: string | null }
    | undefined;

  if (!target) {
    return { ok: false, status: 404, error: "Không tìm thấy tài khoản." };
  }
  if (!target.deleted_at) {
    return { ok: false, status: 400, error: "Tài khoản không ở trong mục lưu trữ." };
  }

  db.prepare(
    `UPDATE users
     SET deleted_at = NULL, purge_after = NULL, deleted_by = NULL, delete_reason = NULL
     WHERE id = ?`
  ).run(targetUserId);

  logAdminAction({
    adminId,
    adminEmail,
    action: "restore_user",
    targetType: "user",
    targetId: target.id,
    targetLabel: target.email,
    details: { display_name: target.display_name },
  });

  return { ok: true };
}

export function purgeArchivedUserNow(
  targetUserId: string,
  adminId: string,
  adminEmail: string
): { ok: true } | { ok: false; status: number; error: string } {
  const db = getDb();
  const target = db
    .prepare("SELECT id, email, display_name, is_admin FROM users WHERE id = ?")
    .get(targetUserId) as
    | { id: string; email: string; display_name: string; is_admin: number }
    | undefined;

  if (!target) {
    return { ok: false, status: 404, error: "Không tìm thấy tài khoản." };
  }
  if (target.is_admin) {
    return { ok: false, status: 400, error: "Không thể xóa tài khoản quản trị viên mặc định." };
  }

  db.prepare("DELETE FROM users WHERE id = ? AND is_admin = 0").run(targetUserId);

  logAdminAction({
    adminId,
    adminEmail,
    action: "purge_user_now",
    targetType: "user",
    targetId: target.id,
    targetLabel: target.email,
    details: { display_name: target.display_name },
  });

  return { ok: true };
}

export function getArchivedDaysRemaining(purgeAfter: string | null | undefined): number {
  if (!purgeAfter) return 0;
  const diffMs = new Date(purgeAfter).getTime() - Date.now();
  if (!Number.isFinite(diffMs) || diffMs <= 0) return 0;
  return Math.max(1, Math.ceil(diffMs / (24 * 60 * 60 * 1000)));
}
