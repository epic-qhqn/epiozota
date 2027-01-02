import assert from "node:assert/strict";
import test from "node:test";
import { parseDslToGroups, serializeGroupsToDsl, toggleAnswerInDsl } from "../src/lib/exam/dsl.ts";
import type { RichTable } from "../src/lib/types/index.ts";

test("DSL round-trip preserves groups, images, tables, LaTeX, cognitive levels, points, and all 4 question types", () => {
  const mediaManifest: Record<string, string> = {
    img_001: "/api/media/tok/img_001.png",
    img_002: "/api/media/tok/img_002.png",
  };
  const tablesManifest: Record<string, RichTable> = {
    tbl_001: {
      table_id: "tbl_001",
      rows: [
        [{ text: "x" }, { text: "1" }, { text: "2" }],
        [{ text: "y" }, { text: "3" }, { text: "5" }],
      ],
    },
    tbl_002: {
      table_id: "tbl_002",
      rows: [
        [{ text: "Mẫu" }, { text: "Giá trị" }],
        [{ text: "A" }, { text: "10" }],
      ],
    },
  };

  const sampleDsl = `[!b:$PHẦN I. TRẮC NGHIỆM:$]
[!fixed]
[!sub:$Đọc đoạn văn sau$]
Đoạn văn đọc hiểu dài nhiều dòng.
Dòng thứ hai có công thức $E = mc^2$.
[tbl:$tbl_001$]
Câu 1: (0.25đ) [NB] Tính $\\frac{1}{2} + \\frac{1}{2}$ và xem hình [img:$img_001$]
[tbl:$tbl_002$]
  A. 0
  *B. 1
  C. [img:$img_002$]
  D. 2
  Lời giải: Tổng hai phân số bằng 1.

Câu 2 (0.5đ) [VD]: Chọn đáp án đúng với $$x^2 - 4 = 0$$
  A. $x = 2$
  *B. $x = \\pm 2$
  C. $x = -2$
  D. Vô nghiệm

[!b:$PHẦN II. ĐÚNG SAI:$]
Câu 3: (1đ) [TH] Xét 5 mệnh đề sau:
  *a) Mệnh đề a đúng
  !b) Mệnh đề b sai
  *c) Mệnh đề c đúng
  !d) Mệnh đề d sai
  *e) Mệnh đề e đúng

[!b:$PHẦN III. TRẢ LỜI NGẮN:$]
Câu 4: [VDC] (0.5đ) Giá trị gần đúng của $\\pi$?
  Đáp án: 3,14; 3.14

[!b:$PHẦN IV. TỰ LUẬN:$]
Câu 5: (2đ) Trình bày lời giải chi tiết.
  [Tự luận]`;

  const g1 = parseDslToGroups(sampleDsl, mediaManifest, tablesManifest);
  assert.equal(g1.length, 4);
  assert.equal(g1[0].fixed_order, true);
  assert.equal(g1[0].subtitle, "Đọc đoạn văn sau");
  assert.equal(g1[0].passage_tables.length, 1);
  assert.ok(g1[0].passage_text.includes("Dòng thứ hai"));

  const q1 = g1[0].questions[0];
  assert.equal(q1.points, 0.25);
  assert.equal(q1.cognitive_level, "NB");
  assert.equal(q1.stem_tables.length, 1);
  assert.ok(q1.stem_segments.some((s) => s.kind === "image" && s.image_id === "img_001"));
  assert.ok(q1.stem_segments.some((s) => s.kind === "math"));
  assert.equal(q1.options.find((o) => o.is_correct)?.key, "B");
  assert.ok(q1.options[2].segments?.some((s) => s.kind === "image" && s.image_id === "img_002"));

  // Pre-colon tags also parsed identically
  const q2 = g1[0].questions[1];
  assert.equal(q2.points, 0.5);
  assert.equal(q2.cognitive_level, "VD");

  // 5-item True/False question
  const q3 = g1[1].questions[0];
  assert.equal(q3.type, "true_false");
  assert.equal(q3.cognitive_level, "TH");
  assert.equal(q3.sub_items.length, 5);
  assert.deepEqual(
    q3.sub_items.map((s) => [s.key, s.answer]),
    [["a", true], ["b", false], ["c", true], ["d", false], ["e", true]]
  );

  // Post-colon reversed order [VDC] (0.5đ)
  const q4 = g1[2].questions[0];
  assert.equal(q4.type, "short_answer");
  assert.equal(q4.cognitive_level, "VDC");
  assert.equal(q4.points, 0.5);
  assert.deepEqual(q4.accepted_answers, ["3,14", "3.14"]);

  const q5 = g1[3].questions[0];
  assert.equal(q5.type, "essay");
  assert.equal(q5.points, 2);

  // Round-trip: serialize -> parse -> compare
  const ser = serializeGroupsToDsl(g1, tablesManifest);
  const g2 = parseDslToGroups(ser.dsl, mediaManifest, ser.tablesManifest);
  assert.equal(g2.length, g1.length);
  assert.equal(g2[0].fixed_order, true);
  assert.equal(g2[0].passage_tables.length, 1);
  assert.equal(g2[0].questions[0].points, 0.25);
  assert.equal(g2[0].questions[0].cognitive_level, "NB");
  assert.equal(g2[0].questions[0].stem_tables.length, 1);
  assert.equal(g2[0].questions[0].options.find((o) => o.is_correct)?.key, "B");
  assert.equal(g2[0].questions[0].explanation_text, q1.explanation_text);
  assert.equal(g2[1].questions[0].sub_items.length, 5);
  assert.deepEqual(g2[2].questions[0].accepted_answers, ["3,14", "3.14"]);
  assert.equal(g2[3].questions[0].type, "essay");
});

test("toggleAnswerInDsl updates MCQ and TF (a..f) keys cleanly", () => {
  const dsl = `Câu 1: Test MCQ
  *A. 1
  B. 2
  C. 3
  D. 4

Câu 2: Test TF
  a) y a
  *b) y b
  !e) y e`;

  const d1 = toggleAnswerInDsl(dsl, 1, "mcq", "C");
  assert.ok(d1.includes("A. 1") && !d1.includes("*A. 1"));
  assert.ok(d1.includes("*C. 3"));

  const d2 = toggleAnswerInDsl(d1, 2, "true_false", "e", true);
  assert.ok(d2.includes("*e) y e"));
  const d3 = toggleAnswerInDsl(d2, 2, "true_false", "b", false);
  assert.ok(d3.includes("!b) y b"));
});
