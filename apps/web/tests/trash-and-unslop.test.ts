import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { getDb, resetDbForTesting } from "../src/lib/db/sqlite";
import { loadExamByIdOrCode } from "../src/lib/exam/exams";
import {
  TRASH_RETENTION_DAYS,
  emptyTrash,
  listTrashItems,
  permanentDeleteTrashItem,
  purgeExpiredTrashForOwner,
  restoreTrashItem,
  softDeleteItem,
} from "../src/lib/trash/trashService";

test("30-day Trash lifecycle: soft delete, hide active, list, restore, permanent delete, empty, and auto-purge", () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "epio-trash-"));
  const prevDb = process.env.DATABASE_PATH;
  const prevData = process.env.EPIOZOTA_DATA_DIR;
  try {
    process.env.EPIOZOTA_DATA_DIR = tmpDir;
    process.env.DATABASE_PATH = path.join(tmpDir, "test.db");
    resetDbForTesting();
    const db = getDb();

    const admin = db.prepare("SELECT id FROM users LIMIT 1").get() as { id: string };
    const now = new Date().toISOString();

    const examId = crypto.randomUUID();
    const asgId = crypto.randomUUID();
    const clsId = crypto.randomUUID();
    const expiredExamId = crypto.randomUUID();

    db.prepare(
      `INSERT INTO exams (id, code, owner_id, title, subject, duration_min, status, access_mode,
                          grading_config_json, config_json, total_questions, created_at, updated_at)
       VALUES (?, 'trsh01', ?, 'Đề thi Trash QA', 'Toán', 30, 'published', 'link', '{}', '{}', 5, ?, ?)`
    ).run(examId, admin.id, now, now);

    db.prepare(
      `INSERT INTO exams (id, code, owner_id, title, subject, duration_min, status, access_mode,
                          grading_config_json, config_json, total_questions, created_at, updated_at, deleted_at)
       VALUES (?, 'trsh99', ?, 'Đề quá hạn', 'Văn', 30, 'draft', 'link', '{}', '{}', 2, ?, ?, ?)`
    ).run(
      expiredExamId,
      admin.id,
      now,
      now,
      new Date(Date.now() - (TRASH_RETENTION_DAYS + 2) * 24 * 60 * 60 * 1000).toISOString()
    );

    db.prepare(
      `INSERT INTO assignments (id, code, owner_id, title, grade_level, subject, description,
                                attachments_json, classroom_ids_json, status, created_at, updated_at)
       VALUES (?, 'asg001', ?, 'Bài tập Trash QA', '12', 'Lý', '', '[]', '[]', 'published', ?, ?)`
    ).run(asgId, admin.id, now, now);

    db.prepare(
      `INSERT INTO classrooms (id, owner_id, name, grade, school_year, join_code, created_at)
       VALUES (?, ?, 'Lớp 12A Trash', '12', '2026-2027', 'TRSH12', ?)`
    ).run(clsId, admin.id, now);

    // Soft-delete all 3 active items
    assert.equal(softDeleteItem(admin.id, "exam", examId), true);
    assert.equal(softDeleteItem(admin.id, "assignment", asgId), true);
    assert.equal(softDeleteItem(admin.id, "classroom", clsId), true);

    // Soft-deleted exam is hidden from active loader
    assert.equal(loadExamByIdOrCode(examId, true), null);

    // Listing trash purges the expired exam automatically and returns the 3 fresh items
    const items = listTrashItems(admin.id);
    assert.equal(items.length, 3);
    assert.ok(items.every((it) => it.days_left >= 29 && it.days_left <= 30));
    const purgedCheck = db.prepare("SELECT id FROM exams WHERE id = ?").get(expiredExamId);
    assert.equal(purgedCheck, undefined);

    // Restore exam makes it visible again
    assert.equal(restoreTrashItem(admin.id, "exam", examId), true);
    assert.ok(loadExamByIdOrCode(examId, true));

    // Permanent delete assignment
    assert.equal(permanentDeleteTrashItem(admin.id, "assignment", asgId), true);
    assert.equal(listTrashItems(admin.id).length, 1);

    // Empty remaining classroom
    assert.equal(emptyTrash(admin.id), 1);
    assert.equal(listTrashItems(admin.id).length, 0);

    // Direct purge call returns 0 when clean
    assert.equal(purgeExpiredTrashForOwner(admin.id), 0);
  } finally {
    resetDbForTesting();
    if (prevDb === undefined) delete process.env.DATABASE_PATH;
    else process.env.DATABASE_PATH = prevDb;
    if (prevData === undefined) delete process.env.EPIOZOTA_DATA_DIR;
    else process.env.EPIOZOTA_DATA_DIR = prevData;
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
