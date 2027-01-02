import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test, { after, before } from "node:test";
import { consumeTeacherInviteCode } from "../src/lib/auth/inviteCodes.ts";
import { getDb, resetDbForTesting } from "../src/lib/db/sqlite.ts";
import { loadExamByIdOrCode } from "../src/lib/exam/exams.ts";
import { createBulkNotifications, createNotification } from "../src/lib/notifications.ts";

let tmpDir = "";

before(() => {
  tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "epiozota-unit-"));
  process.env.EPIOZOTA_DATA_DIR = tmpDir;
  process.env.DATABASE_PATH = path.join(tmpDir, "unit.db");
  resetDbForTesting();
});

after(() => {
  resetDbForTesting();
  if (tmpDir && fs.existsSync(tmpDir)) {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("getDb initializes schema, single seeded admin, and default invite code EPI27", () => {
  const db = getDb();
  const admins = db
    .prepare("SELECT email, is_admin, can_teach FROM users WHERE is_admin = 1")
    .all() as { email: string; is_admin: number; can_teach: number }[];
  assert.equal(admins.length, 1);
  assert.equal(admins[0].email, "admin@admin.com");
  assert.equal(admins[0].can_teach, 1);

  const codes = db
    .prepare("SELECT code, max_uses, is_active FROM teacher_invite_codes")
    .all() as { code: string; max_uses: number; is_active: number }[];
  assert.equal(codes.length, 1);
  assert.equal(codes[0].code, "EPI27");
  assert.equal(codes[0].is_active, 1);
});

test("inviteCodes enforces validity, active flag, expiry, and max_uses limits", () => {
  const db = getDb();
  const now = new Date().toISOString();

  db.prepare(
    `INSERT INTO teacher_invite_codes (code, label, max_uses, used_count, is_active, expires_at, created_at)
     VALUES ('ONEUSE', 'One use', 1, 0, 1, NULL, ?),
            ('INACTV', 'Inactive', 0, 0, 0, NULL, ?),
            ('EXPIRE', 'Expired', 0, 0, 1, '2020-01-01T00:00:00.000Z', ?)`
  ).run(now, now, now);

  assert.equal(consumeTeacherInviteCode("MISSING").ok, false);
  assert.equal(consumeTeacherInviteCode("INACTV").ok, false);
  assert.equal(consumeTeacherInviteCode("EXPIRE").ok, false);

  assert.equal(consumeTeacherInviteCode("ONEUSE").ok, true);
  assert.equal(consumeTeacherInviteCode("ONEUSE").ok, false);
});

test("notifications helpers persist single and bulk rows", () => {
  const db = getDb();
  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO users (id, email, password_hash, display_name, role, can_teach, is_admin, created_at)
     VALUES ('u_n1', 'n1@test.local', 'x', 'User 1', 'student', 0, 0, ?),
            ('u_n2', 'n2@test.local', 'x', 'User 2', 'student', 0, 0, ?)`
  ).run(now, now);

  createNotification({
    userId: "u_n1",
    type: "exam",
    title: "Single",
    body: "Hello",
    link: "/exam/abc",
  });
  createBulkNotifications(["u_n1", "u_n2"], {
    type: "class",
    title: "Bulk",
    body: "Update",
    link: "/student/assigned",
  });

  const c1 = db.prepare("SELECT COUNT(*) AS c FROM notifications WHERE user_id = 'u_n1'").get() as { c: number };
  const c2 = db.prepare("SELECT COUNT(*) AS c FROM notifications WHERE user_id = 'u_n2'").get() as { c: number };
  assert.equal(c1.c, 2);
  assert.equal(c2.c, 1);
});

test("loadExamByIdOrCode strips all answers when includeAnswers=false", () => {
  const db = getDb();
  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO exams (id, code, owner_id, title, subject, duration_min, status, access_mode,
                        grading_config_json, config_json, dsl_text, total_questions, created_at, updated_at)
     VALUES ('ex_strip', 'strip1', 'u_n1', 'Strip Exam', 'Toan', 30, 'published', 'link', '{}', '{}', 'SECRET DSL', 2, ?, ?)`
  ).run(now, now);
  db.prepare(
    `INSERT INTO exam_groups (id, exam_id, order_index, title) VALUES ('g_strip', 'ex_strip', 1, 'PHAN I')`
  ).run();
  db.prepare(
    `INSERT INTO questions (id, exam_id, group_id, global_index, display_number, type, stem_text,
                            options_json, sub_items_json, accepted_answers_json, explanation_text)
     VALUES ('q_s1', 'ex_strip', 'g_strip', 1, '1', 'mcq', '1+1=?', ?, '[]', '[]', 'SECRET EXPL'),
            ('q_s2', 'ex_strip', 'g_strip', 2, '2', 'short_answer', 'pi?', '[]', '[]', ?, 'SECRET SA EXPL')`
  ).run(
    JSON.stringify([
      { key: "A", text: "1", is_correct: false },
      { key: "B", text: "2", is_correct: true, marker_reason: "highlight:yellow" },
    ]),
    JSON.stringify(["3,14", "3.14"])
  );

  const pub = loadExamByIdOrCode("strip1", false);
  assert.ok(pub);
  assert.equal(pub.dsl_text, undefined);
  assert.equal(pub.groups[0].questions[0].options.some((o) => o.is_correct), false);
  assert.equal(pub.groups[0].questions[0].explanation_text, "");
  assert.deepEqual(pub.groups[0].questions[1].accepted_answers, []);

  const priv = loadExamByIdOrCode("strip1", true);
  assert.ok(priv);
  assert.equal(priv.dsl_text, "SECRET DSL");
  assert.equal(priv.groups[0].questions[0].options.find((o) => o.key === "B")?.is_correct, true);
  assert.equal(priv.groups[0].questions[0].explanation_text, "SECRET EXPL");
  assert.deepEqual(priv.groups[0].questions[1].accepted_answers, ["3,14", "3.14"]);
});
