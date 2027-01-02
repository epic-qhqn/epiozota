import type { GroupDTO } from "../types";

export interface GradeDetailLike {
  question_id: string;
  type: string;
  is_correct: boolean | null;
  user_answer?: unknown;
  answer_hidden_for_retry?: boolean;
}

export interface GroupBreakdownRow {
  groupId: string;
  title: string;
  total: number;
  correct: number;
  wrong: number;
  unanswered: number;
  pct: number;
}

export interface LevelBreakdownRow {
  level: string;
  total: number;
  correct: number;
  pct: number;
}

export interface ResultBreakdown {
  byGroup: GroupBreakdownRow[];
  byLevel: LevelBreakdownRow[];
  practiceQuestionIds: string[];
}

function isUnanswered(d?: GradeDetailLike): boolean {
  if (!d) return true;
  if (d.type === "mcq") return !d.user_answer;
  if (d.type === "true_false") {
    const obj = (
      d.user_answer && typeof d.user_answer === "object"
        ? d.user_answer
        : {}
    ) as Record<string, unknown>;
    return !Object.values(obj).some((v) => v === true || v === false);
  }
  return !(typeof d.user_answer === "string" && d.user_answer.trim().length > 0);
}

export function computeResultBreakdown(
  groups: GroupDTO[],
  details: GradeDetailLike[]
): ResultBreakdown {
  const detailMap = new Map<string, GradeDetailLike>();
  for (const d of details) detailMap.set(d.question_id, d);

  const byGroup: GroupBreakdownRow[] = [];
  const levelStats = new Map<string, { total: number; correct: number }>();
  const practiceQuestionIds: string[] = [];

  for (const g of groups || []) {
    let total = 0;
    let correct = 0;
    let wrong = 0;
    let unanswered = 0;

    for (const q of g.questions || []) {
      const d = detailMap.get(q.id);
      total += 1;
      const unans = isUnanswered(d);
      if (unans) {
        unanswered += 1;
      } else if (d?.is_correct === true) {
        correct += 1;
      } else if (d?.is_correct === false) {
        wrong += 1;
      }

      if (q.cognitive_level) {
        const lvl = q.cognitive_level.trim().toUpperCase();
        const prev = levelStats.get(lvl) || { total: 0, correct: 0 };
        prev.total += 1;
        if (d?.is_correct === true) prev.correct += 1;
        levelStats.set(lvl, prev);
      }

      // Strictly exclude essay and answer_hidden_for_retry questions
      if (
        d &&
        !d.answer_hidden_for_retry &&
        d.type !== "essay" &&
        (unans || d.is_correct === false)
      ) {
        practiceQuestionIds.push(q.id);
      }
    }

    byGroup.push({
      groupId: g.id,
      title: g.title || "Nhóm câu hỏi",
      total,
      correct,
      wrong,
      unanswered,
      pct: total > 0 ? Math.round((correct / total) * 100) : 0,
    });
  }

  const order = ["NB", "TH", "VD", "VDC"];
  const byLevel: LevelBreakdownRow[] = Array.from(levelStats.entries())
    .sort((a, b) => {
      const ia = order.indexOf(a[0]);
      const ib = order.indexOf(b[0]);
      return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
    })
    .map(([level, s]) => ({
      level,
      total: s.total,
      correct: s.correct,
      pct: s.total > 0 ? Math.round((s.correct / s.total) * 100) : 0,
    }));

  return { byGroup, byLevel, practiceQuestionIds };
}
