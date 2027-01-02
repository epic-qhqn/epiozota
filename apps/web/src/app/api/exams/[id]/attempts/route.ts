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
import { logExamActivity } from "@/lib/exam/activityLog";
import {
  computeDurationSeconds,
  computeExamAnalytics,
  normalizeScore10,
  resolveAttemptClassroom,
  type ClassroomRosterSummary,
} from "@/lib/exam/examAnalytics";
import { getExamPasswordHash, isUserInAnyClassroom, loadExamByIdOrCode } from "@/lib/exam/exams";
import { gradeAttempt } from "@/lib/exam/grading";
import {
  computeCognitiveMastery,
  computeQuestionItemAnalysis,
  type AttemptDetailEntry,
  type QuestionItemAnalysisRow,
} from "@/lib/exam/itemAnalysis";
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
    const classRows = db
      .prepare(
        `SELECT c.id, c.name
         FROM exam_classrooms ec
         JOIN classrooms c ON c.id = ec.classroom_id
         WHERE ec.exam_id = ?
         ORDER BY c.name COLLATE NOCASE ASC`
      )
      .all(exam.id) as { id: string; name: string }[];

    const rosters: ClassroomRosterSummary[] = classRows.map((c) => {
      const students = db
        .prepare("SELECT full_name, user_id FROM classroom_students WHERE classroom_id = ?")
        .all(c.id) as { full_name: string; user_id: string | null }[];
      return {
        id: c.id,
        name: c.name,
        registered_count: students.length,
        student_user_ids: students.map((s) => s.user_id).filter((v): v is string => Boolean(v)),
        student_names_lower: students
          .map((s) => (s.full_name || "").trim().toLowerCase())
          .filter(Boolean),
      };
    });

    const rawRows = db
      .prepare(
        `SELECT id, exam_id, user_id, participant_name, participant_meta_json, score, max_score,
                detail_json, teacher_comment, graded_at,
                violation_count, violation_log_json, started_at, submitted_at, status
         FROM exam_attempts WHERE exam_id = ? ORDER BY submitted_at DESC, started_at DESC`
      )
      .all(exam.id) as Record<string, unknown>[];

    const parsedDetailsList: AttemptDetailEntry[][] = [];
    const scores10List: number[] = [];
    const detailsByClass = new Map<string, { details: AttemptDetailEntry[][]; scores10: number[] }>();

    const attempts = rawRows.map((r) => {
      let details: Record<string, unknown>[] = [];
      try {
        details = JSON.parse(String(r.detail_json || "[]"));
      } catch {}
      const resolvedClass = resolveAttemptClassroom(
        {
          user_id: (r.user_id as string | null) || null,
          participant_name: String(r.participant_name || ""),
        },
        rosters
      );
      const maxS = Number(r.max_score || 10);
      const scoreVal = r.score === null || r.score === undefined ? null : Number(r.score);
      const s10 = normalizeScore10(scoreVal, maxS);
      if (r.status === "submitted") {
        parsedDetailsList.push(details as unknown as AttemptDetailEntry[]);
        scores10List.push(s10);
        const bucket = detailsByClass.get(resolvedClass.id) || { details: [], scores10: [] };
        bucket.details.push(details as unknown as AttemptDetailEntry[]);
        bucket.scores10.push(s10);
        detailsByClass.set(resolvedClass.id, bucket);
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
        id: String(r.id),
        exam_id: String(r.exam_id),
        user_id: (r.user_id as string | null) || null,
        participant_name: String(r.participant_name || ""),
        participant_meta_json: r.participant_meta_json,
        classroom_id: resolvedClass.id,
        classroom_name: resolvedClass.name,
        score: scoreVal,
        max_score: maxS,
        score10: Math.round(s10 * 100) / 100,
        duration_seconds: computeDurationSeconds(
          r.started_at as string | null,
          r.submitted_at as string | null
        ),
        teacher_comment: String(r.teacher_comment || ""),
        graded_at: (r.graded_at as string | null) || null,
        essay_count: essayCount,
        needs_grading: needsGrading,
        violation_count: Number(r.violation_count || 0),
        violation_log: violationLog,
        started_at: (r.started_at as string | null) || null,
        submitted_at: String(r.submitted_at || ""),
        status: String(r.status || "submitted"),
      };
    });

    const analytics = computeExamAnalytics(attempts, rosters);
    const examWithAnswers = loadExamByIdOrCode(id, true);
    const questionAnalysis = examWithAnswers
      ? computeQuestionItemAnalysis(examWithAnswers.groups, parsedDetailsList, scores10List)
      : [];

    const questionAnalysisByClass: Record<string, QuestionItemAnalysisRow[]> = {
      all: questionAnalysis,
    };
    if (examWithAnswers) {
      for (const r of rosters) {
        const b = detailsByClass.get(r.id) || { details: [], scores10: [] };
        questionAnalysisByClass[r.id] = computeQuestionItemAnalysis(
          examWithAnswers.groups,
          b.details,
          b.scores10
        );
      }
      const freeBucket = detailsByClass.get("free") || { details: [], scores10: [] };
      questionAnalysisByClass.free = computeQuestionItemAnalysis(
        examWithAnswers.groups,
        freeBucket.details,
        freeBucket.scores10
      );
    }

    const cognitiveMastery = computeCognitiveMastery(questionAnalysis);
    const questionsPreview = examWithAnswers
      ? examWithAnswers.groups.flatMap((g) =>
          g.questions.map((q) => ({
            id: q.id,
            display_number: q.display_number,
            global_index: q.global_index,
            type: q.type,
            cognitive_level: q.cognitive_level || null,
            points: q.points ?? null,
            stem_text: q.stem_text,
            stem_segments: q.stem_segments,
            stem_tables: q.stem_tables,
            options: q.options,
            sub_items: q.sub_items,
            accepted_answers: q.accepted_answers,
            explanation_text: q.explanation_text,
          }))
        )
      : [];

    return NextResponse.json({
      attempts,
      is_owner: true,
      exam_title: exam.title,
      exam_code: exam.code,
      exam_meta: {
        id: exam.id,
        code: exam.code,
        title: exam.title,
        subject: exam.subject,
        status: exam.status,
        access_mode: exam.access_mode,
        total_questions: exam.total_questions,
        created_at: exam.created_at,
        owner_name: exam.owner_name || user?.display_name || "",
        classroom_ids: exam.classroom_ids || [],
      },
      assigned_classrooms: rosters.map((r) => ({
        id: r.id,
        name: r.name,
        registered_count: r.registered_count,
      })),
      analytics,
      question_analysis: questionAnalysis,
      question_analysis_by_class: questionAnalysisByClass,
      cognitive_mastery: cognitiveMastery,
      questions_preview: questionsPreview,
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

  logExamActivity(exam.id, user?.id || null, participantName, "submit_attempt", {
    score,
    max_score: maxScore,
    violations: violations.length,
  });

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
