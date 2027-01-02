import assert from "node:assert/strict";
import test from "node:test";
import { gradeAttempt } from "../src/lib/exam/grading.ts";
import { buildShuffledExamGroups } from "../src/lib/exam/shuffle.ts";
import { DEFAULT_GRADING_CONFIG, type AttemptAnswerMap, type GroupDTO, type QuestionDTO } from "../src/lib/types/index.ts";

function makeMcq(id: string, num: number, correctKey: string): QuestionDTO {
  return {
    id,
    global_index: num,
    display_number: String(num),
    points: 1,
    type: "mcq",
    stem_text: `Q${num}`,
    stem_segments: [],
    stem_tables: [],
    options: ["A", "B", "C", "D"].map((k) => ({
      key: k,
      text: `Opt ${num}-${k}`,
      is_correct: k === correctKey,
    })),
    sub_items: [],
    accepted_answers: [],
    explanation_text: "",
    confidence: 1,
    warnings: [],
  };
}

test("buildShuffledExamGroups is deterministic for same seed and respects fixed_order", () => {
  const groups: GroupDTO[] = [
    {
      id: "g1",
      title: "Group 1",
      subtitle: "",
      passage_text: "",
      passage_segments: [],
      passage_tables: [],
      fixed_order: false,
      questions: [makeMcq("q1", 1, "B"), makeMcq("q2", 2, "C"), makeMcq("q3", 3, "D"), makeMcq("q4", 4, "A")],
    },
    {
      id: "g2",
      title: "Group 2 (Fixed)",
      subtitle: "",
      passage_text: "",
      passage_segments: [],
      passage_tables: [],
      fixed_order: true,
      questions: [makeMcq("q5", 5, "A"), makeMcq("q6", 6, "B"), makeMcq("q7", 7, "C"), makeMcq("q8", 8, "D")],
    },
    {
      id: "g3",
      title: "Group 3",
      subtitle: "",
      passage_text: "",
      passage_segments: [],
      passage_tables: [],
      fixed_order: false,
      questions: [makeMcq("q9", 9, "D"), makeMcq("q10", 10, "A")],
    },
  ];

  const cfg = {
    shuffle_groups_mode: "all" as const,
    shuffle_questions: true,
    shuffle_options: true,
  };

  // Same seed produces exact same order (simulated F5 reload)
  const run1 = buildShuffledExamGroups(groups, cfg, 123456);
  const run2 = buildShuffledExamGroups(groups, cfg, 123456);
  assert.deepEqual(run1, run2);

  // Fixed group keeps question order unchanged
  const fixedRun = run1.find((g) => g.id === "g2")!;
  assert.deepEqual(
    fixedRun.questions.map((q) => q.id),
    ["q5", "q6", "q7", "q8"]
  );

  // Different seed changes shuffled order
  const run3 = buildShuffledExamGroups(groups, cfg, 987654);
  assert.notDeepEqual(
    run1.flatMap((g) => g.questions.map((q) => q.id)),
    run3.flatMap((g) => g.questions.map((q) => q.id))
  );

  // Answering from shuffled view using original opt.key grades 100% accurately against original questions
  const answers: AttemptAnswerMap = {};
  for (const g of run1) {
    for (const q of g.questions) {
      const rightOpt = q.options.find((o) => o.is_correct)!;
      answers[q.id] = { type: "mcq", choice: rightOpt.key };
    }
  }
  const originalQuestions = groups.flatMap((g) => g.questions);
  const graded = gradeAttempt(originalQuestions, answers, DEFAULT_GRADING_CONFIG);
  assert.equal(graded.score, 10);
  assert.equal(graded.maxScore, 10);
  assert.ok(graded.details.every((d) => d.is_correct === true));
});
