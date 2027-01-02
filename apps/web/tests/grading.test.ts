import assert from "node:assert/strict";
import test from "node:test";
import { gradeAttempt, isShortAnswerMatch, normalizeShortAnswer } from "../src/lib/exam/grading.ts";
import { DEFAULT_GRADING_CONFIG, type QuestionDTO } from "../src/lib/types/index.ts";

function makeTfQuestion(id: string, answers: Array<boolean | null>, points = 1): QuestionDTO {
  return {
    id,
    global_index: 1,
    display_number: "1",
    points,
    type: "true_false",
    stem_text: "TF stem",
    stem_segments: [],
    stem_tables: [],
    options: [],
    sub_items: answers.map((ans, i) => ({
      key: String.fromCharCode(97 + i),
      text: `Item ${i + 1}`,
      answer: ans,
    })),
    accepted_answers: [],
    explanation_text: "",
    confidence: 1,
    warnings: [],
  };
}

function makeShortQuestion(id: string, accepted: string[], points = 0.5): QuestionDTO {
  return {
    id,
    global_index: 1,
    display_number: "1",
    points,
    type: "short_answer",
    stem_text: "Short stem",
    stem_segments: [],
    stem_tables: [],
    options: [],
    sub_items: [],
    accepted_answers: accepted,
    explanation_text: "",
    confidence: 1,
    warnings: [],
  };
}

test("True/False grading supports VN 2025 scale, custom % scale, and proportional", () => {
  const q4 = makeTfQuestion("tf4", [true, false, true, false], 2.0);

  const cases: Array<[number, number]> = [
    [0, 0],
    [1, 0.2],
    [2, 0.5],
    [3, 1.0],
    [4, 2.0],
  ];
  for (const [correctCount, expectedScore] of cases) {
    const choices: Record<string, boolean> = {
      a: correctCount >= 1 ? true : false,
      b: correctCount >= 2 ? false : true,
      c: correctCount >= 3 ? true : false,
      d: correctCount >= 4 ? false : true,
    };
    const res = gradeAttempt([q4], { tf4: { type: "true_false", choices } }, DEFAULT_GRADING_CONFIG);
    assert.equal(res.score, expectedScore);
    assert.equal(res.maxScore, 2.0);
  }

  // Custom % scale (15%, 35%, 65%, 100%)
  const resCustom = gradeAttempt(
    [q4],
    { tf4: { type: "true_false", choices: { a: true, b: false, c: false, d: true } } },
    DEFAULT_GRADING_CONFIG,
    { tf_scale_percent: { 1: 15, 2: 35, 3: 65, 4: 100 } }
  );
  assert.equal(resCustom.score, 0.7);
});

test("True/False grading with != 4 sub-items uses proportional scoring", () => {
  const q2 = makeTfQuestion("tf2", [true, false], 1.0);
  const r2 = gradeAttempt([q2], { tf2: { type: "true_false", choices: { a: true, b: true } } }, DEFAULT_GRADING_CONFIG);
  assert.equal(r2.score, 0.5);

  const q3 = makeTfQuestion("tf3", [true, false, true], 3.0);
  const r3 = gradeAttempt([q3], { tf3: { type: "true_false", choices: { a: true, b: false, c: false } } }, DEFAULT_GRADING_CONFIG);
  assert.equal(r3.score, 2.0);

  const q5 = makeTfQuestion("tf5", [true, true, false, false, true], 5.0);
  const r5 = gradeAttempt(
    [q5],
    { tf5: { type: "true_false", choices: { a: true, b: true, c: false, d: true, e: true } } },
    DEFAULT_GRADING_CONFIG
  );
  assert.equal(r5.score, 4.0);

  const q6 = makeTfQuestion("tf6", [true, false, true, false, true, false], 6.0);
  const r6 = gradeAttempt(
    [q6],
    { tf6: { type: "true_false", choices: { a: true, b: false, c: true, d: true, e: false, f: true } } },
    DEFAULT_GRADING_CONFIG
  );
  assert.equal(r6.score, 3.0);

  // Partial key (only 2 of 4 keyed)
  const qPartial = makeTfQuestion("tfp", [true, false, null, null], 1.0);
  const rp = gradeAttempt(
    [qPartial],
    { tfp: { type: "true_false", choices: { a: true, b: false } } },
    DEFAULT_GRADING_CONFIG
  );
  assert.equal(rp.score, 1.0);
  assert.equal(rp.details[0].is_correct, true);
});

test("Short answer handles decimal comma/dot, negative numbers, whitespace, NFC/NFD, and multiple keys", () => {
  assert.equal(isShortAnswerMatch("3,14", "3.14"), true);
  assert.equal(isShortAnswerMatch("  -3,50  ", "-3.5"), true);
  assert.equal(isShortAnswerMatch("- 3,5", "-3.5"), true);
  assert.equal(isShortAnswerMatch("\u22123,5", "-3.5"), true);
  assert.equal(isShortAnswerMatch("+2,5", "2.5"), true);
  assert.equal(isShortAnswerMatch("-0", "0"), true);
  assert.equal(isShortAnswerMatch(".5", "0,5"), true);
  assert.equal(isShortAnswerMatch("  Ha\u0300   No\u0323\u0302i ", "Hà Nội"), true);

  assert.equal(isShortAnswerMatch("-3,5", "3.5"), false);
  assert.equal(isShortAnswerMatch("3,15", "3.14"), false);
  assert.equal(isShortAnswerMatch("", "0"), false);
  assert.equal(normalizeShortAnswer("  \u221212,5  "), "-12.5");

  const qShort = makeShortQuestion("s1", ["3,14", "pi"], 0.5);
  assert.equal(
    gradeAttempt([qShort], { s1: { type: "short_answer", value: "3.140" } }, DEFAULT_GRADING_CONFIG).score,
    0.5
  );
  assert.equal(
    gradeAttempt([qShort], { s1: { type: "short_answer", value: "  PI " } }, DEFAULT_GRADING_CONFIG).score,
    0.5
  );
  assert.equal(
    gradeAttempt([qShort], { s1: { type: "short_answer", value: "3.1" } }, DEFAULT_GRADING_CONFIG).score,
    0
  );
});
