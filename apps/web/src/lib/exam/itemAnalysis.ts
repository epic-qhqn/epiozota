import type { GroupDTO } from "../types";

export interface AttemptDetailEntry {
  question_id: string;
  type: string;
  is_correct: boolean | null;
  user_answer?: unknown;
}

export interface ChoiceDistributionEntry {
  key: string;
  count: number;
  pct: number;
  is_correct: boolean;
}

export interface QuestionItemAnalysisRow {
  question_id: string;
  display_number: string;
  global_index: number;
  type: string;
  cognitive_level: string | null;
  stem_preview: string;
  total_attempts: number;
  answered_count: number;
  correct_count: number;
  wrong_count: number;
  unanswered_count: number;
  correct_rate: number;
  difficulty: "hard" | "medium" | "easy" | "ungraded";
  top_wrong_choice: string | null;
  choice_distribution: ChoiceDistributionEntry[];
  discrimination_index: number | null;
}

export interface CognitiveMasteryRow {
  level: string;
  question_count: number;
  avg_correct_rate: number;
}

function isDetailUnanswered(d?: AttemptDetailEntry): boolean {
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

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export function computeQuestionItemAnalysis(
  groups: GroupDTO[],
  attemptDetailsList: AttemptDetailEntry[][],
  attemptScores10?: number[]
): QuestionItemAnalysisRow[] {
  const rows: QuestionItemAnalysisRow[] = [];

  // Precompute upper 27% and lower 27% indices for discrimination index (D-index)
  let upperIndices: number[] = [];
  let lowerIndices: number[] = [];
  if (
    attemptScores10 &&
    attemptScores10.length === attemptDetailsList.length &&
    attemptDetailsList.length >= 4
  ) {
    const indexed = attemptScores10.map((s, i) => ({ s, i })).sort((a, b) => b.s - a.s);
    const k = Math.max(1, Math.round(indexed.length * 0.27));
    upperIndices = indexed.slice(0, k).map((x) => x.i);
    lowerIndices = indexed.slice(indexed.length - k).map((x) => x.i);
  }

  for (const g of groups || []) {
    for (const q of g.questions || []) {
      let total = 0;
      let correct = 0;
      let wrong = 0;
      let unanswered = 0;
      const wrongChoiceCounts = new Map<string, number>();
      const allChoiceCounts = new Map<string, number>();
      for (const opt of q.options || []) {
        allChoiceCounts.set(opt.key, 0);
      }

      const correctByAttempt: boolean[] = [];

      for (const details of attemptDetailsList) {
        total += 1;
        const d = details.find((item) => item.question_id === q.id);
        let isRight = false;
        if (isDetailUnanswered(d)) {
          unanswered += 1;
        } else if (d?.is_correct === true) {
          correct += 1;
          isRight = true;
          if (q.type === "mcq" && typeof d.user_answer === "string" && d.user_answer) {
            allChoiceCounts.set(
              d.user_answer,
              (allChoiceCounts.get(d.user_answer) || 0) + 1
            );
          }
        } else if (d?.is_correct === false) {
          wrong += 1;
          if (q.type === "mcq" && typeof d.user_answer === "string" && d.user_answer) {
            wrongChoiceCounts.set(
              d.user_answer,
              (wrongChoiceCounts.get(d.user_answer) || 0) + 1
            );
            allChoiceCounts.set(
              d.user_answer,
              (allChoiceCounts.get(d.user_answer) || 0) + 1
            );
          }
        }
        correctByAttempt.push(isRight);
      }

      const correctRate = total > 0 ? Math.round((correct / total) * 100) : 0;
      let difficulty: QuestionItemAnalysisRow["difficulty"] = "ungraded";
      if (q.type !== "essay" && total > 0) {
        if (correctRate < 40) difficulty = "hard";
        else if (correctRate < 80) difficulty = "medium";
        else difficulty = "easy";
      }

      let topWrongChoice: string | null = null;
      if (wrongChoiceCounts.size > 0 && wrong > 0) {
        const sorted = Array.from(wrongChoiceCounts.entries()).sort((a, b) => b[1] - a[1]);
        const [optKey, cnt] = sorted[0];
        const pct = Math.round((cnt / wrong) * 100);
        topWrongChoice = `${optKey} (${pct}%)`;
      }

      const choiceDistribution: ChoiceDistributionEntry[] =
        q.type === "mcq"
          ? (q.options || []).map((opt) => {
              const cnt = allChoiceCounts.get(opt.key) || 0;
              return {
                key: opt.key,
                count: cnt,
                pct: total > 0 ? Math.round((cnt / total) * 100) : 0,
                is_correct: Boolean(opt.is_correct),
              };
            })
          : [];

      let discriminationIndex: number | null = null;
      if (q.type !== "essay" && upperIndices.length > 0 && lowerIndices.length > 0) {
        const upperCorrect = upperIndices.reduce((acc, idx) => acc + (correctByAttempt[idx] ? 1 : 0), 0);
        const lowerCorrect = lowerIndices.reduce((acc, idx) => acc + (correctByAttempt[idx] ? 1 : 0), 0);
        discriminationIndex = round2(
          upperCorrect / upperIndices.length - lowerCorrect / lowerIndices.length
        );
      }

      rows.push({
        question_id: q.id,
        display_number: String(q.display_number || q.global_index),
        global_index: q.global_index,
        type: q.type,
        cognitive_level: q.cognitive_level ? String(q.cognitive_level).toUpperCase() : null,
        stem_preview: (q.stem_text || "").replace(/\s+/g, " ").trim().slice(0, 110),
        total_attempts: total,
        answered_count: total - unanswered,
        correct_count: correct,
        wrong_count: wrong,
        unanswered_count: unanswered,
        correct_rate: correctRate,
        difficulty,
        top_wrong_choice: topWrongChoice,
        choice_distribution: choiceDistribution,
        discrimination_index: discriminationIndex,
      });
    }
  }

  return rows;
}

export function computeCognitiveMastery(rows: QuestionItemAnalysisRow[]): CognitiveMasteryRow[] {
  const order = ["NB", "TH", "VD", "VDC"];
  const map = new Map<string, { sum: number; count: number }>();
  for (const r of rows) {
    if (!r.cognitive_level || r.type === "essay") continue;
    const key = r.cognitive_level.toUpperCase();
    const cur = map.get(key) || { sum: 0, count: 0 };
    cur.sum += r.correct_rate;
    cur.count += 1;
    map.set(key, cur);
  }
  const out: CognitiveMasteryRow[] = [];
  for (const lv of order) {
    const entry = map.get(lv);
    if (entry && entry.count > 0) {
      out.push({
        level: lv,
        question_count: entry.count,
        avg_correct_rate: Math.round(entry.sum / entry.count),
      });
    }
  }
  return out;
}
