import crypto from "node:crypto";
import { generateExamCode, getDb } from "../db/sqlite";
import type { ExamDTO } from "../types";
import { loadExamByIdOrCode } from "./exams";

export function duplicateExamForOwner(
  examIdOrCode: string,
  ownerId: string
): { ok: true; exam: ExamDTO } | { ok: false; status: number; error: string } {
  const source = loadExamByIdOrCode(examIdOrCode, true);
  if (!source) {
    return { ok: false, status: 404, error: "Không tìm thấy đề thi." };
  }
  if (source.owner_id !== ownerId) {
    return { ok: false, status: 403, error: "Bạn không có quyền nhân bản đề này." };
  }

  const db = getDb();
  const folderRow = db
    .prepare("SELECT folder_id FROM exams WHERE id = ?")
    .get(source.id) as { folder_id: string | null } | undefined;

  let code = generateExamCode();
  for (let i = 0; i < 15; i++) {
    const exists = db.prepare("SELECT id FROM exams WHERE lower(code) = lower(?)").get(code);
    if (!exists) break;
    code = generateExamCode();
  }

  const newExamId = crypto.randomUUID();
  const now = new Date().toISOString();
  const baseTitle = source.title.startsWith("[Bản sao]")
    ? source.title
    : `[Bản sao] ${source.title}`;
  const newTitle = baseTitle.slice(0, 180);
  const newConfig = { ...source.config, has_password: false };

  db.prepare("BEGIN").run();
  try {
    db.prepare(
      `INSERT INTO exams
        (id, code, owner_id, title, subject, duration_min, status, access_mode, grading_config_json,
         config_json, password_hash, dsl_text, media_manifest_json, tables_manifest_json,
         source_filename, source_file_url, precheck_json, folder_id, total_questions, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, 'draft', ?, ?, ?, NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      newExamId,
      code,
      ownerId,
      newTitle,
      source.subject,
      source.duration_min,
      source.access_mode,
      JSON.stringify(source.grading_config),
      JSON.stringify(newConfig),
      source.dsl_text || "",
      JSON.stringify(source.media_manifest || {}),
      JSON.stringify(source.tables_manifest || {}),
      source.source_filename || null,
      source.source_file_url || null,
      source.precheck ? JSON.stringify(source.precheck) : null,
      folderRow?.folder_id || null,
      source.total_questions,
      now,
      now
    );

    const insertGroup = db.prepare(
      `INSERT INTO exam_groups
        (id, exam_id, order_index, title, subtitle, passage_text, passage_segments_json,
         passage_tables_json, question_type_hint, fixed_order)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    const insertQ = db.prepare(
      `INSERT INTO questions
        (id, exam_id, group_id, global_index, display_number, cognitive_level, points, type,
         stem_text, stem_segments_json, stem_tables_json, options_json, sub_items_json,
         accepted_answers_json, explanation_text, confidence, warnings_json)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );

    let gIdx = 0;
    let qGlobal = 0;
    for (const g of source.groups || []) {
      gIdx += 1;
      const newGroupId = crypto.randomUUID();
      insertGroup.run(
        newGroupId,
        newExamId,
        gIdx,
        g.title || `Nhóm ${gIdx}`,
        g.subtitle || "",
        g.passage_text || "",
        JSON.stringify(g.passage_segments || []),
        JSON.stringify(g.passage_tables || []),
        g.question_type_hint || null,
        g.fixed_order ? 1 : 0
      );
      for (const q of g.questions || []) {
        qGlobal += 1;
        insertQ.run(
          crypto.randomUUID(),
          newExamId,
          newGroupId,
          qGlobal,
          String(q.display_number || qGlobal),
          q.cognitive_level || null,
          q.points ?? null,
          q.type || "mcq",
          q.stem_text || "",
          JSON.stringify(q.stem_segments || []),
          JSON.stringify(q.stem_tables || []),
          JSON.stringify(q.options || []),
          JSON.stringify(q.sub_items || []),
          JSON.stringify(q.accepted_answers || []),
          q.explanation_text || "",
          typeof q.confidence === "number" ? q.confidence : 1.0,
          JSON.stringify(q.warnings || [])
        );
      }
    }

    db.prepare("UPDATE exams SET total_questions = ? WHERE id = ?").run(qGlobal, newExamId);
    db.prepare("COMMIT").run();
  } catch (err) {
    db.prepare("ROLLBACK").run();
    console.error("duplicateExamForOwner error:", err);
    return { ok: false, status: 500, error: "Không thể nhân bản đề thi." };
  }

  const created = loadExamByIdOrCode(newExamId, true);
  if (!created) {
    return { ok: false, status: 500, error: "Không tải được đề thi vừa nhân bản." };
  }
  return { ok: true, exam: created };
}
