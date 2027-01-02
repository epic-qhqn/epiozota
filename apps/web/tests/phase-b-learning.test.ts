import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { computeResultBreakdown } from "../src/lib/exam/resultAnalytics.ts";
import type { GroupDTO } from "../src/lib/types/index.ts";

describe("Phase B: resultAnalytics breakdown & safe retry selection", () => {
  it("computes group/level stats and strictly excludes hidden/essay questions from retry", () => {
    const groups: GroupDTO[] = [
      {
        id: "g1",
        title: "Phan I",
        subtitle: "",
        passage_text: "",
        passage_segments: [],
        passage_tables: [],
        questions: [
          {
            id: "q1",
            global_index: 1,
            display_number: "1",
            cognitive_level: "NB",
            type: "mcq",
            stem_text: "Q1",
            stem_segments: [],
            stem_tables: [],
            options: [],
            sub_items: [],
            accepted_answers: [],
            explanation_text: "",
            confidence: 1,
            warnings: [],
          },
          {
            id: "q2",
            global_index: 2,
            display_number: "2",
            cognitive_level: "TH",
            type: "mcq",
            stem_text: "Q2",
            stem_segments: [],
            stem_tables: [],
            options: [],
            sub_items: [],
            accepted_answers: [],
            explanation_text: "",
            confidence: 1,
            warnings: [],
          },
        ],
      },
      {
        id: "g2",
        title: "Phan II",
        subtitle: "",
        passage_text: "",
        passage_segments: [],
        passage_tables: [],
        questions: [
          {
            id: "q3",
            global_index: 3,
            display_number: "3",
            cognitive_level: "VD",
            type: "short_answer",
            stem_text: "Q3",
            stem_segments: [],
            stem_tables: [],
            options: [],
            sub_items: [],
            accepted_answers: [],
            explanation_text: "",
            confidence: 1,
            warnings: [],
          },
          {
            id: "q4",
            global_index: 4,
            display_number: "4",
            cognitive_level: "VDC",
            type: "essay",
            stem_text: "Q4",
            stem_segments: [],
            stem_tables: [],
            options: [],
            sub_items: [],
            accepted_answers: [],
            explanation_text: "",
            confidence: 1,
            warnings: [],
          },
        ],
      },
    ];

    const details = [
      { question_id: "q1", type: "mcq", is_correct: true, user_answer: "A" },
      { question_id: "q2", type: "mcq", is_correct: false, user_answer: "B" },
      { question_id: "q3", type: "short_answer", is_correct: false, user_answer: "1", answer_hidden_for_retry: true },
      { question_id: "q4", type: "essay", is_correct: null, user_answer: "" },
    ];

    const res = computeResultBreakdown(groups, details);
    assert.equal(res.byGroup.length, 2);
    assert.equal(res.byGroup[0].correct, 1);
    assert.equal(res.byGroup[0].wrong, 1);
    assert.equal(res.byGroup[0].pct, 50);
    assert.equal(res.byGroup[1].unanswered, 1);
    assert.equal(res.byLevel.length, 4);
    assert.deepEqual(res.practiceQuestionIds, ["q2"]);
  });
});
