import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, describe, it } from "node:test";

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "epiozota-ai-admin-"));
process.env.EPIOZOTA_DATA_DIR = tmpDir;
process.env.DATABASE_PATH = path.join(tmpDir, "test.db");

const { getDb, resetDbForTesting } = await import("../src/lib/db/sqlite.ts");
const {
  decryptApiKey,
  encryptApiKey,
  extractApiKeyFromText,
  maskApiKey,
} = await import("../src/lib/ai/userGeminiKey.ts");
const {
  getArchivedDaysRemaining,
  getSystemSettings,
  purgeArchivedUserNow,
  purgeExpiredArchivedUsers,
  restoreArchivedUser,
  softDeleteUser,
  updateSystemSettings,
} = await import("../src/lib/admin/adminService.ts");

after(() => {
  resetDbForTesting();
  fs.rmSync(tmpDir, { recursive: true, force: true });
});

describe("Gemini user key helpers", () => {
  it("encrypts, decrypts, and masks API keys cleanly", () => {
    const sample = "AIzaSyTestExampleKey1234567890";
    const enc = encryptApiKey(sample);
    assert.ok(enc.startsWith("v1:"));
    assert.ok(!enc.includes(sample));
    assert.equal(decryptApiKey(enc), sample);
    assert.equal(maskApiKey(sample), "AIzaSy...7890");
  });

  it("extracts API keys from raw text, .env lines, and JSON", () => {
    assert.equal(extractApiKeyFromText("  AIzaRawKey12345  "), "AIzaRawKey12345");
    assert.equal(
      extractApiKeyFromText('# comment\nGEMINI_API_KEY="AIzaEnvKey54321"\nOTHER=1'),
      "AIzaEnvKey54321"
    );
    assert.equal(
      extractApiKeyFromText('{"gemini_api_key":"AIzaJsonKey98765"}'),
      "AIzaJsonKey98765"
    );
  });
});

describe("Admin 30-day archive, settings & audit logs", () => {
  it("soft-deletes to 30-day archive, restores, auto-purges expired, and protects admin", () => {
    const db = getDb();
    const admin = db
      .prepare("SELECT id, email FROM users WHERE is_admin = 1 LIMIT 1")
      .get() as { id: string; email: string };
    assert.ok(admin);

    const protectedDel = softDeleteUser(admin.id, admin.id, admin.email, "should fail");
    assert.equal(protectedDel.ok, false);

    const uid = crypto.randomUUID();
    const email = "archive-test@example.com";
    db.prepare(
      `INSERT INTO users (id, email, password_hash, display_name, role, can_teach, is_admin, created_at)
       VALUES (?, ?, 'hash', 'Archive User', 'student', 0, 0, ?)`
    ).run(uid, email, new Date().toISOString());

    const delRes = softDeleteUser(uid, admin.id, admin.email, "cleanup");
    assert.equal(delRes.ok, true);
    if (delRes.ok) {
      assert.equal(getArchivedDaysRemaining(delRes.purge_after), 30);
    }

    const rowArchived = db
      .prepare("SELECT deleted_at FROM users WHERE id = ?")
      .get(uid) as { deleted_at: string | null };
    assert.ok(rowArchived.deleted_at);

    const restRes = restoreArchivedUser(uid, admin.id, admin.email);
    assert.equal(restRes.ok, true);
    const rowRestored = db
      .prepare("SELECT deleted_at FROM users WHERE id = ?")
      .get(uid) as { deleted_at: string | null };
    assert.equal(rowRestored.deleted_at, null);

    // Expired auto-purge
    const pastIso = new Date(Date.now() - 3600_000).toISOString();
    db.prepare("UPDATE users SET deleted_at = ?, purge_after = ? WHERE id = ?").run(
      pastIso,
      pastIso,
      uid
    );
    const purgedCount = purgeExpiredArchivedUsers();
    assert.equal(purgedCount, 1);
    assert.equal(db.prepare("SELECT id FROM users WHERE id = ?").get(uid), undefined);

    // Manual permanent purge
    const uid2 = crypto.randomUUID();
    db.prepare(
      `INSERT INTO users (id, email, password_hash, display_name, role, can_teach, is_admin, created_at)
       VALUES (?, 'purge-now@example.com', 'hash', 'Purge User', 'student', 0, 0, ?)`
    ).run(uid2, new Date().toISOString());
    assert.equal(purgeArchivedUserNow(uid2, admin.id, admin.email).ok, true);
    assert.equal(db.prepare("SELECT id FROM users WHERE id = ?").get(uid2), undefined);

    const logs = db.prepare("SELECT action FROM admin_audit_logs").all() as { action: string }[];
    const actions = new Set(logs.map((l) => l.action));
    assert.ok(actions.has("soft_delete_user"));
    assert.ok(actions.has("restore_user"));
    assert.ok(actions.has("auto_purge_user"));
    assert.ok(actions.has("purge_user_now"));
  });

  it("updates and reads system settings", () => {
    const db = getDb();
    const admin = db
      .prepare("SELECT id, email FROM users WHERE is_admin = 1 LIMIT 1")
      .get() as { id: string; email: string };
    const updated = updateSystemSettings(
      { allow_registration: false, ai_enabled: false, announcement_banner: "Bao tri 22h" },
      admin
    );
    assert.equal(updated.allow_registration, false);
    assert.equal(updated.ai_enabled, false);
    assert.equal(updated.announcement_banner, "Bao tri 22h");
    assert.equal(getSystemSettings().retention_days, 30);
  });
});
