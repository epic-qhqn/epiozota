import assert from "node:assert/strict";
import { spawn, type ChildProcess } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test, { after, before } from "node:test";

const TEST_PORT = 3019;
const BASE = `http://127.0.0.1:${TEST_PORT}`;

let tmpDir = "";
let serverProc: ChildProcess | null = null;

function getSetCookies(res: Response): string {
  const anyHeaders = res.headers as unknown as { getSetCookie?: () => string[] };
  const list = anyHeaders.getSetCookie ? anyHeaders.getSetCookie() : [];
  return list.map((c) => c.split(";")[0]).join("; ");
}

function mergeCookies(existing: string, incoming: string): string {
  const map = new Map<string, string>();
  for (const raw of [existing, incoming]) {
    for (const part of raw.split(";")) {
      const trimmed = part.trim();
      if (!trimmed) continue;
      const eq = trimmed.indexOf("=");
      if (eq > 0) map.set(trimmed.slice(0, eq), trimmed.slice(eq + 1));
    }
  }
  return Array.from(map.entries())
    .map(([k, v]) => `${k}=${v}`)
    .join("; ");
}

async function api(p: string, opts: RequestInit = {}) {
  const res = await fetch(`${BASE}${p}`, opts);
  const text = await res.text();
  let json: Record<string, unknown> | null = null;
  try {
    json = JSON.parse(text) as Record<string, unknown>;
  } catch {
    json = null;
  }
  return { status: res.status, json, text, cookie: getSetCookies(res), headers: res.headers };
}

async function waitForServer(timeoutMs = 25000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const r = await fetch(`${BASE}/api/auth/me`);
      if (r.status === 200) return;
    } catch {
      // still booting
    }
    await new Promise((resolve) => setTimeout(resolve, 350));
  }
  throw new Error(`Timed out waiting for Next.js test server on ${BASE}`);
}

before(async () => {
  tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "epiozota-api-"));
  const nextBin = path.resolve(process.cwd(), "node_modules", "next", "dist", "bin", "next");
  serverProc = spawn(process.execPath, [nextBin, "start", "-H", "127.0.0.1", "-p", String(TEST_PORT)], {
    cwd: process.cwd(),
    env: {
      ...process.env,
      EPIOZOTA_DATA_DIR: tmpDir,
      DATABASE_PATH: path.join(tmpDir, "integration.db"),
      PARSER_SERVICE_URL: "http://127.0.0.1:8001",
    },
    stdio: "ignore",
  });
  await waitForServer();
});

after(() => {
  if (serverProc && !serverProc.killed) {
    serverProc.kill();
  }
  if (tmpDir && fs.existsSync(tmpDir)) {
    try {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    } catch {
      // best effort cleanup on Windows file handles
    }
  }
});

test("full API integration matrix on isolated temp SQLite", async () => {
  const pw = "StrongPass123!";

  // 1. Auth + invalid invite code + Dual-Mode + profile/password
  const badReg = await api("/api/auth/register", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      email: "badt@test.local",
      password: pw,
      display_name: "Bad Teacher",
      role: "teacher",
      invite_code: "WRONG",
    }),
  });
  assert.ok(badReg.status === 400 || badReg.status === 403, `Expected 400/403, got ${badReg.status}`);

  const t1Reg = await api("/api/auth/register", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      email: "t1@test.local",
      password: pw,
      display_name: "Teacher One",
      role: "teacher",
      invite_code: "EPI27",
    }),
  });
  assert.ok(t1Reg.status === 200 || t1Reg.status === 201, t1Reg.text);
  const t1Id = (t1Reg.json!.user as { id: string }).id;
  let t1Cookie = t1Reg.cookie;

  const t2Reg = await api("/api/auth/register", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      email: "t2@test.local",
      password: pw,
      display_name: "Teacher Two",
      role: "teacher",
      invite_code: "EPI27",
    }),
  });
  assert.ok(t2Reg.status === 200 || t2Reg.status === 201, t2Reg.text);
  const t2Cookie = t2Reg.cookie;

  const s1Reg = await api("/api/auth/register", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      email: "s1@test.local",
      password: pw,
      display_name: "Nguyen Van A",
      role: "student",
    }),
  });
  assert.ok(s1Reg.status === 200 || s1Reg.status === 201, s1Reg.text);
  const s1Id = (s1Reg.json!.user as { id: string }).id;
  const s1Cookie = s1Reg.cookie;

  const s2Reg = await api("/api/auth/register", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      email: "s2@test.local",
      password: pw,
      display_name: "Outsider Student",
      role: "student",
    }),
  });
  assert.ok(s2Reg.status === 200 || s2Reg.status === 201, s2Reg.text);
  const s2Cookie = s2Reg.cookie;

  // Profile & Dual-Mode switch
  const profPatch = await api("/api/account", {
    method: "PATCH",
    headers: { "Content-Type": "application/json", Cookie: t1Cookie },
    body: JSON.stringify({ display_name: "Teacher One Updated", school: "THPT Demo" }),
  });
  assert.equal(profPatch.status, 200);

  const swStudent = await api("/api/account/switch-mode", {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: t1Cookie },
    body: JSON.stringify({ mode: "student" }),
  });
  assert.equal(swStudent.status, 200, swStudent.text);
  const blockedInStudentMode = await api("/api/classes", {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: t1Cookie },
    body: JSON.stringify({ name: "Should Fail" }),
  });
  assert.equal(blockedInStudentMode.status, 403);

  const swBack = await api("/api/account/switch-mode", {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: t1Cookie },
    body: JSON.stringify({ mode: "teacher" }),
  });
  assert.equal(swBack.status, 200, swBack.text);

  // 2. Admin console (/api/admin/**)
  const nonAdminCheck = await api("/api/admin/invite-codes", { headers: { Cookie: t1Cookie } });
  assert.equal(nonAdminCheck.status, 403);

  const adminLogin = await api("/api/auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: "admin@admin.com", password: "@dmin09Jan" }),
  });
  assert.equal(adminLogin.status, 200, adminLogin.text);
  const adminCookie = adminLogin.cookie;
  const adminId = (adminLogin.json!.user as { id: string }).id;

  const newCode = await api("/api/admin/invite-codes", {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: adminCookie },
    body: JSON.stringify({ code: "TESTONE", label: "Limit 1", max_uses: 1 }),
  });
  assert.ok(newCode.status === 200 || newCode.status === 201, newCode.text);

  const t3Reg = await api("/api/auth/register", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      email: "t3@test.local",
      password: pw,
      display_name: "Teacher Three",
      role: "teacher",
      invite_code: "TESTONE",
    }),
  });
  assert.ok(t3Reg.status === 200 || t3Reg.status === 201, t3Reg.text);
  const t3Id = (t3Reg.json!.user as { id: string }).id;
  const t3Cookie = t3Reg.cookie;

  const t4Blocked = await api("/api/auth/register", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      email: "t4@test.local",
      password: pw,
      display_name: "Teacher Four",
      role: "teacher",
      invite_code: "TESTONE",
    }),
  });
  assert.ok(t4Blocked.status === 400 || t4Blocked.status === 403, `Expected 400/403, got ${t4Blocked.status}`);

  // Admin cannot ban self
  const banSelf = await api("/api/admin/users", {
    method: "PATCH",
    headers: { "Content-Type": "application/json", Cookie: adminCookie },
    body: JSON.stringify({ user_id: adminId, action: "ban", duration_hours: 0, reason: "nope" }),
  });
  assert.ok(banSelf.status === 400 || banSelf.status === 403, banSelf.text);

  // Temp ban t3 -> session immediately invalidated
  const banT3 = await api("/api/admin/users", {
    method: "PATCH",
    headers: { "Content-Type": "application/json", Cookie: adminCookie },
    body: JSON.stringify({ user_id: t3Id, action: "ban", duration_hours: 2, reason: "test" }),
  });
  assert.equal(banT3.status, 200, banT3.text);
  const t3MeAfterBan = await api("/api/auth/me", { headers: { Cookie: t3Cookie } });
  assert.equal(t3MeAfterBan.json!.user, null);
  const unbanT3 = await api("/api/admin/users", {
    method: "PATCH",
    headers: { "Content-Type": "application/json", Cookie: adminCookie },
    body: JSON.stringify({ user_id: t3Id, action: "unban" }),
  });
  assert.equal(unbanT3.status, 200);
  const delCode = await api("/api/admin/invite-codes?code=TESTONE", {
    method: "DELETE",
    headers: { Cookie: adminCookie },
  });
  assert.equal(delCode.status, 200);

  // 3. Classrooms & roster claiming
  const clsCreate = await api("/api/classes", {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: t1Cookie },
    body: JSON.stringify({ name: "12A1", grade: "12", school_year: "2026-2027" }),
  });
  assert.ok(clsCreate.status === 200 || clsCreate.status === 201, clsCreate.text);
  const clsObj = (clsCreate.json!.classroom || clsCreate.json) as { id: string; join_code: string };
  assert.ok(clsObj.id && clsObj.join_code);

  const addStu = await api(`/api/classes/${clsObj.id}/students`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: t1Cookie },
    body: JSON.stringify({ full_name: "Nguyen Van A", student_code: "HS001" }),
  });
  assert.ok(addStu.status === 200 || addStu.status === 201, addStu.text);

  const t2HackCls = await api(`/api/classes/${clsObj.id}/students`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: t2Cookie },
    body: JSON.stringify({ full_name: "Intruder" }),
  });
  assert.ok(t2HackCls.status === 403 || t2HackCls.status === 404, `Expected 403/404, got ${t2HackCls.status}`);

  const s1Join = await api("/api/classes/join", {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: s1Cookie },
    body: JSON.stringify({ code: clsObj.join_code }),
  });
  assert.equal(s1Join.status, 200, s1Join.text);

  // 4. Folders + Exams full lifecycle + PDF upload + QR + password + DOCX export + classroom gate + grading
  const folderRes = await api("/api/folders", {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: t1Cookie },
    body: JSON.stringify({ name: "HK1" }),
  });
  assert.ok(folderRes.status === 200 || folderRes.status === 201, folderRes.text);
  const folderId = ((folderRes.json!.folder || folderRes.json) as { id: string }).id;

  const examCreate = await api("/api/exams", {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: t1Cookie },
    body: JSON.stringify({
      title: "API Integration Exam",
      subject: "Toan",
      duration_min: 45,
      status: "draft",
      access_mode: "auth",
      groups: [
        {
          id: "g1",
          title: "PHAN I",
          subtitle: "",
          passage_text: "",
          passage_segments: [],
          passage_tables: [],
          questions: [
            {
              id: "q1",
              global_index: 1,
              display_number: "1",
              points: 2,
              type: "mcq",
              stem_text: "2 + 2 = ?",
              stem_segments: [{ kind: "text", text: "2 + 2 = ?" }],
              stem_tables: [],
              options: [
                { key: "A", text: "3", is_correct: false },
                { key: "B", text: "4", is_correct: true },
                { key: "C", text: "5", is_correct: false },
                { key: "D", text: "6", is_correct: false },
              ],
              sub_items: [],
              accepted_answers: [],
              explanation_text: "2+2=4",
              confidence: 1,
              warnings: [],
            },
            {
              id: "q2",
              global_index: 2,
              display_number: "2",
              points: 4,
              type: "true_false",
              stem_text: "Check",
              stem_segments: [{ kind: "text", text: "Check" }],
              stem_tables: [],
              options: [],
              sub_items: [
                { key: "a", text: "T", answer: true },
                { key: "b", text: "F", answer: false },
                { key: "c", text: "T", answer: true },
              ],
              accepted_answers: [],
              explanation_text: "",
              confidence: 1,
              warnings: [],
            },
            {
              id: "q3",
              global_index: 3,
              display_number: "3",
              points: 2,
              type: "short_answer",
              stem_text: "Negative three point five",
              stem_segments: [{ kind: "text", text: "Negative three point five" }],
              stem_tables: [],
              options: [],
              sub_items: [],
              accepted_answers: ["-3.5"],
              explanation_text: "",
              confidence: 1,
              warnings: [],
            },
            {
              id: "q4",
              global_index: 4,
              display_number: "4",
              points: 2,
              type: "essay",
              stem_text: "Explain",
              stem_segments: [{ kind: "text", text: "Explain" }],
              stem_tables: [],
              options: [],
              sub_items: [],
              accepted_answers: [],
              explanation_text: "",
              confidence: 1,
              warnings: [],
            },
          ],
        },
      ],
    }),
  });
  assert.ok(examCreate.status === 200 || examCreate.status === 201, examCreate.text);
  const examId = examCreate.json!.id as string;
  const examCode = examCreate.json!.code as string;

  // Move to folder, set password, publish to classroom
  const patchExam = await api(`/api/exams/${examId}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json", Cookie: t1Cookie },
    body: JSON.stringify({
      status: "published",
      access_mode: "auth",
      folder_id: folderId,
      classroom_ids: [clsObj.id],
      password: "exam-pw",
      config: { hide_leaderboard: false, show_score_policy: "after_submit", show_answer_policy: "after_submit" },
    }),
  });
  assert.equal(patchExam.status, 200, patchExam.text);
  const savedExam = patchExam.json!.exam as { groups: { questions: { id: string }[] }[] };
  const [qid1, qid2, qid3, qid4] = savedExam.groups[0].questions.map((q) => q.id);

  // Source PDF validation + upload + delete
  const badPdfForm = new FormData();
  badPdfForm.append("file", new Blob(["not a pdf"], { type: "application/pdf" }), "bad.pdf");
  const badPdfRes = await api(`/api/exams/${examId}/source-pdf`, {
    method: "POST",
    headers: { Cookie: t1Cookie },
    body: badPdfForm,
  });
  assert.equal(badPdfRes.status, 400);

  const goodPdfForm = new FormData();
  goodPdfForm.append("file", new Blob(["%PDF-1.4\n%%EOF\n"], { type: "application/pdf" }), "ok.pdf");
  const goodPdfRes = await api(`/api/exams/${examId}/source-pdf`, {
    method: "POST",
    headers: { Cookie: t1Cookie },
    body: goodPdfForm,
  });
  assert.equal(goodPdfRes.status, 200, goodPdfRes.text);
  const delPdfRes = await api(`/api/exams/${examId}/source-pdf`, {
    method: "DELETE",
    headers: { Cookie: t1Cookie },
  });
  assert.equal(delPdfRes.status, 200);

  // QR & password check
  const qrRes = await api(`/api/exams/${examId}/qr`, { headers: { Cookie: t1Cookie } });
  assert.equal(qrRes.status, 200);
  const wrongPw = await api(`/api/exams/${examCode}/verify-password`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: s1Cookie },
    body: JSON.stringify({ password: "wrong" }),
  });
  assert.equal(wrongPw.status, 403);
  const rightPw = await api(`/api/exams/${examCode}/verify-password`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: s1Cookie },
    body: JSON.stringify({ password: "exam-pw" }),
  });
  assert.equal(rightPw.status, 200);

  // Export DOCX (via live parser :8001)
  const docxRes = await fetch(`${BASE}/api/exams/${examId}/export-docx`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: t1Cookie },
    body: JSON.stringify({
      papers: [{ code: "101", groups: savedExam.groups, answerKey: [] }],
      include_answer_key: true,
      highlight_answers: true,
      output_mode: "single_docx",
      school_name: "THPT Demo",
    }),
  });
  assert.equal(docxRes.status, 200);
  const docxBytes = new Uint8Array(await docxRes.arrayBuffer());
  assert.equal(docxBytes[0], 0x50); // P
  assert.equal(docxBytes[1], 0x4b); // K

  // Classroom gate: outsider s2 blocked, enrolled s1 allowed
  const s2Blocked = await api(`/api/exams/${examCode}`, { headers: { Cookie: s2Cookie } });
  assert.equal(s2Blocked.status, 403);
  const s1View = await api(`/api/exams/${examCode}`, { headers: { Cookie: s1Cookie } });
  assert.equal(s1View.status, 200);

  // Submit attempt: MCQ right (+2), TF 3/3 (+4), SA "- 3,50" matches "-3.5" (+2), Essay pending (0) -> 8/10
  const sub1 = await api(`/api/exams/${examCode}/attempts`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: s1Cookie },
    body: JSON.stringify({
      participant_name: "Nguyen Van A",
      password: "exam-pw",
      answers: {
        [qid1]: { type: "mcq", choice: "B" },
        [qid2]: { type: "true_false", choices: { a: true, b: false, c: true } },
        [qid3]: { type: "short_answer", value: " - 3,50 " },
        [qid4]: { type: "essay", value: "My essay explanation." },
      },
    }),
  });
  assert.equal(sub1.status, 200, sub1.text);
  assert.equal(sub1.json!.score, 8);
  assert.equal(sub1.json!.max_score, 10);
  const attId = sub1.json!.attempt_id as string;

  // Leaderboard visible
  const lb1 = await api(`/api/exams/${examCode}/leaderboard`, { headers: { Cookie: s1Cookie } });
  assert.equal(lb1.status, 200);

  // Teacher grades essay (+1.5 -> 9.5/10)
  const gradeRes = await api(`/api/attempts/${attId}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json", Cookie: t1Cookie },
    body: JSON.stringify({
      grades: [{ question_id: qid4, earned: 1.5, teacher_note: "Good job" }],
      teacher_comment: "Well done",
    }),
  });
  assert.equal(gradeRes.status, 200, gradeRes.text);
  assert.equal(gradeRes.json!.score, 9.5);

  // Delete a 2nd attempt
  const sub2 = await api(`/api/exams/${examCode}/attempts`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: s1Cookie },
    body: JSON.stringify({ participant_name: "Nguyen Van A", password: "exam-pw", answers: {} }),
  });
  assert.equal(sub2.status, 200);
  const delAtt = await api(`/api/attempts/${sub2.json!.attempt_id}`, {
    method: "DELETE",
    headers: { Cookie: t1Cookie },
  });
  assert.equal(delAtt.status, 200);

  // History
  const histRes = await api("/api/history", { headers: { Cookie: s1Cookie } });
  assert.equal(histRes.status, 200);

  // 5. Assignments lifecycle
  const asgForm = new FormData();
  asgForm.append("file", new Blob(["homework text"], { type: "text/plain" }), "hw.txt");
  const upAsg = await api("/api/assignments/upload", {
    method: "POST",
    headers: { Cookie: t1Cookie },
    body: asgForm,
  });
  assert.ok(upAsg.status === 200 || upAsg.status === 201, upAsg.text);

  const asgCreate = await api("/api/assignments", {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: t1Cookie },
    body: JSON.stringify({
      title: "HW 1",
      subject: "Toan",
      classroom_ids: [clsObj.id],
      allow_resubmit: false,
      status: "published",
    }),
  });
  assert.ok(asgCreate.status === 200 || asgCreate.status === 201, asgCreate.text);
  const asgObj = (asgCreate.json!.assignment || asgCreate.json) as { id: string; code: string };

  const s1AsgSub = await api(`/api/assignments/${asgObj.code}/submissions`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: s1Cookie },
    body: JSON.stringify({ student_name: "Nguyen Van A", content_text: "Done!" }),
  });
  assert.ok(s1AsgSub.status === 200 || s1AsgSub.status === 201, s1AsgSub.text);
  const subObj = (s1AsgSub.json!.submission || s1AsgSub.json) as { id: string };

  const s1AsgResub = await api(`/api/assignments/${asgObj.code}/submissions`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: s1Cookie },
    body: JSON.stringify({ student_name: "Nguyen Van A", content_text: "Again!" }),
  });
  assert.equal(s1AsgResub.status, 403);

  const asgGrade = await api(`/api/assignments/${asgObj.id}/submissions/${subObj.id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json", Cookie: t1Cookie },
    body: JSON.stringify({ score: 9, teacher_comment: "Nice" }),
  });
  assert.equal(asgGrade.status, 200, asgGrade.text);

  // 6. Question Bank & Matrix Generator
  const bankCreate = await api("/api/banks", {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: t1Cookie },
    body: JSON.stringify({ name: "Bank Math", subject: "Toan", grade_level: "12" }),
  });
  assert.ok(bankCreate.status === 200 || bankCreate.status === 201, bankCreate.text);
  const bankId = ((bankCreate.json!.bank || bankCreate.json) as { id: string }).id;

  const qAdd = await api(`/api/banks/${bankId}/questions`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: t1Cookie },
    body: JSON.stringify({
      topic: "Dai so",
      cognitive_level: "NB",
      type: "mcq",
      points: 1,
      stem_text: "1 + 2 = ?",
      options: [
        { key: "A", text: "2", is_correct: false },
        { key: "B", text: "3", is_correct: true },
        { key: "C", text: "4", is_correct: false },
        { key: "D", text: "5", is_correct: false },
      ],
    }),
  });
  assert.ok(qAdd.status === 200 || qAdd.status === 201, qAdd.text);

  const genRes = await api(`/api/banks/${bankId}/generate`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: t1Cookie },
    body: JSON.stringify({
      title: "Generated Exam",
      duration_min: 15,
      rules: [{ topic: "all", type: "all", cognitive_level: "NB", count: 1, points: 1 }],
    }),
  });
  assert.ok(genRes.status === 200 || genRes.status === 201, genRes.text);

  // 7. Courses LMS & progress %
  const courseCreate = await api("/api/courses", {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: t1Cookie },
    body: JSON.stringify({
      title: "Course 12",
      subject: "Toan",
      classroom_ids: [clsObj.id],
      status: "published",
    }),
  });
  assert.ok(courseCreate.status === 200 || courseCreate.status === 201, courseCreate.text);
  const courseId = ((courseCreate.json!.course || courseCreate.json) as { id: string }).id;

  const secCreate = await api(`/api/courses/${courseId}/sections`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: t1Cookie },
    body: JSON.stringify({ title: "Chuong 1" }),
  });
  assert.ok(secCreate.status === 200 || secCreate.status === 201, secCreate.text);
  const sectionId = ((secCreate.json!.section || secCreate.json) as { id: string }).id;

  const l1 = await api(`/api/courses/${courseId}/lessons`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: t1Cookie },
    body: JSON.stringify({ section_id: sectionId, title: "Bai 1", kind: "text", content_text: "Hello" }),
  });
  const l2 = await api(`/api/courses/${courseId}/lessons`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: t1Cookie },
    body: JSON.stringify({ section_id: sectionId, title: "Bai 2", kind: "text", content_text: "World" }),
  });
  const l1Id = ((l1.json!.lesson || l1.json) as { id: string }).id;
  const l2Id = ((l2.json!.lesson || l2.json) as { id: string }).id;

  const p1 = await api(`/api/courses/${courseId}/progress`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: s1Cookie },
    body: JSON.stringify({ action: "toggle", lesson_id: l1Id, completed: true }),
  });
  assert.equal(p1.status, 200, p1.text);
  assert.equal(p1.json!.progress_pct, 50);

  const p2 = await api(`/api/courses/${courseId}/progress`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: s1Cookie },
    body: JSON.stringify({ action: "toggle", lesson_id: l2Id, completed: true }),
  });
  assert.equal(p2.status, 200, p2.text);
  assert.equal(p2.json!.progress_pct, 100);

  // 8. Teacher groups
  const tgCreate = await api("/api/teacher-groups", {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: t1Cookie },
    body: JSON.stringify({ name: "To Toan", description: "Shared" }),
  });
  assert.ok(tgCreate.status === 200 || tgCreate.status === 201, tgCreate.text);
  const tgObj = (tgCreate.json!.group || tgCreate.json) as { id: string; join_code: string };

  const tgJoin = await api("/api/teacher-groups/join", {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: t2Cookie },
    body: JSON.stringify({ code: tgObj.join_code }),
  });
  assert.equal(tgJoin.status, 200, tgJoin.text);

  const shareItem = await api(`/api/teacher-groups/${tgObj.id}/items`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: t1Cookie },
    body: JSON.stringify({ item_type: "exam", item_id: examId }),
  });
  assert.ok(shareItem.status === 200 || shareItem.status === 201, shareItem.text);

  // 9. Student dashboard, archives, hidden teachers, notifications, calc-emu models
  const sdRes = await api("/api/student/dashboard", { headers: { Cookie: s1Cookie } });
  assert.equal(sdRes.status, 200);

  const archRes = await api("/api/student/archives", {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: s1Cookie },
    body: JSON.stringify({ item_type: "exam", item_id: examId, archived: true }),
  });
  assert.equal(archRes.status, 200, archRes.text);

  const hideRes = await api("/api/student/hidden-teachers", {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: s1Cookie },
    body: JSON.stringify({ teacher_id: t1Id, hidden: true }),
  });
  assert.equal(hideRes.status, 200, hideRes.text);

  const notifList = await api("/api/notifications", { headers: { Cookie: s1Cookie } });
  assert.equal(notifList.status, 200);
  assert.ok(((notifList.json!.notifications as unknown[]) || []).length >= 1);

  const notifRead = await api("/api/notifications", {
    method: "PATCH",
    headers: { "Content-Type": "application/json", Cookie: s1Cookie },
    body: JSON.stringify({ action: "mark_all_read" }),
  });
  assert.equal(notifRead.status, 200);

  const notifDel = await api("/api/notifications", {
    method: "DELETE",
    headers: { Cookie: s1Cookie },
  });
  assert.equal(notifDel.status, 200);

  const calcRes = await api("/api/calc-emu/models");
  assert.equal(calcRes.status, 200);

  // Sanity verify t1Id and s1Id exist
  assert.ok(t1Id && s1Id);
  t1Cookie = mergeCookies(t1Cookie, "");
});
