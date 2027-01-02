import crypto from "node:crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import {
  destroySession,
  getCurrentUser,
  getSessionCookieName,
  verifyPassword,
} from "@/lib/auth/session";
import { getDb } from "@/lib/db/sqlite";
import { getExamPasswordHash, isUserInAnyClassroom, loadExamByIdOrCode } from "@/lib/exam/exams";
import { gradeAttempt } from "@/lib/exam/grading";
import { computeQuestionItemAnalysis, type AttemptDetailEntry } from "@/lib/exam/itemAnalysis";
import { createNotification } from "@/lib/notifications";
import type { AttemptAnswerMap, ViolationLogEntry } from "@/lib/types";

const GUEST_COOKIE = "epiozota_guest_id";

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
    const rawRows = db
      .prepare(
        `SELECT id, exam_id, user_id, participant_name, participant_meta_json, score, max_score,
                detail_json, teacher_comment, graded_at,
                violation_count, violation_log_json, started_at, submitted_at, status
         FROM exam_attempts WHERE exam_id = ? ORDER BY submitted_at DESC, started_at DESC`
      )
      .all(exam.id) as Record<string, unknown>[];

    const parsedDetailsList: AttemptDetailEntry[][] = [];
    const attempts = rawRows.map((r) => {
      let details: Record<string, unknown>[] = [];
      try {
        details = JSON.parse(String(r.detail_json || "[]"));
      } catch {}
      if (r.status === "submitted") {
        parsedDetailsList.push(details as unknown as AttemptDetailEntry[]);
      }
      const essayCount = details.filter((d) => d.type === "essay").length;
      const needsGrading =
        essayCount > 0 &&
        !r.graded_at &&
        details.some((d) => d.type === "essay" && d.is_correct === null);
      let violationLog: { at: string; reason: string }[] = [];
      try {
        violationLog = JSON.parse(String(r.violation_log_json || "[]"));
      } catch {}

      return {
        id: r.id,
        exam_id: r.exam_id,
        user_id: r.user_id,
        participant_name: r.participant_name,
        participant_meta_json: r.participant_meta_json,
        score: r.score,
        max_score: r.max_score,
        teacher_comment: String(r.teacher_comment || ""),
        graded_at: r.graded_at || null,
        essay_count: essayCount,
        needs_grading: needsGrading,
        violation_count: Number(r.violation_count || 0),
        violation_log: violationLog,
        started_at: r.started_at,
        submitted_at: r.submitted_at,
        status: r.status,
      };
    });

    const examWithAnswers = loadExamByIdOrCode(id, true);
    const questionAnalysis = examWithAnswers
      ? computeQuestionItemAnalysis(examWithAnswers.groups, parsedDetailsList)
      : [];

    return NextResponse.json({
      attempts,
      is_owner: true,
      exam_title: exam.title,
      exam_code: exam.code,
      question_analysis: questionAnalysis,
    });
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
  if (!isOwner && exam.access_mode === "auth" && (exam.classroom_ids?.length || 0) > 0) {
    if (!user) {
      return NextResponse.json({ error: "Vui lòng đăng nhập để làm đề thi này." }, { status: 401 });
    }
    if (!isUserInAnyClassroom(user.id, user.display_name, exam.classroom_ids!)) {
      return NextResponse.json(
        { error: "Đề thi này chỉ dành cho học sinh thuộc lớp được giao." },
        { status: 403 }
      );
    }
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

  const cookieJar = await cookies();
  const existingGuestToken = cookieJar.get(GUEST_COOKIE)?.value || "";
  const participantName = (body.participant_name || user?.display_name || "Thí sinh tự do")
    .trim()
    .slice(0, 80);

  const db = getDb();
  if (!isOwner && exam.config.max_attempts > 0) {
    let usedCount = 0;
    if (user) {
      const cnt = db
        .prepare(
          "SELECT COUNT(*) AS c FROM exam_attempts WHERE exam_id = ? AND user_id = ? AND status = 'submitted'"
        )
        .get(exam.id, user.id) as { c: number };
      usedCount = Number(cnt?.c || 0);
    } else if (existingGuestToken) {
      const cnt = db
        .prepare(
          `SELECT COUNT(*) AS c FROM exam_attempts
           WHERE exam_id = ? AND user_id IS NULL AND status = 'submitted'
             AND (guest_token = ? OR (guest_token IS NULL AND lower(trim(participant_name)) = lower(trim(?))))`
        )
        .get(exam.id, existingGuestToken, participantName) as { c: number };
      usedCount = Number(cnt?.c || 0);
    } else {
      const cnt = db
        .prepare(
          `SELECT COUNT(*) AS c FROM exam_attempts
           WHERE exam_id = ? AND user_id IS NULL AND status = 'submitted'
             AND lower(trim(participant_name)) = lower(trim(?))`
        )
        .get(exam.id, participantName) as { c: number };
      usedCount = Number(cnt?.c || 0);
    }
    if (usedCount >= exam.config.max_attempts) {
      return NextResponse.json(
        { error: `Bạn đã hết ${exam.config.max_attempts} lượt làm đề này.` },
        { status: 403 }
      );
    }
  }

  const guestTokenToStore = user
    ? null
    : existingGuestToken || crypto.randomBytes(16).toString("hex");

  const allQuestions = exam.groups.flatMap((g) => g.questions);
  const { score, maxScore, details } = gradeAttempt(
    allQuestions,
    body.answers || {},
    exam.grading_config,
    exam.config
  );

  const attemptId = crypto.randomUUID();
  const now = new Date().toISOString();
  const startedAt = body.started_at || now;
  const violations = Array.isArray(body.violations) ? body.violations.slice(0, 100) : [];

  db.prepare(
    `INSERT INTO exam_attempts (id, exam_id, user_id, guest_token, participant_name, participant_meta_json,
                                answers_json, score, max_score, detail_json, seed,
                                violation_count, violation_log_json, started_at, submitted_at, status)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'submitted')`
  ).run(
    attemptId,
    exam.id,
    user?.id || null,
    guestTokenToStore,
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

  if (!isOwner && exam.owner_id) {
    createNotification({
      userId: exam.owner_id,
      type: "exam",
      title: `${participantName} vừa nộp bài thi`,
      body: `${exam.title} - Điểm: ${score}/${maxScore}`,
      link: `/exam/${exam.code}/result/${attemptId}?grade=1`,
    });
  }

  const isClosed = exam.config.close_at
    ? new Date(exam.config.close_at).getTime() <= nowMs
    : false;
  const canShowScoreNow =
    isOwner ||
    exam.config.show_score_policy === "after_submit" ||
    (exam.config.show_score_policy === "after_close" && isClosed);

  let labLoggedOut = false;
  if (exam.config.lab_mode && !isOwner && user) {
    const sessionToken = cookieJar.get(getSessionCookieName())?.value;
    if (sessionToken) {
      destroySession(sessionToken);
    }
    labLoggedOut = true;
  }

  const res = NextResponse.json({
    attempt_id: attemptId,
    exam_code: exam.code,
    score: canShowScoreNow ? score : null,
    max_score: maxScore,
    lab_logged_out: labLoggedOut,
  });

  if (labLoggedOut) {
    res.cookies.set(getSessionCookieName(), "", {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      maxAge: 0,
    });
  }

  if (!user && guestTokenToStore) {
    res.cookies.set(GUEST_COOKIE, guestTokenToStore, {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60 * 24 * 30,
    });
  }

  return res;
}
