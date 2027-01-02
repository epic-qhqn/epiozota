import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/session";
import { getDb } from "@/lib/db/sqlite";
import { parseDslToGroups, parseInlineTokens } from "@/lib/exam/dsl";
import { loadExamByIdOrCode } from "@/lib/exam/exams";
import type { CognitiveLevel, QuestionType } from "@/lib/types";

function normalizeLevel(raw: unknown, fallback: CognitiveLevel = "NB"): CognitiveLevel {
  const up = String(raw || "").trim().toUpperCase();
  if (up === "NB" || up === "TH" || up === "VD" || up === "VDC") return up;
  return fallback;
}

function normalizeType(raw: unknown): QuestionType {
  const t = String(raw || "mcq");
  if (t === "mcq" || t === "true_false" || t === "short_answer" || t === "essay") return t;
  return "mcq";
}

function safeParse<T>(raw: unknown, fallback: T): T {
  try {
    return JSON.parse(String(raw || "")) as T;
  } catch {
    return fallback;
  }
}

function verifyBankOwner(bankId: string, userId: string) {
  return getDb()
    .prepare("SELECT id, name FROM question_banks WHERE id = ? AND owner_id = ?")
    .get(bankId, userId) as { id: string; name: string } | undefined;
}

export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Vui lòng đăng nhập." }, { status: 401 });
  if (!verifyBankOwner(id, user.id)) {
    return NextResponse.json({ error: "Không tìm thấy ngân hàng." }, { status: 404 });
  }

  const url = new URL(req.url);
  const topic = (url.searchParams.get("topic") || "").trim();
  const level = (url.searchParams.get("level") || "").trim().toUpperCase();
  const type = (url.searchParams.get("type") || "").trim();
  const q = (url.searchParams.get("q") || "").trim().toLowerCase();

  const db = getDb();
  const clauses = ["bank_id = ?"];
  const args: (string | number)[] = [id];
  if (topic && topic !== "all") {
    clauses.push("topic = ?");
    args.push(topic);
  }
  if (level && level !== "ALL") {
    clauses.push("UPPER(cognitive_level) = ?");
    args.push(level);
  }
  if (type && type !== "all") {
    clauses.push("type = ?");
    args.push(type);
  }

  const rawRows = db
    .prepare(
      `SELECT * FROM bank_questions
       WHERE ${clauses.join(" AND ")}
       ORDER BY created_at DESC`
    )
    .all(...args) as Record<string, unknown>[];

  const questions = rawRows
    .map((r) => ({
      id: String(r.id),
      bank_id: String(r.bank_id),
      owner_id: String(r.owner_id),
      topic: String(r.topic || "Chung"),
      cognitive_level: normalizeLevel(r.cognitive_level),
      type: normalizeType(r.type),
      points: r.points === null || r.points === undefined ? null : Number(r.points),
      stem_text: String(r.stem_text || ""),
      stem_segments: safeParse(r.stem_segments_json, []),
      stem_tables: safeParse(r.stem_tables_json, []),
      options: safeParse(r.options_json, []),
      sub_items: safeParse(r.sub_items_json, []),
      accepted_answers: safeParse(r.accepted_answers_json, []),
      explanation_text: String(r.explanation_text || ""),
      media_manifest: safeParse(r.media_manifest_json, {}),
      created_at: String(r.created_at),
      updated_at: String(r.updated_at),
    }))
    .filter((item) => {
      if (!q) return true;
      return `${item.stem_text} ${item.topic} ${item.explanation_text}`
        .toLowerCase()
        .includes(q);
    });

  const topicRows = db
    .prepare("SELECT DISTINCT topic FROM bank_questions WHERE bank_id = ? ORDER BY topic ASC")
    .all(id) as { topic: string }[];

  return NextResponse.json({
    questions,
    topics: topicRows.map((t) => t.topic).filter(Boolean),
  });
}

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Vui lòng đăng nhập." }, { status: 401 });
  if (user.role === "student") {
    return NextResponse.json({ error: "Không có quyền thêm câu hỏi." }, { status: 403 });
  }
  if (!verifyBankOwner(id, user.id)) {
    return NextResponse.json({ error: "Không tìm thấy ngân hàng." }, { status: 404 });
  }

  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const mode = String(body.mode || "single");
  const defaultTopic = String(body.default_topic || body.topic || "").trim();
  const defaultLevel = normalizeLevel(body.default_level || body.cognitive_level, "NB");
  const db = getDb();
  const now = new Date().toISOString();

  const ins = db.prepare(
    `INSERT INTO bank_questions (
      id, bank_id, owner_id, topic, cognitive_level, type, points,
      stem_text, stem_segments_json, stem_tables_json, options_json,
      sub_items_json, accepted_answers_json, explanation_text, media_manifest_json,
      created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );

  let added = 0;

  if (mode === "dsl") {
    const dslText = String(body.dsl_text || "").trim();
    if (!dslText) {
      return NextResponse.json({ error: "Vui lòng nhập nội dung DSL." }, { status: 400 });
    }
    const groups = parseDslToGroups(dslText);
    db.prepare("BEGIN").run();
    try {
      for (const g of groups) {
        const gTopic = defaultTopic || g.title || "Chung";
        for (const q of g.questions || []) {
          ins.run(
            crypto.randomUUID(),
            id,
            user.id,
            gTopic.slice(0, 120),
            normalizeLevel(q.cognitive_level, defaultLevel),
            normalizeType(q.type),
            q.points ?? null,
            q.stem_text || "",
            JSON.stringify(q.stem_segments || parseInlineTokens(q.stem_text || "")),
            JSON.stringify(q.stem_tables || []),
            JSON.stringify(q.options || []),
            JSON.stringify(q.sub_items || []),
            JSON.stringify(q.accepted_answers || []),
            q.explanation_text || "",
            "{}",
            now,
            now
          );
          added += 1;
        }
      }
      db.prepare("UPDATE question_banks SET updated_at = ? WHERE id = ?").run(now, id);
      db.prepare("COMMIT").run();
    } catch (err) {
      db.prepare("ROLLBACK").run();
      console.error("bank dsl import error:", err);
      return NextResponse.json({ error: "Không thể nhập câu hỏi từ DSL." }, { status: 500 });
    }
    return NextResponse.json({ ok: true, added }, { status: 201 });
  }

  if (mode === "from_exam") {
    const examId = String(body.exam_id || "").trim();
    if (!examId) {
      return NextResponse.json({ error: "Thiếu exam_id." }, { status: 400 });
    }
    const exam = loadExamByIdOrCode(examId, true);
    if (!exam || exam.owner_id !== user.id) {
      return NextResponse.json({ error: "Không tìm thấy đề thi." }, { status: 404 });
    }
    const mediaManifest = JSON.stringify(exam.media_manifest || {});
    db.prepare("BEGIN").run();
    try {
      for (const g of exam.groups || []) {
        const gTopic = defaultTopic || g.title || "Chung";
        for (const q of g.questions || []) {
          ins.run(
            crypto.randomUUID(),
            id,
            user.id,
            gTopic.slice(0, 120),
            normalizeLevel(q.cognitive_level, defaultLevel),
            normalizeType(q.type),
            q.points ?? null,
            q.stem_text || "",
            JSON.stringify(q.stem_segments || []),
            JSON.stringify(q.stem_tables || []),
            JSON.stringify(q.options || []),
            JSON.stringify(q.sub_items || []),
            JSON.stringify(q.accepted_answers || []),
            q.explanation_text || "",
            mediaManifest,
            now,
            now
          );
          added += 1;
        }
      }
      db.prepare("UPDATE question_banks SET updated_at = ? WHERE id = ?").run(now, id);
      db.prepare("COMMIT").run();
    } catch (err) {
      db.prepare("ROLLBACK").run();
      console.error("bank exam import error:", err);
      return NextResponse.json({ error: "Không thể nhập từ đề thi." }, { status: 500 });
    }
    return NextResponse.json({ ok: true, added }, { status: 201 });
  }

  // single question
  const stemText = String(body.stem_text || "").trim();
  if (!stemText) {
    return NextResponse.json({ error: "Vui lòng nhập nội dung câu hỏi." }, { status: 400 });
  }
  const qType = normalizeType(body.type);
  const qId = crypto.randomUUID();
  const options = Array.isArray(body.options) ? body.options : [];
  const subItems = Array.isArray(body.sub_items) ? body.sub_items : [];
  const acceptedAnswers = Array.isArray(body.accepted_answers) ? body.accepted_answers : [];
  const pts =
    body.points !== undefined && body.points !== null && body.points !== ""
      ? Number(body.points)
      : null;

  ins.run(
    qId,
    id,
    user.id,
    (defaultTopic || "Chung").slice(0, 120),
    defaultLevel,
    qType,
    pts !== null && Number.isFinite(pts) ? pts : null,
    stemText,
    JSON.stringify(Array.isArray(body.stem_segments) ? body.stem_segments : parseInlineTokens(stemText)),
    JSON.stringify(Array.isArray(body.stem_tables) ? body.stem_tables : []),
    JSON.stringify(options),
    JSON.stringify(subItems),
    JSON.stringify(acceptedAnswers),
    String(body.explanation_text || ""),
    "{}",
    now,
    now
  );
  db.prepare("UPDATE question_banks SET updated_at = ? WHERE id = ?").run(now, id);

  return NextResponse.json({ ok: true, added: 1, question_id: qId }, { status: 201 });
}

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Vui lòng đăng nhập." }, { status: 401 });
  if (user.role === "student") {
    return NextResponse.json({ error: "Không có quyền sửa câu hỏi." }, { status: 403 });
  }
  if (!verifyBankOwner(id, user.id)) {
    return NextResponse.json({ error: "Không tìm thấy ngân hàng." }, { status: 404 });
  }

  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const questionId = String(body.question_id || "").trim();
  if (!questionId) {
    return NextResponse.json({ error: "Thiếu question_id." }, { status: 400 });
  }

  const db = getDb();
  const cur = db
    .prepare("SELECT * FROM bank_questions WHERE id = ? AND bank_id = ?")
    .get(questionId, id) as Record<string, unknown> | undefined;
  if (!cur) return NextResponse.json({ error: "Không tìm thấy câu hỏi." }, { status: 404 });

  const now = new Date().toISOString();
  const stemText =
    body.stem_text !== undefined ? String(body.stem_text) : String(cur.stem_text || "");
  const stemSegments =
    body.stem_text !== undefined
      ? JSON.stringify(parseInlineTokens(stemText))
      : String(cur.stem_segments_json || "[]");

  db.prepare(
    `UPDATE bank_questions
     SET topic = ?, cognitive_level = ?, type = ?, points = ?,
         stem_text = ?, stem_segments_json = ?, options_json = ?,
         sub_items_json = ?, accepted_answers_json = ?, explanation_text = ?, updated_at = ?
     WHERE id = ? AND bank_id = ?`
  ).run(
    body.topic !== undefined ? String(body.topic).trim() || "Chung" : String(cur.topic || "Chung"),
    body.cognitive_level !== undefined
      ? normalizeLevel(body.cognitive_level)
      : String(cur.cognitive_level || "NB"),
    body.type !== undefined ? normalizeType(body.type) : String(cur.type || "mcq"),
    body.points !== undefined ? (body.points === null ? null : Number(body.points)) : (cur.points as number | null),
    stemText,
    stemSegments,
    body.options !== undefined ? JSON.stringify(body.options) : String(cur.options_json || "[]"),
    body.sub_items !== undefined ? JSON.stringify(body.sub_items) : String(cur.sub_items_json || "[]"),
    body.accepted_answers !== undefined
      ? JSON.stringify(body.accepted_answers)
      : String(cur.accepted_answers_json || "[]"),
    body.explanation_text !== undefined
      ? String(body.explanation_text)
      : String(cur.explanation_text || ""),
    now,
    questionId,
    id
  );
  db.prepare("UPDATE question_banks SET updated_at = ? WHERE id = ?").run(now, id);

  return NextResponse.json({ ok: true });
}

export async function DELETE(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Vui lòng đăng nhập." }, { status: 401 });
  if (user.role === "student") {
    return NextResponse.json({ error: "Không có quyền xóa câu hỏi." }, { status: 403 });
  }
  if (!verifyBankOwner(id, user.id)) {
    return NextResponse.json({ error: "Không tìm thấy ngân hàng." }, { status: 404 });
  }

  const questionId = (new URL(req.url).searchParams.get("questionId") || "").trim();
  if (!questionId) {
    return NextResponse.json({ error: "Thiếu questionId." }, { status: 400 });
  }

  const db = getDb();
  db.prepare("DELETE FROM bank_questions WHERE id = ? AND bank_id = ?").run(questionId, id);
  db.prepare("UPDATE question_banks SET updated_at = ? WHERE id = ?").run(
    new Date().toISOString(),
    id
  );
  return NextResponse.json({ ok: true });
}
