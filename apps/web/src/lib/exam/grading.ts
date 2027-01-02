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
    .normalize("NFC")
    .replace(/[\u2212\u2013\u2014]/g, "-")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ")
    .replace(/,/g, ".");
}

const NUMERIC_SHORT_RE = /^[+-]?(?:\d+(?:\.\d+)?|\.\d+)$/;

export function isShortAnswerMatch(userRaw: string, acceptedRaw: string): boolean {
  const a = normalizeShortAnswer(userRaw);
  const b = normalizeShortAnswer(acceptedRaw);
  if (!a || !b) return false;
  if (a === b) return true;

  const numStrA = a.replace(/^([+-])\s+/, "$1");
  const numStrB = b.replace(/^([+-])\s+/, "$1");
  if (NUMERIC_SHORT_RE.test(numStrA) && NUMERIC_SHORT_RE.test(numStrB)) {
    const na = Number(numStrA);
    const nb = Number(numStrB);
    if (Number.isFinite(na) && Number.isFinite(nb)) {
      return Math.abs(na - nb) < 1e-9;
    }
  }
  return false;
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
  const clampRatio = (v: number, fallback: number): number => {
    const r = Number.isFinite(v) ? v / 100 : fallback;
    return Math.max(0, Math.min(1, r));
  };
  const tfScale = tfPct
    ? {
        1: clampRatio(tfPct[1], cfg.tf_scale[1]),
        2: clampRatio(tfPct[2], cfg.tf_scale[2]),
        3: clampRatio(tfPct[3], cfg.tf_scale[3]),
        4: clampRatio(tfPct[4], cfg.tf_scale[4]),
      }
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
      const totalSub = q.sub_items.length;
      const qMax = q.points ?? 1.0;
      const userChoices = ans && ans.type === "true_false" ? ans.choices : {};
      let correctSub = 0;
      let keyedSub = 0;
      const expectedMap: Record<string, boolean | null> = {};

      for (const si of q.sub_items) {
        expectedMap[si.key] = si.answer;
        if (si.answer !== null && si.answer !== undefined) {
          keyedSub += 1;
          if (userChoices[si.key] === si.answer) {
            correctSub += 1;
          }
        }
      }

      let earned = 0;
      if (keyedSub > 0) {
        if (cfg.tf_mode === "vn_2025" && totalSub === 4 && keyedSub === 4) {
          const table: Record<number, number> = {
            0: 0,
            1: tfScale[1],
            2: tfScale[2],
            3: tfScale[3],
            4: tfScale[4],
          };
          earned = (table[correctSub] ?? 0) * qMax;
        } else {
          earned = (correctSub / keyedSub) * qMax;
        }
      }

      score += earned;
      maxScore += qMax;
      details.push({
        question_id: q.id,
        type: q.type,
        earned: round2(earned),
        max_points: round2(qMax),
        is_correct: keyedSub > 0 ? correctSub === keyedSub : null,
        correct_sub_count: correctSub,
        total_sub_count: totalSub,
        user_answer: userChoices,
        expected: expectedMap,
        explanation_text: q.explanation_text || "",
      });
    } else if (q.type === "short_answer") {
      const qMax = q.points ?? cfg.short_answer_points;
      const rawVal = ans && ans.type === "short_answer" ? ans.value : "";
      const hasKey = q.accepted_answers.length > 0;
      const isRight =
        hasKey &&
        q.accepted_answers.some((acc) => isShortAnswerMatch(rawVal, acc));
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
