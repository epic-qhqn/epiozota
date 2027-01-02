import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { computeQuestionItemAnalysis } from "../src/lib/exam/itemAnalysis.ts";
import type { GroupDTO } from "../src/lib/types/index.ts";

describe("Phase C: question item analysis", () => {
  it("computes difficulty, rates, unanswered counts, and top wrong distractor", () => {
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
            type: "mcq",
            stem_text: "Hard MCQ",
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
            type: "mcq",
            stem_text: "Easy MCQ",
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
            id: "q3",
            global_index: 3,
            display_number: "3",
            type: "essay",
            stem_text: "Essay Q",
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

    const attempts = [
      [
        { question_id: "q1", type: "mcq", is_correct: false, user_answer: "C" },
        { question_id: "q2", type: "mcq", is_correct: true, user_answer: "A" },
        { question_id: "q3", type: "essay", is_correct: null, user_answer: "text" },
      ],
      [
        { question_id: "q1", type: "mcq", is_correct: false, user_answer: "C" },
        { question_id: "q2", type: "mcq", is_correct: true, user_answer: "A" },
        { question_id: "q3", type: "essay", is_correct: null, user_answer: "" },
      ],
      [
        { question_id: "q1", type: "mcq", is_correct: true, user_answer: "B" },
        { question_id: "q2", type: "mcq", is_correct: true, user_answer: "A" },
      ],
      [
        { question_id: "q1", type: "mcq", is_correct: false, user_answer: "D" },
        { question_id: "q2", type: "mcq", is_correct: true, user_answer: "A" },
      ],
    ];

    const rows = computeQuestionItemAnalysis(groups, attempts);
    assert.equal(rows.length, 3);
    assert.equal(rows[0].difficulty, "hard");
    assert.equal(rows[0].correct_rate, 25);
    assert.equal(rows[0].wrong_count, 3);
    assert.equal(rows[0].top_wrong_choice, "C (67%)");
    assert.equal(rows[1].difficulty, "easy");
    assert.equal(rows[1].correct_rate, 100);
    assert.equal(rows[2].difficulty, "ungraded");
  });
});
