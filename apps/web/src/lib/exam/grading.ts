import type { AttemptAnswerMap, ExamOnlineConfig, GradingConfig, QuestionDTO } from "../types";

export interface QuestionGradeDetail {
  question_id: string;
  type: QuestionDTO["type"];
  earned: number;
  max_points: number;
  is_correct: boolean | null;
  correct_sub_count?: number;
  total_sub_count?: number;
  user_answer?: unknown;
  expected?: unknown;
  explanation_text?: string;
}

export function normalizeShortAnswer(input: string): string {
  return input
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ")
    .replace(/,/g, ".");
}

export function gradeAttempt(
  questions: QuestionDTO[],
  answers: AttemptAnswerMap,
  cfg: GradingConfig,
  onlineCfg?: Partial<ExamOnlineConfig>
): { score: number; maxScore: number; details: QuestionGradeDetail[] } {
  let score = 0;
  let maxScore = 0;
  const details: QuestionGradeDetail[] = [];

  const tfPct = onlineCfg?.tf_scale_percent;
  const tfScale = tfPct
    ? { 1: tfPct[1] / 100, 2: tfPct[2] / 100, 3: tfPct[3] / 100, 4: tfPct[4] / 100 }
    : cfg.tf_scale;

  for (const q of questions) {
    const ans = answers[q.id];

    if (q.type === "mcq") {
      const qMax = q.points ?? cfg.mcq_points;
      const correctOpt = q.options.find((o) => o.is_correct);
      const userChoice = ans && ans.type === "mcq" ? ans.choice : null;
      const isRight = Boolean(correctOpt && userChoice && correctOpt.key === userChoice);
      const earned = isRight ? qMax : 0;
      score += earned;
      maxScore += qMax;
      details.push({
        question_id: q.id,
        type: q.type,
        earned: round2(earned),
        max_points: round2(qMax),
        is_correct: correctOpt ? isRight : null,
        user_answer: userChoice,
        expected: correctOpt?.key ?? null,
        explanation_text: q.explanation_text || "",
      });
    } else if (q.type === "true_false") {
      const totalSub = q.sub_items.length || 4;
      const qMax = q.points ?? 1.0;
      const userChoices = ans && ans.type === "true_false" ? ans.choices : {};
      let correctSub = 0;
      let hasAnyKey = false;
      const expectedMap: Record<string, boolean | null> = {};

      for (const si of q.sub_items) {
        expectedMap[si.key] = si.answer;
        if (si.answer !== null && si.answer !== undefined) {
          hasAnyKey = true;
          if (userChoices[si.key] === si.answer) {
            correctSub += 1;
          }
        }
      }

      let earned = 0;
      if (hasAnyKey) {
        if (cfg.tf_mode === "vn_2025" && totalSub === 4) {
          const table: Record<number, number> = {
            0: 0,
            1: tfScale[1],
            2: tfScale[2],
            3: tfScale[3],
            4: tfScale[4],
          };
          earned = (table[correctSub] ?? 0) * qMax;
        } else {
          earned = (correctSub / Math.max(1, totalSub)) * qMax;
        }
      }

      score += earned;
      maxScore += qMax;
      details.push({
        question_id: q.id,
        type: q.type,
        earned: round2(earned),
        max_points: round2(qMax),
        is_correct: hasAnyKey ? correctSub === totalSub : null,
        correct_sub_count: correctSub,
        total_sub_count: totalSub,
        user_answer: userChoices,
        expected: expectedMap,
        explanation_text: q.explanation_text || "",
      });
    } else if (q.type === "short_answer") {
      const qMax = q.points ?? cfg.short_answer_points;
      const rawVal = ans && ans.type === "short_answer" ? ans.value : "";
      const normUser = normalizeShortAnswer(rawVal);
      const hasKey = q.accepted_answers.length > 0;
      const isRight =
        hasKey &&
        Boolean(normUser) &&
        q.accepted_answers.some((acc) => normalizeShortAnswer(acc) === normUser);
      const earned = isRight ? qMax : 0;
      score += earned;
      maxScore += qMax;
      details.push({
        question_id: q.id,
        type: q.type,
        earned: round2(earned),
        max_points: round2(qMax),
        is_correct: hasKey ? isRight : null,
        user_answer: rawVal,
        expected: q.accepted_answers,
        explanation_text: q.explanation_text || "",
      });
    } else {
      const qMax = q.points ?? 1.0;
      maxScore += qMax;
      details.push({
        question_id: q.id,
        type: q.type,
        earned: 0,
        max_points: round2(qMax),
        is_correct: null,
        user_answer: ans && ans.type === "essay" ? ans.value : "",
        expected: null,
        explanation_text: q.explanation_text || "",
      });
    }
  }

  return {
    score: round2(score),
    maxScore: round2(maxScore),
    details,
  };
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}
