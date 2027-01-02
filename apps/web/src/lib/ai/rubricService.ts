import crypto from "node:crypto";
import { getDb } from "../db/sqlite";
import {
  normalizeCriteria,
  type AiGradingDraft,
  type AiRubricItemResult,
  type DraftTargetType,
  type RubricCriterion,
  type RubricRecord,
  type RubricTargetType,
} from "./rubricTypes";

function safeParseJson<T>(raw: unknown, fallback: T): T {
  try {
    return JSON.parse(String(raw || "")) as T;
  } catch {
    return fallback;
  }
}

function mapRubricRow(row: Record<string, unknown>): RubricRecord {
  const maxPoints = Number(row.max_points || 10);
  return {
    id: String(row.id),
    owner_id: String(row.owner_id),
    target_type: String(row.target_type) as RubricTargetType,
    target_id: String(row.target_id),
    max_points: maxPoints,
    criteria: normalizeCriteria(safeParseJson(row.criteria_json, []), maxPoints),
    notes: String(row.notes || ""),
    created_at: String(row.created_at),
    updated_at: String(row.updated_at),
  };
}

function mapDraftRow(row: Record<string, unknown>): AiGradingDraft {
  return {
    id: String(row.id),
    owner_id: String(row.owner_id),
    target_type: String(row.target_type) as DraftTargetType,
    target_id: String(row.target_id),
    rubric_id: row.rubric_id ? String(row.rubric_id) : null,
    model: String(row.model || ""),
    suggested_score: Number(row.suggested_score || 0),
    max_points: Number(row.max_points || 10),
    items: safeParseJson<AiRubricItemResult[]>(row.items_json, []),
    overall_comment: String(row.overall_comment || ""),
    transcribed_text: String(row.transcribed_text || ""),
    status: (row.status === "accepted" || row.status === "dismissed"
      ? row.status
      : "pending") as AiGradingDraft["status"],
    created_at: String(row.created_at),
    updated_at: String(row.updated_at),
  };
}

export function getRubric(
  ownerId: string,
  targetType: RubricTargetType,
  targetId: string
): RubricRecord | null {
  const row = getDb()
    .prepare(
      `SELECT * FROM question_rubrics
       WHERE owner_id = ? AND target_type = ? AND target_id = ?`
    )
    .get(ownerId, targetType, targetId) as Record<string, unknown> | undefined;
  return row ? mapRubricRow(row) : null;
}

export function upsertRubric(params: {
  ownerId: string;
  targetType: RubricTargetType;
  targetId: string;
  maxPoints: number;
  criteria: RubricCriterion[];
  notes?: string;
}): RubricRecord {
  const db = getDb();
  const now = new Date().toISOString();
  const safeMax = Number.isFinite(params.maxPoints) && params.maxPoints > 0 ? params.maxPoints : 10;
  const cleanCriteria = normalizeCriteria(params.criteria, safeMax);
  const existing = getRubric(params.ownerId, params.targetType, params.targetId);
  const id = existing?.id || crypto.randomUUID();

  db.prepare(
    `INSERT INTO question_rubrics (id, owner_id, target_type, target_id, max_points, criteria_json, notes, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(owner_id, target_type, target_id)
     DO UPDATE SET max_points = excluded.max_points,
                   criteria_json = excluded.criteria_json,
                   notes = excluded.notes,
                   updated_at = excluded.updated_at`
  ).run(
    id,
    params.ownerId,
    params.targetType,
    params.targetId,
    safeMax,
    JSON.stringify(cleanCriteria),
    String(params.notes || "").trim().slice(0, 1000),
    existing?.created_at || now,
    now
  );

  return getRubric(params.ownerId, params.targetType, params.targetId)!;
}

export function deleteRubric(
  ownerId: string,
  targetType: RubricTargetType,
  targetId: string
): boolean {
  const info = getDb()
    .prepare(
      `DELETE FROM question_rubrics
       WHERE owner_id = ? AND target_type = ? AND target_id = ?`
    )
    .run(ownerId, targetType, targetId);
  return Number(info.changes || 0) > 0;
}

export function getGradingDraft(
  ownerId: string,
  targetType: DraftTargetType,
  targetId: string
): AiGradingDraft | null {
  const row = getDb()
    .prepare(
      `SELECT * FROM ai_grading_drafts
       WHERE owner_id = ? AND target_type = ? AND target_id = ?`
    )
    .get(ownerId, targetType, targetId) as Record<string, unknown> | undefined;
  return row ? mapDraftRow(row) : null;
}

export function upsertGradingDraft(params: {
  ownerId: string;
  targetType: DraftTargetType;
  targetId: string;
  rubricId: string | null;
  model: string;
  suggestedScore: number;
  maxPoints: number;
  items: AiRubricItemResult[];
  overallComment: string;
  transcribedText?: string;
  status?: AiGradingDraft["status"];
}): AiGradingDraft {
  const db = getDb();
  const now = new Date().toISOString();
  const existing = getGradingDraft(params.ownerId, params.targetType, params.targetId);
  const id = existing?.id || crypto.randomUUID();

  db.prepare(
    `INSERT INTO ai_grading_drafts
      (id, owner_id, target_type, target_id, rubric_id, model, suggested_score, max_points, items_json, overall_comment, transcribed_text, status, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(owner_id, target_type, target_id)
     DO UPDATE SET rubric_id = excluded.rubric_id,
                   model = excluded.model,
                   suggested_score = excluded.suggested_score,
                   max_points = excluded.max_points,
                   items_json = excluded.items_json,
                   overall_comment = excluded.overall_comment,
                   transcribed_text = excluded.transcribed_text,
                   status = excluded.status,
                   updated_at = excluded.updated_at`
  ).run(
    id,
    params.ownerId,
    params.targetType,
    params.targetId,
    params.rubricId,
    params.model,
    params.suggestedScore,
    params.maxPoints,
    JSON.stringify(params.items),
    String(params.overallComment || "").trim().slice(0, 2000),
    String(params.transcribedText || "").trim().slice(0, 6000),
    params.status || "pending",
    existing?.created_at || now,
    now
  );

  return getGradingDraft(params.ownerId, params.targetType, params.targetId)!;
}

export function updateGradingDraftStatus(
  ownerId: string,
  targetType: DraftTargetType,
  targetId: string,
  status: "pending" | "accepted" | "dismissed"
): AiGradingDraft | null {
  const now = new Date().toISOString();
  const info = getDb()
    .prepare(
      `UPDATE ai_grading_drafts
       SET status = ?, updated_at = ?
       WHERE owner_id = ? AND target_type = ? AND target_id = ?`
    )
    .run(status, now, ownerId, targetType, targetId);
  if (!info.changes) return null;
  return getGradingDraft(ownerId, targetType, targetId);
}
