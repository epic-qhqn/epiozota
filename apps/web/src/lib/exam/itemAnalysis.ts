import type { GroupDTO } from "../types";

export interface AttemptDetailEntry {
  question_id: string;
  type: string;
  is_correct: boolean | null;
  user_answer?: unknown;
}

export interface QuestionItemAnalysisRow {
  question_id: string;
  display_number: string;
  global_index: number;
  type: string;
  stem_preview: string;
  total_attempts: number;
  correct_count: number;
  wrong_count: number;
  unanswered_count: number;
  correct_rate: number;
  difficulty: "hard" | "medium" | "easy" | "ungraded";
  top_wrong_choice: string | null;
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

export function computeQuestionItemAnalysis(
  groups: GroupDTO[],
  attemptDetailsList: AttemptDetailEntry[][]
): QuestionItemAnalysisRow[] {
  const rows: QuestionItemAnalysisRow[] = [];

  for (const g of groups || []) {
    for (const q of g.questions || []) {
      let total = 0;
      let correct = 0;
      let wrong = 0;
      let unanswered = 0;
      const wrongChoiceCounts = new Map<string, number>();

      for (const details of attemptDetailsList) {
        total += 1;
        const d = details.find((item) => item.question_id === q.id);
        if (isDetailUnanswered(d)) {
          unanswered += 1;
        } else if (d?.is_correct === true) {
          correct += 1;
        } else if (d?.is_correct === false) {
          wrong += 1;
          if (q.type === "mcq" && typeof d.user_answer === "string" && d.user_answer) {
            wrongChoiceCounts.set(
              d.user_answer,
              (wrongChoiceCounts.get(d.user_answer) || 0) + 1
            );
          }
        }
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

      rows.push({
        question_id: q.id,
        display_number: String(q.display_number || q.global_index),
        global_index: q.global_index,
        type: q.type,
        stem_preview: (q.stem_text || "").replace(/\s+/g, " ").trim().slice(0, 110),
        total_attempts: total,
        correct_count: correct,
        wrong_count: wrong,
        unanswered_count: unanswered,
        correct_rate: correctRate,
        difficulty,
        top_wrong_choice: topWrongChoice,
      });
    }
  }

  return rows;
}
