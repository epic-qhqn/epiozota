import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, describe, it } from "node:test";

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "epiozota-phase-a-"));
process.env.EPIOZOTA_DATA_DIR = tmpDir;
process.env.DATABASE_PATH = path.join(tmpDir, "test.db");

const { getDb, resetDbForTesting } = await import("../src/lib/db/sqlite.ts");
const { duplicateExamForOwner } = await import("../src/lib/exam/duplicateExam.ts");
const { searchWorkspaceForUser } = await import("../src/lib/search.ts");
const { DEFAULT_EXAM_CONFIG, DEFAULT_GRADING_CONFIG } = await import("../src/lib/types/index.ts");

after(() => {
  resetDbForTesting();
  fs.rmSync(tmpDir, { recursive: true, force: true });
});

describe("Phase A: search isolation & 1-click exam duplicate", () => {
  it("isolates search results strictly by role and ownership", () => {
    const db = getDb();
    const now = new Date().toISOString();
    const teacherId = crypto.randomUUID();
    const studentId = crypto.randomUUID();
    db.prepare(
      `INSERT INTO users (id, email, password_hash, display_name, role, can_teach, is_admin, created_at)
       VALUES (?, 't-search@local', 'h', 'Teacher A', 'teacher', 1, 0, ?)`
    ).run(teacherId, now);
    db.prepare(
      `INSERT INTO users (id, email, password_hash, display_name, role, can_teach, is_admin, created_at)
       VALUES (?, 's-search@local', 'h', 'Student A', 'student', 0, 0, ?)`
    ).run(studentId, now);

    const pubExamId = crypto.randomUUID();
    const draftExamId = crypto.randomUUID();
    const privExamId = crypto.randomUUID();
    const insExam = db.prepare(
      `INSERT INTO exams (id, code, owner_id, title, subject, duration_min, status, access_mode, grading_config_json, config_json, total_questions, created_at, updated_at)
       VALUES (?, ?, ?, ?, 'Toan', 45, ?, ?, ?, ?, 0, ?, ?)`
    );
    insExam.run(pubExamId, "pub101", teacherId, "Alpha Public Exam", "published", "link", JSON.stringify(DEFAULT_GRADING_CONFIG), JSON.stringify(DEFAULT_EXAM_CONFIG), now, now);
    insExam.run(draftExamId, "drf102", teacherId, "Alpha Draft Exam", "draft", "link", JSON.stringify(DEFAULT_GRADING_CONFIG), JSON.stringify(DEFAULT_EXAM_CONFIG), now, now);
    insExam.run(privExamId, "prv103", teacherId, "Alpha Private Exam", "published", "private", JSON.stringify(DEFAULT_GRADING_CONFIG), JSON.stringify(DEFAULT_EXAM_CONFIG), now, now);

    db.prepare(
      `INSERT INTO question_banks (id, owner_id, name, subject, grade_level, description, created_at, updated_at)
       VALUES (?, ?, 'Alpha Question Bank', 'Toan', '12', '', ?, ?)`
    ).run(crypto.randomUUID(), teacherId, now, now);

    const tRes = searchWorkspaceForUser({ id: teacherId, role: "teacher" }, "Alpha");
    assert.equal(tRes.exams.length, 3);
    assert.equal(tRes.banks.length, 1);

    const sRes = searchWorkspaceForUser({ id: studentId, role: "student" }, "Alpha");
    assert.equal(sRes.exams.length, 1);
    assert.equal(sRes.exams[0].code, "pub101");
    assert.equal(sRes.banks.length, 0);
  });

  it("duplicates an exam cleanly as a draft with fresh code and full questions", () => {
    const db = getDb();
    const now = new Date().toISOString();
    const teacherId = crypto.randomUUID();
    const otherId = crypto.randomUUID();
    db.prepare(
      `INSERT INTO users (id, email, password_hash, display_name, role, can_teach, is_admin, created_at)
       VALUES (?, 't-dup@local', 'h', 'Teacher Dup', 'teacher', 1, 0, ?)`
    ).run(teacherId, now);
    db.prepare(
      `INSERT INTO users (id, email, password_hash, display_name, role, can_teach, is_admin, created_at)
       VALUES (?, 't-other@local', 'h', 'Other', 'teacher', 1, 0, ?)`
    ).run(otherId, now);

    const examId = crypto.randomUUID();
    const groupId = crypto.randomUUID();
    const qId = crypto.randomUUID();

    db.prepare(
      `INSERT INTO exams (id, code, owner_id, title, subject, duration_min, status, access_mode, grading_config_json, config_json, dsl_text, total_questions, created_at, updated_at)
       VALUES (?, 'src999', ?, 'De Goc Vat Ly', 'Vat ly', 50, 'published', 'link', ?, ?, 'Cau 1: ...', 1, ?, ?)`
    ).run(
      examId,
      teacherId,
      JSON.stringify(DEFAULT_GRADING_CONFIG),
      JSON.stringify({ ...DEFAULT_EXAM_CONFIG, has_password: true }),
      now,
      now
    );
    db.prepare(
      `INSERT INTO exam_groups (id, exam_id, order_index, title, subtitle, passage_text, passage_segments_json, passage_tables_json, fixed_order)
       VALUES (?, ?, 1, 'Phan I', '', '', '[]', '[]', 1)`
    ).run(groupId, examId);
    db.prepare(
      `INSERT INTO questions (id, exam_id, group_id, global_index, display_number, type, stem_text, stem_segments_json, stem_tables_json, options_json, sub_items_json, accepted_answers_json, explanation_text, confidence, warnings_json)
       VALUES (?, ?, ?, 1, '1', 'mcq', '1 + 1 = ?', '[]', '[]', ?, '[]', '[]', '2', 1.0, '[]')`
    ).run(
      qId,
      examId,
      groupId,
      JSON.stringify([
        { key: "A", text: "1", is_correct: false },
        { key: "B", text: "2", is_correct: true },
      ])
    );

    const denied = duplicateExamForOwner(examId, otherId);
    assert.equal(denied.ok, false);

    const dup = duplicateExamForOwner(examId, teacherId);
    assert.equal(dup.ok, true);
    if (dup.ok) {
      assert.notEqual(dup.exam.id, examId);
      assert.notEqual(dup.exam.code, "src999");
      assert.equal(dup.exam.status, "draft");
      assert.equal(dup.exam.config.has_password, false);
      assert.ok(dup.exam.title.startsWith("[Bản sao] "));
      assert.equal(dup.exam.groups.length, 1);
      assert.equal(dup.exam.groups[0].fixed_order, true);
      assert.equal(dup.exam.groups[0].questions.length, 1);
      assert.equal(dup.exam.groups[0].questions[0].stem_text, "1 + 1 = ?");
      assert.equal(dup.exam.groups[0].questions[0].options[1].is_correct, true);
    }
  });
});
