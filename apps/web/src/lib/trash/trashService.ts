import fs from "node:fs";
import path from "node:path";
import { getDb, getUploadsDir } from "../db/sqlite";

export const TRASH_RETENTION_DAYS = 30;
const MS_PER_DAY = 24 * 60 * 60 * 1000;

export type TrashItemKind = "exam" | "assignment" | "classroom";

export interface TrashItemDTO {
  id: string;
  kind: TrashItemKind;
  title: string;
  subtitle: string;
  code?: string;
  deleted_at: string;
  purge_at: string;
  days_left: number;
}

const TABLE_BY_KIND: Record<TrashItemKind, string> = {
  exam: "exams",
  assignment: "assignments",
  classroom: "classrooms",
};

export function cleanupExamUploads(examId: string): boolean {
  try {
    const token = `exam_${examId.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 16)}`;
    const root = path.resolve(getUploadsDir());
    const target = path.resolve(root, token);
    if (!target.startsWith(root + path.sep)) return false;
    if (fs.existsSync(target)) {
      fs.rmSync(target, { recursive: true, force: true });
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

export function purgeExpiredTrashForOwner(ownerId?: string): number {
  const db = getDb();
  const cutoffIso = new Date(Date.now() - TRASH_RETENTION_DAYS * MS_PER_DAY).toISOString();
  let totalRemoved = 0;

  // Clean up expired exam uploads first
  const expiredExams = (ownerId
    ? db
        .prepare(
          "SELECT id FROM exams WHERE owner_id = ? AND deleted_at IS NOT NULL AND deleted_at <= ?"
        )
        .all(ownerId, cutoffIso)
    : db
        .prepare("SELECT id FROM exams WHERE deleted_at IS NOT NULL AND deleted_at <= ?")
        .all(cutoffIso)) as { id: string }[];

  for (const row of expiredExams) {
    cleanupExamUploads(row.id);
  }

  for (const tbl of ["exams", "assignments", "classrooms"] as const) {
    const res = ownerId
      ? db
          .prepare(`DELETE FROM ${tbl} WHERE owner_id = ? AND deleted_at IS NOT NULL AND deleted_at <= ?`)
          .run(ownerId, cutoffIso)
      : db
          .prepare(`DELETE FROM ${tbl} WHERE deleted_at IS NOT NULL AND deleted_at <= ?`)
          .run(cutoffIso);
    totalRemoved += Number(res.changes || 0);
  }

  return totalRemoved;
}

export function softDeleteItem(
  ownerId: string,
  kind: TrashItemKind,
  id: string
): boolean {
  const tbl = TABLE_BY_KIND[kind];
  const now = new Date().toISOString();
  const res = getDb()
    .prepare(`UPDATE ${tbl} SET deleted_at = ? WHERE id = ? AND owner_id = ? AND deleted_at IS NULL`)
    .run(now, id, ownerId);
  return Number(res.changes || 0) > 0;
}

export function restoreTrashItem(
  ownerId: string,
  kind: TrashItemKind,
  id: string
): boolean {
  const tbl = TABLE_BY_KIND[kind];
  const res = getDb()
    .prepare(`UPDATE ${tbl} SET deleted_at = NULL WHERE id = ? AND owner_id = ? AND deleted_at IS NOT NULL`)
    .run(id, ownerId);
  return Number(res.changes || 0) > 0;
}

export function permanentDeleteTrashItem(
  ownerId: string,
  kind: TrashItemKind,
  id: string
): boolean {
  const tbl = TABLE_BY_KIND[kind];
  const db = getDb();
  const res = db
    .prepare(`DELETE FROM ${tbl} WHERE id = ? AND owner_id = ?`)
    .run(id, ownerId);
  if (Number(res.changes || 0) > 0) {
    if (kind === "exam") cleanupExamUploads(id);
    return true;
  }
  return false;
}

export function emptyTrash(ownerId: string, kind?: TrashItemKind): number {
  const db = getDb();
  const kinds: TrashItemKind[] = kind ? [kind] : ["exam", "assignment", "classroom"];
  let removed = 0;

  if (kinds.includes("exam")) {
    const examRows = db
      .prepare("SELECT id FROM exams WHERE owner_id = ? AND deleted_at IS NOT NULL")
      .all(ownerId) as { id: string }[];
    for (const r of examRows) cleanupExamUploads(r.id);
  }

  for (const k of kinds) {
    const tbl = TABLE_BY_KIND[k];
    const res = db
      .prepare(`DELETE FROM ${tbl} WHERE owner_id = ? AND deleted_at IS NOT NULL`)
      .run(ownerId);
    removed += Number(res.changes || 0);
  }
  return removed;
}

function buildRetentionMeta(deletedAt: string): { purge_at: string; days_left: number } {
  const delMs = Date.parse(deletedAt);
  const purgeMs = (Number.isFinite(delMs) ? delMs : Date.now()) + TRASH_RETENTION_DAYS * MS_PER_DAY;
  const daysLeft = Math.max(0, Math.ceil((purgeMs - Date.now()) / MS_PER_DAY));
  return {
    purge_at: new Date(purgeMs).toISOString(),
    days_left: daysLeft,
  };
}

export function listTrashItems(ownerId: string): TrashItemDTO[] {
  purgeExpiredTrashForOwner(ownerId);
  const db = getDb();
  const items: TrashItemDTO[] = [];

  const exams = db
    .prepare(
      `SELECT id, code, title, subject, total_questions, deleted_at
       FROM exams WHERE owner_id = ? AND deleted_at IS NOT NULL`
    )
    .all(ownerId) as {
    id: string;
    code: string;
    title: string;
    subject: string;
    total_questions: number;
    deleted_at: string;
  }[];
  for (const e of exams) {
    items.push({
      id: e.id,
      kind: "exam",
      title: e.title,
      subtitle: `${e.subject || "Tổng hợp"} - ${e.total_questions || 0} câu`,
      code: e.code,
      deleted_at: e.deleted_at,
      ...buildRetentionMeta(e.deleted_at),
    });
  }

  const assignments = db
    .prepare(
      `SELECT id, code, title, subject, grade_level, deleted_at
       FROM assignments WHERE owner_id = ? AND deleted_at IS NOT NULL`
    )
    .all(ownerId) as {
    id: string;
    code: string;
    title: string;
    subject: string;
    grade_level: string;
    deleted_at: string;
  }[];
  for (const a of assignments) {
    items.push({
      id: a.id,
      kind: "assignment",
      title: a.title,
      subtitle: [a.subject || "Tổng hợp", a.grade_level].filter(Boolean).join(" - "),
      code: a.code,
      deleted_at: a.deleted_at,
      ...buildRetentionMeta(a.deleted_at),
    });
  }

  const classes = db
    .prepare(
      `SELECT id, name, grade, school_year, join_code, deleted_at
       FROM classrooms WHERE owner_id = ? AND deleted_at IS NOT NULL`
    )
    .all(ownerId) as {
    id: string;
    name: string;
    grade: string;
    school_year: string;
    join_code: string | null;
    deleted_at: string;
  }[];
  for (const c of classes) {
    items.push({
      id: c.id,
      kind: "classroom",
      title: c.name,
      subtitle: [c.grade, c.school_year].filter(Boolean).join(" - ") || "Lớp học",
      code: c.join_code || undefined,
      deleted_at: c.deleted_at,
      ...buildRetentionMeta(c.deleted_at),
    });
  }

  return items.sort((a, b) => (a.deleted_at < b.deleted_at ? 1 : -1));
}
