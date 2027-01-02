import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { getDb, resetDbForTesting } from "../src/lib/db/sqlite";
import {
  addHighlight,
  clearScopeHighlights,
  normalizeRange,
  removeHighlight,
  sanitizeHighlights,
  sliceTextWithHighlights,
  updateHighlightColor,
  updateHighlightNote,
  type TextHighlight,
} from "../src/lib/exam/highlightStore";
import { DEFAULT_EXAM_CONFIG } from "../src/lib/types";

function makeHl(overrides: Partial<TextHighlight> = {}): TextHighlight {
  return {
    id: overrides.id ?? "h1",
    scopeId: overrides.scopeId ?? "q-stem-1",
    start: overrides.start ?? 0,
    end: overrides.end ?? 5,
    color: overrides.color ?? "yellow",
    note: overrides.note,
    quote: overrides.quote ?? "Hello",
    createdAt: overrides.createdAt ?? 1000,
  };
}

test("normalizeRange clamps bounds and rejects empty/reversed-zero ranges", () => {
  assert.deepEqual(normalizeRange(-5, 10, 8), { start: 0, end: 8 });
  assert.deepEqual(normalizeRange(7, 2, 10), { start: 2, end: 7 });
  assert.equal(normalizeRange(4, 4, 10), null);
  assert.equal(normalizeRange(0, 5, 0), null);
  assert.equal(normalizeRange(NaN, 5, 10), null);
});

test("addHighlight splits overlapping highlights in same scope and keeps other scopes untouched", () => {
  const initial: TextHighlight[] = [
    makeHl({ id: "a", scopeId: "s1", start: 0, end: 10, color: "yellow", quote: "0123456789" }),
    makeHl({ id: "b", scopeId: "s2", start: 2, end: 6, color: "blue", quote: "2345" }),
  ];

  const next = addHighlight(
    initial,
    makeHl({ id: "c", scopeId: "s1", start: 3, end: 7, color: "pink", quote: "3456" })
  );

  const s1 = next.filter((h) => h.scopeId === "s1");
  const s2 = next.filter((h) => h.scopeId === "s2");
  assert.equal(s1.length, 3);
  assert.equal(s1[0].start, 0);
  assert.equal(s1[0].end, 3);
  assert.equal(s1[0].quote, "012");
  assert.equal(s1[1].id, "c");
  assert.equal(s1[1].start, 3);
  assert.equal(s1[1].end, 7);
  assert.equal(s1[1].color, "pink");
  assert.equal(s1[2].start, 7);
  assert.equal(s1[2].end, 10);
  assert.equal(s1[2].quote, "789");

  assert.equal(s2.length, 1);
  assert.equal(s2[0].id, "b");
});

test("sliceTextWithHighlights slices text with baseOffset shifts accurately", () => {
  const hls = [
    makeHl({ id: "h1", scopeId: "s1", start: 12, end: 16, color: "green", quote: "abcd" }),
  ];
  const parts = sliceTextWithHighlights("0123456789", 10, hls);
  assert.equal(parts.length, 3);
  assert.equal(parts[0].text, "01");
  assert.equal(parts[0].highlight, undefined);
  assert.equal(parts[1].text, "2345");
  assert.equal(parts[1].highlight?.id, "h1");
  assert.equal(parts[2].text, "6789");
  assert.equal(parts[2].highlight, undefined);
});

test("note/color update, remove, clearScope, and sanitizeHighlights", () => {
  let list = [
    makeHl({ id: "h1", scopeId: "s1", start: 0, end: 4, color: "yellow" }),
    makeHl({ id: "h2", scopeId: "s2", start: 1, end: 5, color: "blue" }),
  ];
  list = updateHighlightNote(list, "h1", "  Tu khoa chinh  ");
  assert.equal(list[0].note, "Tu khoa chinh");
  list = updateHighlightNote(list, "h1", "   ");
  assert.equal(list[0].note, undefined);

  list = updateHighlightColor(list, "h1", "green");
  assert.equal(list[0].color, "green");

  assert.equal(removeHighlight(list, "h1").length, 1);
  assert.equal(clearScopeHighlights(list, "s1").length, 1);

  const sanitized = sanitizeHighlights([
    null,
    { id: "bad", scopeId: "s1", start: 5, end: 5, color: "yellow" },
    { id: "bad2", scopeId: "s1", start: 0, end: 3, color: "neon" },
    { id: "ok", scopeId: "s1", start: 1.9, end: 6.2, color: "pink", note: "  ghi chu  ", quote: "hello" },
  ]);
  assert.equal(sanitized.length, 1);
  assert.equal(sanitized[0].id, "ok");
  assert.equal(sanitized[0].start, 1);
  assert.equal(sanitized[0].end, 6);
  assert.equal(sanitized[0].note, "ghi chu");
});

test("DEFAULT_EXAM_CONFIG includes Phase 3 layout and tool flags", () => {
  assert.equal(DEFAULT_EXAM_CONFIG.default_exam_layout, "classic");
  assert.equal(DEFAULT_EXAM_CONFIG.allow_student_layout_switch, true);
  assert.equal(DEFAULT_EXAM_CONFIG.enable_highlighter, true);
  assert.equal(DEFAULT_EXAM_CONFIG.enable_strikethrough, true);
});

test("SQLite getDb applies concurrency pragmas and creates composite indexes", () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "epio-p3-"));
  const prevDb = process.env.DATABASE_PATH;
  const prevData = process.env.EPIOZOTA_DATA_DIR;
  try {
    process.env.EPIOZOTA_DATA_DIR = tmpDir;
    process.env.DATABASE_PATH = path.join(tmpDir, "test.db");
    resetDbForTesting();
    const db = getDb();

    const busyTimeout = db.prepare("PRAGMA busy_timeout;").get() as Record<string, unknown>;
    assert.ok(Number(busyTimeout.timeout ?? Object.values(busyTimeout)[0]) >= 5000);

    const tempStore = db.prepare("PRAGMA temp_store;").get() as Record<string, unknown>;
    assert.equal(Number(tempStore.temp_store ?? Object.values(tempStore)[0]), 2);

    const indexes = db
      .prepare("SELECT name FROM sqlite_master WHERE type = 'index'")
      .all() as { name: string }[];
    const names = new Set(indexes.map((i) => i.name));
    for (const expected of [
      "idx_attempts_exam_status_sub",
      "idx_attempts_user_status",
      "idx_exams_owner_updated",
      "idx_questions_exam_order",
      "idx_groups_exam_order",
      "idx_sub_assign_status",
      "idx_notif_user_read",
      "idx_class_students_cid",
    ]) {
      assert.ok(names.has(expected), `Missing index: ${expected}`);
    }
  } finally {
    resetDbForTesting();
    if (prevDb === undefined) delete process.env.DATABASE_PATH;
    else process.env.DATABASE_PATH = prevDb;
    if (prevData === undefined) delete process.env.EPIOZOTA_DATA_DIR;
    else process.env.EPIOZOTA_DATA_DIR = prevData;
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
