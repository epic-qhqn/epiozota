import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { getCurrentUser, verifyPassword } from "@/lib/auth/session";
import { getDb } from "@/lib/db/sqlite";
import { getExamPasswordHash, loadExamByIdOrCode } from "@/lib/exam/exams";
import { gradeAttempt } from "@/lib/exam/grading";
import type { AttemptAnswerMap, ViolationLogEntry } from "@/lib/types";

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const user = await getCurrentUser();
  const exam = loadExamByIdOrCode(id, false);
  if (!exam) return NextResponse.json({ error: "Không tìm thấy đề thi." }, { status: 404 });

  const db = getDb();
  const isOwner = Boolean(user && user.id === exam.owner_id);

  if (isOwner) {
    const rows = db
      .prepare(
        `SELECT id, exam_id, user_id, participant_name, participant_meta_json, score, max_score,
                violation_count, violation_log_json, started_at, submitted_at, status
         FROM exam_attempts WHERE exam_id = ? ORDER BY submitted_at DESC, started_at DESC`
      )
      .all(exam.id);
    return NextResponse.json({ attempts: rows, is_owner: true, exam_title: exam.title, exam_code: exam.code });
  }

  if (!user) return NextResponse.json({ attempts: [], is_owner: false });

  const rows = db
    .prepare(
      `SELECT id, exam_id, user_id, participant_name, score, max_score, started_at, submitted_at, status
       FROM exam_attempts WHERE exam_id = ? AND user_id = ? ORDER BY submitted_at DESC, started_at DESC`
    )
    .all(exam.id, user.id);
  return NextResponse.json({ attempts: rows, is_owner: false });
}

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const user = await getCurrentUser();
  const exam = loadExamByIdOrCode(id, true);
  if (!exam) return NextResponse.json({ error: "Không tìm thấy đề thi." }, { status: 404 });

  const isOwner = Boolean(user && user.id === exam.owner_id);
  if (exam.status !== "published" && !isOwner) {
    return NextResponse.json({ error: "Đề thi chưa xuất bản." }, { status: 403 });
  }

  const nowMs = Date.now();
  if (!isOwner) {
    if (exam.config.open_at && new Date(exam.config.open_at).getTime() > nowMs) {
      return NextResponse.json({ error: "Chưa đến thời gian mở đề thi." }, { status: 403 });
    }
    if (exam.config.close_at && new Date(exam.config.close_at).getTime() < nowMs) {
      return NextResponse.json({ error: "Đã hết thời gian làm bài của đề thi." }, { status: 403 });
    }
  }

  const body = (await req.json()) as {
    participant_name?: string;
    participant_meta?: Record<string, string>;
    password?: string;
    answers: AttemptAnswerMap;
    started_at?: string;
    seed?: number;
    violations?: ViolationLogEntry[];
  };

  if (!isOwner) {
    const pwHash = getExamPasswordHash(exam.id);
    if (pwHash && !(await verifyPassword(body.password || "", pwHash))) {
      return NextResponse.json({ error: "Mật khẩu đề thi không đúng." }, { status: 403 });
    }
  }

  const db = getDb();
  if (!isOwner && user && exam.config.max_attempts > 0) {
    const cnt = db
      .prepare("SELECT COUNT(*) AS c FROM exam_attempts WHERE exam_id = ? AND user_id = ? AND status = 'submitted'")
      .get(exam.id, user.id) as { c: number };
    if (cnt.c >= exam.config.max_attempts) {
      return NextResponse.json(
        { error: `Bạn đã hết ${exam.config.max_attempts} lượt làm đề này.` },
        { status: 403 }
      );
    }
  }

  const participantName = (body.participant_name || user?.display_name || "Thí sinh tự do").trim().slice(0, 80);
  const allQuestions = exam.groups.flatMap((g) => g.questions);
  const { score, maxScore, details } = gradeAttempt(allQuestions, body.answers || {}, exam.grading_config, exam.config);

  const attemptId = crypto.randomUUID();
  const now = new Date().toISOString();
  const startedAt = body.started_at || now;
  const violations = Array.isArray(body.violations) ? body.violations.slice(0, 100) : [];

  db.prepare(
    `INSERT INTO exam_attempts (id, exam_id, user_id, participant_name, participant_meta_json,
                                answers_json, score, max_score, detail_json, seed,
                                violation_count, violation_log_json, started_at, submitted_at, status)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'submitted')`
  ).run(
    attemptId,
    exam.id,
    user?.id || null,
    participantName,
    body.participant_meta ? JSON.stringify(body.participant_meta) : null,
    JSON.stringify(body.answers || {}),
    score,
    maxScore,
    JSON.stringify(details),
    body.seed ?? null,
    violations.length,
    JSON.stringify(violations),
    startedAt,
    now
  );

  return NextResponse.json({
    attempt_id: attemptId,
    exam_code: exam.code,
    score: exam.config.show_score_policy === "never" && !isOwner ? null : score,
    max_score: maxScore,
  });
}
