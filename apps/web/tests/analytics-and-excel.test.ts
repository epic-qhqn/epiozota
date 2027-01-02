import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import ExcelJS from "exceljs";
import { computeExamAnalytics } from "../src/lib/exam/examAnalytics.ts";
import {
  computeCognitiveMastery,
  computeQuestionItemAnalysis,
} from "../src/lib/exam/itemAnalysis.ts";
import {
  buildClassGradebookWorkbookBuffer,
  buildExamReportWorkbookBuffer,
} from "../src/lib/export/excelExport.ts";
import type { GroupDTO } from "../src/lib/types/index.ts";

test("computeExamAnalytics computes VN grade bands, median, SD, duration, and class frequency", () => {
  const rosters = [
    {
      id: "cls-1",
      name: "12A1",
      registered_count: 3,
      student_user_ids: ["u1", "u2"],
      student_names_lower: ["nguyen an", "tran binh", "le chi"],
    },
  ];
  const attempts = [
    {
      id: "a1",
      user_id: "u1",
      participant_name: "Nguyen An",
      score: 9,
      max_score: 10,
      started_at: "2027-01-01T08:00:00Z",
      submitted_at: "2027-01-01T08:20:00Z",
      status: "submitted",
      violation_count: 0,
    },
    {
      id: "a2",
      user_id: "u2",
      participant_name: "Tran Binh",
      score: 6,
      max_score: 10,
      started_at: "2027-01-01T08:00:00Z",
      submitted_at: "2027-01-01T08:30:00Z",
      status: "submitted",
      violation_count: 2,
    },
    {
      id: "a3",
      user_id: null,
      participant_name: "Khach Tu Do",
      score: 3,
      max_score: 10,
      started_at: "2027-01-01T08:00:00Z",
      submitted_at: "2027-01-01T08:10:00Z",
      status: "submitted",
      violation_count: 0,
    },
  ];

  const stats = computeExamAnalytics(attempts, rosters);
  assert.equal(stats.total_registered, 3);
  assert.equal(stats.total_attempts, 3);
  assert.equal(stats.unsubmitted_count, 1);
  assert.equal(stats.avg10, 6);
  assert.equal(stats.median10, 6);
  assert.equal(stats.gte5_count, 2);
  assert.equal(stats.total_violations, 2);
  assert.equal(stats.avg_duration_sec, 1200);
  assert.equal(stats.fastest_sec, 600);
  assert.equal(stats.slowest_sec, 1800);
  assert.equal(stats.grade_bands.find((b) => b.key === "gioi")?.count, 1);
  assert.equal(stats.grade_bands.find((b) => b.key === "tb")?.count, 1);
  assert.equal(stats.grade_bands.find((b) => b.key === "kem")?.count, 1);
  assert.equal(stats.class_frequency.length, 3); // 12A1 + Thi sinh tu do + Tong
  assert.equal(stats.class_frequency[0].attempted, 2);
  assert.equal(stats.class_frequency[2].is_total, true);
  assert.equal(stats.class_frequency[2].attempted, 3);
});

test("computeQuestionItemAnalysis computes choice distribution, D-index, and cognitive mastery", () => {
  const groups: GroupDTO[] = [
    {
      id: "g1",
      title: "Phan I",
      subtitle: "",
      passage_text: "",
      passage_segments: [],
      passage_tables: [],
      questions: [
        {
          id: "q1",
          global_index: 1,
          display_number: "1",
          cognitive_level: "NB",
          type: "mcq",
          stem_text: "2 + 2 = ?",
          stem_segments: [],
          stem_tables: [],
          options: [
            { key: "A", text: "3", is_correct: false },
            { key: "B", text: "4", is_correct: true },
            { key: "C", text: "5", is_correct: false },
          ],
          sub_items: [],
          accepted_answers: [],
          explanation_text: "",
          confidence: 1,
          warnings: [],
        },
      ],
    },
  ];
  const detailsList = [
    [{ question_id: "q1", type: "mcq", is_correct: true, user_answer: "B" }],
    [{ question_id: "q1", type: "mcq", is_correct: true, user_answer: "B" }],
    [{ question_id: "q1", type: "mcq", is_correct: false, user_answer: "A" }],
    [{ question_id: "q1", type: "mcq", is_correct: false, user_answer: "C" }],
  ];
  const scores = [10, 8, 4, 2];

  const rows = computeQuestionItemAnalysis(groups, detailsList, scores);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].discrimination_index, 1);
  assert.equal(rows[0].choice_distribution.find((c) => c.key === "B")?.pct, 50);
  assert.equal(rows[0].choice_distribution.find((c) => c.key === "A")?.pct, 25);

  const mastery = computeCognitiveMastery(rows);
  assert.equal(mastery.length, 1);
  assert.equal(mastery[0].level, "NB");
  assert.equal(mastery[0].avg_correct_rate, 50);
});

test("excelExport builds valid multi-sheet .xlsx buffers", async () => {
  const analytics = computeExamAnalytics([
    {
      id: "a1",
      participant_name: "Hoc Sinh A",
      score: 8,
      max_score: 10,
      started_at: "2027-01-01T08:00:00Z",
      submitted_at: "2027-01-01T08:15:00Z",
      status: "submitted",
    },
  ]);
  const buf = await buildExamReportWorkbookBuffer({
    exam_title: "De Kiem Tra Toan",
    exam_code: "toan01",
    subject: "Toán",
    analytics,
    attempts: [
      {
        participant_name: "Hoc Sinh A",
        classroom_name: "12A1",
        score: 8,
        max_score: 10,
        duration_seconds: 900,
        violation_count: 0,
        needs_grading: false,
        submitted_at: "2027-01-01T08:15:00Z",
      },
    ],
    question_analysis: [],
  });
  assert.equal(buf[0], 0x50); // 'P'
  assert.equal(buf[1], 0x4b); // 'K'
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buf as unknown as ExcelJS.Buffer);
  assert.deepEqual(
    wb.worksheets.map((w) => w.name),
    ["TongQuan", "BangDiem", "BangTanSo", "PhanTichCauHoi"]
  );

  const gBuf = await buildClassGradebookWorkbookBuffer({
    classroom_name: "12A1",
    grade: "12",
    school_year: "2026-2027",
    columns: [{ key: "exam:e1", title: "De 1", kind: "exam" }],
    rows: [
      {
        full_name: "Nguyen An",
        student_code: "HS01",
        cells: { "exam:e1": { score10: 8.5, status: "graded" } },
        submitted_count: 1,
        total_items: 1,
        completion_pct: 100,
        avg10: 8.5,
      },
    ],
  });
  const gWb = new ExcelJS.Workbook();
  await gWb.xlsx.load(gBuf as unknown as ExcelJS.Buffer);
  assert.deepEqual(
    gWb.worksheets.map((w) => w.name),
    ["BangDiemLop", "TongHopLop"]
  );
});

test("computeClassGradebook matches students by user_id or full_name", async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "epio-gb-"));
  const prev = process.env.EPIOZOTA_DATA_DIR;
  process.env.EPIOZOTA_DATA_DIR = tmpDir;
  try {
    const dbMod = await import(`../src/lib/db/sqlite.ts?gb=${Date.now()}`);
    const gbMod = await import(`../src/lib/classes/gradebook.ts?gb=${Date.now()}`);
    const db = dbMod.getDb();
    const admin = db.prepare("SELECT id FROM users WHERE is_admin = 1 LIMIT 1").get() as { id: string };
    const now = new Date().toISOString();

    db.prepare(
      "INSERT INTO classrooms (id, owner_id, name, grade, school_year, join_code, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)"
    ).run("c1", admin.id, "Lop 12A", "12", "2026-2027", "GBTEST", now);
    db.prepare(
      "INSERT INTO classroom_students (id, classroom_id, full_name, student_code, user_id, created_at) VALUES (?, ?, ?, ?, ?, ?)"
    ).run("s1", "c1", "Nguyen Van A", "01", null, now);
    db.prepare(
      "INSERT INTO classroom_students (id, classroom_id, full_name, student_code, user_id, created_at) VALUES (?, ?, ?, ?, ?, ?)"
    ).run("s2", "c1", "Tran Thi B", "02", null, now);

    db.prepare(
      `INSERT INTO exams (id, code, owner_id, title, subject, duration_min, status, access_mode, grading_config_json, total_questions, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, 'published', 'link', '{}', 1, ?, ?)`
    ).run("e1", "gbex01", admin.id, "De Kiem Tra", "Toán", 15, now, now);
    db.prepare("INSERT INTO exam_classrooms (exam_id, classroom_id) VALUES (?, ?)").run("e1", "c1");
    db.prepare(
      `INSERT INTO exam_attempts (id, exam_id, user_id, participant_name, answers_json, score, max_score, detail_json, started_at, submitted_at, status)
       VALUES (?, ?, ?, ?, '{}', ?, ?, '[]', ?, ?, 'submitted')`
    ).run("att1", "e1", null, "Nguyen Van A", 8, 10, now, now);

    const gb = gbMod.computeClassGradebook("c1", admin.id);
    assert.ok(gb);
    assert.equal(gb.summary.student_count, 2);
    assert.equal(gb.summary.item_count, 1);
    const s1 = gb.rows.find((r: { student_id: string }) => r.student_id === "s1");
    const s2 = gb.rows.find((r: { student_id: string }) => r.student_id === "s2");
    assert.equal(s1?.avg10, 8);
    assert.equal(s1?.completion_pct, 100);
    assert.equal(s2?.avg10, null);
    assert.equal(s2?.completion_pct, 0);
  } finally {
    if (prev === undefined) delete process.env.EPIOZOTA_DATA_DIR;
    else process.env.EPIOZOTA_DATA_DIR = prev;
    try {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    } catch {}
  }
});
