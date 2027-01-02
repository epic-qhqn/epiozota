import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { AiServiceError, callUserGeminiJson } from "../src/lib/ai/geminiClient";
import {
  deleteRubric,
  getGradingDraft,
  getRubric,
  updateGradingDraftStatus,
  upsertGradingDraft,
  upsertRubric,
} from "../src/lib/ai/rubricService";
import {
  computeRubricScoreFromItems,
  normalizeCriteria,
  parseJsonFromAiText,
  reconcileAiItemsWithRubric,
  selectVisionCapableModel,
} from "../src/lib/ai/rubricTypes";
import { encryptApiKey } from "../src/lib/ai/userGeminiKey";
import { getDb, resetDbForTesting } from "../src/lib/db/sqlite";
import { checkRateLimit, resetRateLimiterForTesting } from "../src/lib/security/rateLimit";

test("normalizeCriteria, reconcileAiItemsWithRubric, computeRubricScoreFromItems, and parseJsonFromAiText", () => {
  const criteria = normalizeCriteria(
    [
      { label: "Mở bài", points: 1, keywords: "mở bài, vấn đề" },
      { label: "Thân bài", points: 2, keywords: ["phân tích"] },
      { label: "  ", points: 5 },
    ],
    3
  );
  assert.equal(criteria.length, 2);
  assert.deepEqual(criteria[0].keywords, ["mở bài", "vấn đề"]);

  const rec = reconcileAiItemsWithRubric(
    [
      { criterion_id: criteria[0].id, status: "met", earned: 99, reason: "Đủ ý" },
      { criterion_id: criteria[1].id, status: "partial", earned: 0.75, reason: "Thiếu dẫn chứng" },
    ],
    criteria,
    3
  );
  assert.equal(rec.items[0].earned, 1);
  assert.equal(rec.items[1].earned, 0.75);
  assert.equal(rec.suggested_score, 1.75);
  assert.equal(computeRubricScoreFromItems(rec.items, 1), 1);

  assert.deepEqual(parseJsonFromAiText('```json\n{"ok":true}\n```'), { ok: true });
  assert.deepEqual(parseJsonFromAiText('Here: {"score":2.5} done'), { score: 2.5 });
});

test("selectVisionCapableModel keeps, switches, or reports unsupported", () => {
  assert.deepEqual(
    selectVisionCapableModel({
      selectedModel: "gemini-2.5-flash-lite",
      availableModels: [{ id: "gemini-2.5-flash-lite", supports_vision: true }],
    }),
    { ok: true, model: "gemini-2.5-flash-lite", switched: false }
  );
  assert.deepEqual(
    selectVisionCapableModel({
      selectedModel: "text-only",
      availableModels: [
        { id: "text-only", supports_vision: false },
        { id: "gemini-2.5-flash", supports_vision: true },
      ],
    }),
    { ok: true, model: "gemini-2.5-flash", switched: true }
  );
  const bad = selectVisionCapableModel({
    selectedModel: "text-only",
    availableModels: [{ id: "text-only", supports_vision: false }],
  });
  assert.equal(bad.ok, false);
});

test("checkRateLimit enforces sliding window cap", () => {
  resetRateLimiterForTesting();
  assert.equal(checkRateLimit("u1", 2, 10_000).allowed, true);
  assert.equal(checkRateLimit("u1", 2, 10_000).allowed, true);
  const blocked = checkRateLimit("u1", 2, 10_000);
  assert.equal(blocked.allowed, false);
  assert.ok(blocked.retryAfterSec >= 1);
  assert.equal(checkRateLimit("u2", 2, 10_000).allowed, true);
});

test("rubricService CRUD, ai_grading_drafts, strict BYOK, and SQLite SHA-256 cache", async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "epio-ai-"));
  const prevDb = process.env.DATABASE_PATH;
  const prevData = process.env.EPIOZOTA_DATA_DIR;
  const prevEnvKey = process.env.GEMINI_API_KEY;
  try {
    process.env.EPIOZOTA_DATA_DIR = tmpDir;
    process.env.DATABASE_PATH = path.join(tmpDir, "test.db");
    process.env.GEMINI_API_KEY = "env-must-never-be-used";
    resetDbForTesting();
    const db = getDb();

    const admin = db.prepare("SELECT id FROM users LIMIT 1").get() as { id: string };

    // Rubric CRUD
    const saved = upsertRubric({
      ownerId: admin.id,
      targetType: "exam_question",
      targetId: "q_essay_1",
      maxPoints: 2,
      criteria: [
        { id: "c_1", label: "Ý 1", description: "", points: 1, keywords: [] },
        { id: "c_2", label: "Ý 2", description: "", points: 1, keywords: [] },
      ],
      notes: "Chấm thoáng",
    });
    assert.equal(saved.criteria.length, 2);
    assert.equal(getRubric(admin.id, "exam_question", "q_essay_1")?.notes, "Chấm thoáng");

    // Draft upsert + status update
    const draft = upsertGradingDraft({
      ownerId: admin.id,
      targetType: "exam_attempt_question",
      targetId: "att1:q_essay_1",
      rubricId: saved.id,
      model: "gemini-2.5-flash-lite",
      suggestedScore: 1.5,
      maxPoints: 2,
      items: [
        { criterion_id: "c_1", label: "Ý 1", status: "met", max_points: 1, earned: 1, reason: "OK" },
        { criterion_id: "c_2", label: "Ý 2", status: "partial", max_points: 1, earned: 0.5, reason: "Thiếu" },
      ],
      overallComment: "Tốt",
    });
    assert.equal(draft.status, "pending");
    assert.equal(
      updateGradingDraftStatus(admin.id, "exam_attempt_question", "att1:q_essay_1", "accepted")?.status,
      "accepted"
    );
    assert.equal(getGradingDraft(admin.id, "exam_attempt_question", "att1:q_essay_1")?.suggested_score, 1.5);

    // Strict BYOK: even though process.env.GEMINI_API_KEY is set, missing user key MUST reject
    await assert.rejects(
      () =>
        callUserGeminiJson({
          userId: admin.id,
          kind: "rubric_extract",
          systemPrompt: "sys",
          userPrompt: "usr",
        }),
      (err: unknown) => err instanceof AiServiceError && err.code === "AI_KEY_REQUIRED"
    );

    // Seed encrypted BYOK key and verify SQLite SHA-256 cache hits on 2nd call
    const now = new Date().toISOString();
    db.prepare(
      `INSERT INTO user_ai_settings
        (user_id, encrypted_api_key, key_hint, selected_model, default_lowest_model, available_models_json, is_valid, last_scanned_at, updated_at)
       VALUES (?, ?, 'AIza...test', 'gemini-2.5-flash-lite', 'gemini-2.5-flash-lite', ?, 1, ?, ?)`
    ).run(
      admin.id,
      encryptApiKey("AIzaSyFakeUserByokKey12345"),
      JSON.stringify([{ id: "gemini-2.5-flash-lite", supports_vision: true }]),
      now,
      now
    );

    let fetchCount = 0;
    const mockFetch = (async () => {
      fetchCount += 1;
      return new Response(
        JSON.stringify({
          candidates: [
            {
              content: {
                parts: [{ text: JSON.stringify({ criteria: [{ id: "c_1", label: "A", points: 2 }] }) }],
              },
            },
          ],
          usageMetadata: { promptTokenCount: 10, candidatesTokenCount: 20, totalTokenCount: 30 },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }) as typeof fetch;

    const r1 = await callUserGeminiJson<{ criteria: unknown[] }>({
      userId: admin.id,
      kind: "rubric_extract",
      systemPrompt: "sys",
      userPrompt: "hello rubric",
      fetchImpl: mockFetch,
    });
    assert.equal(r1.cached, false);
    assert.equal(r1.total_tokens, 30);
    assert.equal(fetchCount, 1);

    const r2 = await callUserGeminiJson<{ criteria: unknown[] }>({
      userId: admin.id,
      kind: "rubric_extract",
      systemPrompt: "sys",
      userPrompt: "hello rubric",
      fetchImpl: mockFetch,
    });
    assert.equal(r2.cached, true);
    assert.equal(r2.total_tokens, 0);
    assert.equal(fetchCount, 1);

    assert.equal(deleteRubric(admin.id, "exam_question", "q_essay_1"), true);
    assert.equal(getRubric(admin.id, "exam_question", "q_essay_1"), null);
  } finally {
    resetDbForTesting();
    if (prevDb === undefined) delete process.env.DATABASE_PATH;
    else process.env.DATABASE_PATH = prevDb;
    if (prevData === undefined) delete process.env.EPIOZOTA_DATA_DIR;
    else process.env.EPIOZOTA_DATA_DIR = prevData;
    if (prevEnvKey === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = prevEnvKey;
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
