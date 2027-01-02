import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/session";
import { getDb } from "@/lib/db/sqlite";
import { logExamActivity } from "@/lib/exam/activityLog";
import { loadExamByIdOrCode } from "@/lib/exam/exams";
import { createNotification } from "@/lib/notifications";
import { DEFAULT_EXAM_CONFIG, type ExamOnlineConfig } from "@/lib/types";

export async function GET(
  _req: Request,
  context: { params: Promise<{ attemptId: string }> }
) {
  const { attemptId } = await context.params;
  const user = await getCurrentUser();
  const db = getDb();

  const row = db
    .prepare(
      `SELECT a.*, e.code AS exam_code, e.title AS exam_title, e.owner_id, e.total_questions, e.config_json
       FROM exam_attempts a
       JOIN exams e ON e.id = a.exam_id
       WHERE a.id = ?`
    )
    .get(attemptId) as Record<string, unknown> | undefined;

  if (!row) {
    return NextResponse.json({ error: "Không tìm thấy bài làm." }, { status: 404 });
  }

  const isOwner = Boolean(user && user.id === row.owner_id);
  const rawCfg = row.config_json ? JSON.parse(row.config_json as string) : {};
  const cfg: ExamOnlineConfig = { ...DEFAULT_EXAM_CONFIG, ...rawCfg };
  const isClosed = cfg.close_at ? new Date(cfg.close_at).getTime() <= Date.now() : false;

  const canShowScore =
    isOwner ||
    cfg.show_score_policy === "after_submit" ||
    (cfg.show_score_policy === "after_close" && isClosed);

  const scoreNum = Number(row.score || 0);
  const canShowAnswers =
    isOwner ||
    cfg.show_answer_policy === "after_submit" ||
    (cfg.show_answer_policy === "after_close" && isClosed) ||
    (cfg.show_answer_policy === "min_score" && scoreNum >= (cfg.min_score_to_show_answer || 0));

  const rawDetails = JSON.parse((row.detail_json as string) || "[]") as Record<string, unknown>[];
  const hasUngradedEssay = rawDetails.some(
    (d) => d.type === "essay" && !row.graded_at && d.is_correct === null
  );
  const filteredDetails = canShowAnswers
    ? rawDetails.map((d) => {
        if (!isOwner && cfg.hide_answer_for_wrong && d.is_correct === false) {
          return {
            ...d,
            expected: null,
            explanation_text: "",
            answer_hidden_for_retry: true,
          };
        }
        return d;
      })
    : rawDetails.map((d) => ({
        question_id: d.question_id,
        type: d.type,
        earned: canShowScore ? d.earned : null,
        max_points: d.max_points,
        is_correct: null,
        user_answer: d.user_answer,
        expected: null,
        explanation_text: "",
        teacher_note: canShowScore ? d.teacher_note || "" : "",
      }));

  const startedMs = row.started_at ? new Date(String(row.started_at)).getTime() : NaN;
  const submittedMs = row.submitted_at ? new Date(String(row.submitted_at)).getTime() : NaN;
  const durationSeconds =
    Number.isFinite(startedMs) && Number.isFinite(submittedMs) && submittedMs >= startedMs
      ? Math.max(0, Math.round((submittedMs - startedMs) / 1000))
      : null;

  const correctCount = rawDetails.filter((d) => d.is_correct === true).length;
  const totalQuestions = Number(row.total_questions || rawDetails.length);

  // Never include answer keys inside groups so hide_answer_for_wrong stays enforced
  const examData = canShowAnswers ? loadExamByIdOrCode(row.exam_id as string, false) : null;
  const canShowTranscript = Boolean(
    isOwner || (canShowAnswers && cfg.audio_show_transcript_after_submit !== false)
  );
  if (canShowTranscript && examData) {
    const gTr = new Map<string, string>();
    const gRows = db
      .prepare("SELECT id, transcript FROM exam_groups WHERE exam_id = ?")
      .all(row.exam_id as string) as { id: string; transcript?: string }[];
    for (const gr of gRows) gTr.set(gr.id, String(gr.transcript || ""));
    const qTr = new Map<string, string>();
    const qRows = db
      .prepare("SELECT id, transcript FROM questions WHERE exam_id = ?")
      .all(row.exam_id as string) as { id: string; transcript?: string }[];
    for (const qr of qRows) qTr.set(qr.id, String(qr.transcript || ""));
    for (const g of examData.groups) {
      g.transcript = gTr.get(g.id) || "";
      for (const q of g.questions) {
        q.transcript = qTr.get(q.id) || "";
      }
    }
  }

  return NextResponse.json({
    attempt: {
      id: row.id,
      exam_id: row.exam_id,
      exam_code: row.exam_code,
      exam_title: row.exam_title,
      participant_name: row.participant_name,
      score: canShowScore ? row.score : null,
      max_score: row.max_score,
      can_show_score: canShowScore,
      can_show_answers: canShowAnswers,
      can_show_transcript: canShowTranscript,
      hide_answer_for_wrong: Boolean(cfg.hide_answer_for_wrong),
      hide_leaderboard: Boolean(cfg.hide_leaderboard),
      lab_mode: Boolean(cfg.lab_mode),
      duration_seconds: durationSeconds,
      correct_count: canShowScore || canShowAnswers ? correctCount : null,
      total_questions: totalQuestions,
      reset_numbering_per_group: Boolean(cfg.reset_numbering_per_group),
      groups: examData?.groups ?? [],
      violation_count: row.violation_count || 0,
      violation_log: isOwner ? JSON.parse((row.violation_log_json as string) || "[]") : undefined,
      participant_meta: isOwner && row.participant_meta_json
        ? JSON.parse(row.participant_meta_json as string)
        : undefined,
      teacher_comment: (row.teacher_comment as string) || "",
      graded_at: (row.graded_at as string) || null,
      has_ungraded_essay: hasUngradedEssay,
      started_at: row.started_at,
      submitted_at: row.submitted_at,
      details: filteredDetails,
      is_owner: isOwner,
    },
  });
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export async function PATCH(
  req: Request,
  context: { params: Promise<{ attemptId: string }> }
) {
  const { attemptId } = await context.params;
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Vui lòng đăng nhập." }, { status: 401 });
  }

  const db = getDb();
  const row = db
    .prepare(
      `SELECT a.*, e.owner_id, e.title AS exam_title, e.code AS exam_code
       FROM exam_attempts a
       JOIN exams e ON e.id = a.exam_id
       WHERE a.id = ?`
    )
    .get(attemptId) as Record<string, unknown> | undefined;

  if (!row) {
    return NextResponse.json({ error: "Không tìm thấy bài làm." }, { status: 404 });
  }
  if (row.owner_id !== user.id) {
    return NextResponse.json({ error: "Bạn không có quyền chấm bài làm này." }, { status: 403 });
  }

  const body = (await req.json().catch(() => ({}))) as {
    grades?: Array<{
      question_id: string;
      earned: number;
      teacher_note?: string;
      is_correct?: boolean | null;
    }>;
    teacher_comment?: string;
  };

  const details = JSON.parse((row.detail_json as string) || "[]") as Record<string, unknown>[];
  const gradeMap = new Map<
    string,
    { earned: number; teacher_note?: string; is_correct?: boolean | null }
  >();
  if (Array.isArray(body.grades)) {
    for (const g of body.grades) {
      if (g && typeof g.question_id === "string") {
        gradeMap.set(g.question_id, g);
      }
    }
  }

  let newScore = 0;
  const updatedDetails = details.map((d) => {
    const qid = String(d.question_id || "");
    const maxPts = Number(d.max_points || 0);
    const patch = gradeMap.get(qid);
    if (patch) {
      const rawEarned = Number(patch.earned);
      const clamped = Number.isFinite(rawEarned)
        ? Math.max(0, Math.min(maxPts > 0 ? maxPts : rawEarned, rawEarned))
        : Number(d.earned || 0);
      const earned = round2(clamped);
      const isCorrect =
        patch.is_correct !== undefined
          ? patch.is_correct
          : earned > 0
          ? true
          : false;
      newScore += earned;
      return {
        ...d,
        earned,
        is_correct: isCorrect,
        teacher_note:
          patch.teacher_note !== undefined
            ? String(patch.teacher_note).slice(0, 1000)
            : String(d.teacher_note || ""),
      };
    }
    newScore += Number(d.earned || 0);
    return d;
  });

  newScore = round2(newScore);
  const teacherComment =
    body.teacher_comment !== undefined
      ? String(body.teacher_comment).slice(0, 2000)
      : String(row.teacher_comment || "");
  const gradedAt = new Date().toISOString();

  db.prepare(
    `UPDATE exam_attempts
     SET score = ?, detail_json = ?, teacher_comment = ?, graded_at = ?
     WHERE id = ?`
  ).run(newScore, JSON.stringify(updatedDetails), teacherComment, gradedAt, attemptId);

  logExamActivity(String(row.exam_id), user.id, user.display_name, "grade_attempt", {
    attempt_id: attemptId,
    participant_name: String(row.participant_name || ""),
    score: newScore,
    max_score: Number(row.max_score || 0),
  });

  if (row.user_id && String(row.user_id) !== user.id) {
    createNotification({
      userId: String(row.user_id),
      type: "grade",
      title: "Giáo viên đã chấm bài thi",
      body: `${String(row.exam_title || "Đề thi")} - Điểm: ${newScore}/${Number(row.max_score || 0)}`,
      link: `/exam/${String(row.exam_code)}/result/${attemptId}`,
    });
  }

  return NextResponse.json({
    ok: true,
    score: newScore,
    max_score: Number(row.max_score || 0),
    teacher_comment: teacherComment,
    graded_at: gradedAt,
    details: updatedDetails,
  });
}

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ attemptId: string }> }
) {
  const { attemptId } = await context.params;
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Vui lòng đăng nhập." }, { status: 401 });
  }

  const db = getDb();
  const row = db
    .prepare(
      `SELECT a.id, a.exam_id, a.participant_name, e.owner_id
       FROM exam_attempts a
       JOIN exams e ON e.id = a.exam_id
       WHERE a.id = ?`
    )
    .get(attemptId) as { id: string; exam_id: string; participant_name: string; owner_id: string } | undefined;

  if (!row) {
    return NextResponse.json({ error: "Không tìm thấy bài làm." }, { status: 404 });
  }
  if (row.owner_id !== user.id) {
    return NextResponse.json({ error: "Bạn không có quyền xóa bài làm này." }, { status: 403 });
  }

  db.prepare("DELETE FROM exam_attempts WHERE id = ?").run(attemptId);
  logExamActivity(row.exam_id, user.id, user.display_name, "delete_attempt", {
    attempt_id: attemptId,
    participant_name: row.participant_name || "",
  });
  return NextResponse.json({ ok: true });
}
