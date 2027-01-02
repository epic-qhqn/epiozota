import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/session";
import { getDb } from "@/lib/db/sqlite";
import { loadExamByIdOrCode } from "@/lib/exam/exams";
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
      hide_answer_for_wrong: Boolean(cfg.hide_answer_for_wrong),
      duration_seconds: durationSeconds,
      correct_count: correctCount,
      total_questions: totalQuestions,
      reset_numbering_per_group: Boolean(cfg.reset_numbering_per_group),
      groups: examData?.groups ?? [],
      violation_count: row.violation_count || 0,
      violation_log: isOwner ? JSON.parse((row.violation_log_json as string) || "[]") : undefined,
      started_at: row.started_at,
      submitted_at: row.submitted_at,
      details: filteredDetails,
      is_owner: isOwner,
    },
  });
}
