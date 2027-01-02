import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth/session";
import { generateExamCode, getDb } from "@/lib/db/sqlite";
import { serializeGroupsToDsl } from "@/lib/exam/dsl";
import {
  DEFAULT_EXAM_CONFIG,
  DEFAULT_GRADING_CONFIG,
  type GroupDTO,
  type QuestionDTO,
  type RichTable,
} from "@/lib/types";

const RuleSchema = z.object({
  topic: z.string().default("all"),
  type: z.enum(["all", "mcq", "true_false", "short_answer", "essay"]).default("all"),
  cognitive_level: z.enum(["all", "NB", "TH", "VD", "VDC"]).default("all"),
  count: z.number().int().min(1).max(200),
  points: z.number().positive().max(100).nullable().optional(),
});

const GenerateSchema = z.object({
  title: z.string().trim().min(1, "Vui lòng nhập tên đề thi mới.").max(180),
  subject: z.string().trim().max(80).optional(),
  duration_min: z.number().int().min(0).max(300).default(50),
  group_by: z.enum(["type", "topic", "single"]).default("type"),
  rules: z.array(RuleSchema).min(1, "Cần ít nhất 1 dòng ma trận."),
});

function safeParse<T>(raw: unknown, fallback: T): T {
  try {
    return JSON.parse(String(raw || "")) as T;
  } catch {
    return fallback;
  }
}

function shuffle<T>(arr: T[]): T[] {
  const out = [...arr];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

const TYPE_GROUP_TITLES: Record<string, string> = {
  mcq: "PHẦN I. TRẮC NGHIỆM NHIỀU PHƯƠNG ÁN",
  true_false: "PHẦN II. TRẮC NGHIỆM ĐÚNG SAI",
  short_answer: "PHẦN III. TRẢ LỜI NGẮN",
  essay: "PHẦN IV. TỰ LUẬN",
};

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Vui lòng đăng nhập." }, { status: 401 });
  if (user.role === "student") {
    return NextResponse.json({ error: "Học sinh không thể sinh đề thi." }, { status: 403 });
  }

  const db = getDb();
  const bank = db
    .prepare("SELECT * FROM question_banks WHERE id = ? AND owner_id = ?")
    .get(id, user.id) as Record<string, unknown> | undefined;
  if (!bank) return NextResponse.json({ error: "Không tìm thấy ngân hàng." }, { status: 404 });

  const body = await req.json().catch(() => ({}));
  const parsed = GenerateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Cấu hình ma trận không hợp lệ." },
      { status: 400 }
    );
  }

  const d = parsed.data;
  const allRows = db
    .prepare("SELECT * FROM bank_questions WHERE bank_id = ?")
    .all(id) as Record<string, unknown>[];

  const usedIds = new Set<string>();
  const picked: Array<{ row: Record<string, unknown>; pointsOverride: number | null }> = [];
  const warnings: string[] = [];

  for (let idx = 0; idx < d.rules.length; idx++) {
    const r = d.rules[idx];
    const pool = allRows.filter((row) => {
      const qid = String(row.id);
      if (usedIds.has(qid)) return false;
      if (r.topic && r.topic !== "all" && String(row.topic || "Chung") !== r.topic) return false;
      if (r.type !== "all" && String(row.type || "mcq") !== r.type) return false;
      if (
        r.cognitive_level !== "all" &&
        String(row.cognitive_level || "NB").toUpperCase() !== r.cognitive_level
      ) {
        return false;
      }
      return true;
    });

    const chosen = shuffle(pool).slice(0, r.count);
    if (chosen.length < r.count) {
      warnings.push(
        `Dòng ${idx + 1}: cần ${r.count} câu nhưng chỉ lấy được ${chosen.length} câu khả dụng.`
      );
    }
    for (const c of chosen) {
      usedIds.add(String(c.id));
      picked.push({ row: c, pointsOverride: r.points ?? null });
    }
  }

  if (picked.length === 0) {
    return NextResponse.json(
      { error: "Không tìm thấy câu hỏi nào khớp với ma trận đã chọn." },
      { status: 400 }
    );
  }

  const mediaManifest: Record<string, string> = {};
  const tablesManifest: Record<string, RichTable> = {};

  const toQuestionDto = (
    item: { row: Record<string, unknown>; pointsOverride: number | null },
    globalIdx: number,
    dispNum: string
  ): QuestionDTO => {
    const r = item.row;
    const mm = safeParse<Record<string, string>>(r.media_manifest_json, {});
    Object.assign(mediaManifest, mm);
    return {
      id: crypto.randomUUID(),
      global_index: globalIdx,
      display_number: dispNum,
      cognitive_level: String(r.cognitive_level || "NB"),
      points:
        item.pointsOverride !== null
          ? item.pointsOverride
          : r.points === null || r.points === undefined
          ? null
          : Number(r.points),
      type: (String(r.type || "mcq") as QuestionDTO["type"]) || "mcq",
      stem_text: String(r.stem_text || ""),
      stem_segments: safeParse(r.stem_segments_json, []),
      stem_tables: safeParse(r.stem_tables_json, []),
      options: safeParse(r.options_json, []),
      sub_items: safeParse(r.sub_items_json, []),
      accepted_answers: safeParse(r.accepted_answers_json, []),
      explanation_text: String(r.explanation_text || ""),
      confidence: 1,
      warnings: [],
    };
  };

  let groups: GroupDTO[] = [];
  let gIdx = 0;

  if (d.group_by === "single") {
    const qs = picked.map((it, i) => toQuestionDto(it, i + 1, String(i + 1)));
    groups = [
      {
        id: crypto.randomUUID(),
        order_index: 1,
        title: "PHẦN I. CÂU HỎI",
        subtitle: "",
        passage_text: "",
        passage_segments: [],
        passage_tables: [],
        question_type_hint: null,
        fixed_order: false,
        questions: qs,
      },
    ];
  } else if (d.group_by === "topic") {
    const byTopic = new Map<string, typeof picked>();
    for (const it of picked) {
      const t = String(it.row.topic || "Chung");
      const arr = byTopic.get(t) || [];
      arr.push(it);
      byTopic.set(t, arr);
    }
    let globalCounter = 0;
    for (const [topicName, items] of byTopic.entries()) {
      gIdx += 1;
      const qs = items.map((it) => {
        globalCounter += 1;
        return toQuestionDto(it, globalCounter, String(globalCounter));
      });
      groups.push({
        id: crypto.randomUUID(),
        order_index: gIdx,
        title: `CHỦ ĐỀ: ${topicName}`,
        subtitle: "",
        passage_text: "",
        passage_segments: [],
        passage_tables: [],
        question_type_hint: null,
        fixed_order: false,
        questions: qs,
      });
    }
  } else {
    const order = ["mcq", "true_false", "short_answer", "essay"];
    let globalCounter = 0;
    for (const qType of order) {
      const items = picked.filter((it) => String(it.row.type || "mcq") === qType);
      if (items.length === 0) continue;
      gIdx += 1;
      const qs = items.map((it, li) => {
        globalCounter += 1;
        return toQuestionDto(it, globalCounter, String(li + 1));
      });
      groups.push({
        id: crypto.randomUUID(),
        order_index: gIdx,
        title: TYPE_GROUP_TITLES[qType] || `PHẦN ${gIdx}`,
        subtitle: "",
        passage_text: "",
        passage_segments: [],
        passage_tables: [],
        question_type_hint: qType,
        fixed_order: false,
        questions: qs,
      });
    }
  }

  const built = serializeGroupsToDsl(groups, tablesManifest);
  const dslText = built.dsl;
  Object.assign(tablesManifest, built.tablesManifest);

  const examId = crypto.randomUUID();
  let code = generateExamCode();
  for (let i = 0; i < 8; i++) {
    const exists = db.prepare("SELECT id FROM exams WHERE LOWER(code) = LOWER(?)").get(code);
    if (!exists) break;
    code = generateExamCode();
  }
  const now = new Date().toISOString();
  const subject = d.subject || String(bank.subject || "Tổng hợp");

  db.prepare("BEGIN").run();
  try {
    db.prepare(
      `INSERT INTO exams (
        id, code, owner_id, title, subject, duration_min, status, access_mode,
        grading_config_json, config_json, dsl_text, media_manifest_json,
        tables_manifest_json, total_questions, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, 'draft', 'link', ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      examId,
      code,
      user.id,
      d.title,
      subject,
      d.duration_min,
      JSON.stringify(DEFAULT_GRADING_CONFIG),
      JSON.stringify(DEFAULT_EXAM_CONFIG),
      dslText,
      JSON.stringify(mediaManifest),
      JSON.stringify(tablesManifest),
      picked.length,
      now,
      now
    );

    const insGroup = db.prepare(
      `INSERT INTO exam_groups (id, exam_id, order_index, title, subtitle, passage_text, passage_segments_json, passage_tables_json, question_type_hint, fixed_order)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    const insQ = db.prepare(
      `INSERT INTO questions (
        id, exam_id, group_id, global_index, display_number, cognitive_level, points, type,
        stem_text, stem_segments_json, stem_tables_json, options_json, sub_items_json,
        accepted_answers_json, explanation_text, confidence, warnings_json
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );

    for (const g of groups) {
      insGroup.run(
        g.id,
        examId,
        g.order_index || 1,
        g.title,
        g.subtitle || "",
        g.passage_text || "",
        JSON.stringify(g.passage_segments || []),
        JSON.stringify(g.passage_tables || []),
        g.question_type_hint || null,
        g.fixed_order ? 1 : 0
      );
      for (const q of g.questions) {
        insQ.run(
          q.id,
          examId,
          g.id,
          q.global_index,
          q.display_number,
          q.cognitive_level || null,
          q.points ?? null,
          q.type,
          q.stem_text,
          JSON.stringify(q.stem_segments || []),
          JSON.stringify(q.stem_tables || []),
          JSON.stringify(q.options || []),
          JSON.stringify(q.sub_items || []),
          JSON.stringify(q.accepted_answers || []),
          q.explanation_text || "",
          1,
          "[]"
        );
      }
    }

    db.prepare("COMMIT").run();
  } catch (err) {
    db.prepare("ROLLBACK").run();
    console.error("generate matrix exam error:", err);
    return NextResponse.json({ error: "Không thể sinh đề từ ma trận." }, { status: 500 });
  }

  return NextResponse.json({
    ok: true,
    exam_id: examId,
    code,
    total_questions: picked.length,
    warnings,
  });
}
