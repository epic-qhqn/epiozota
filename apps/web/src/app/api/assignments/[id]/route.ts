import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth/session";
import { getDb } from "@/lib/db/sqlite";
import { permanentDeleteTrashItem, softDeleteItem } from "@/lib/trash/trashService";
import type { AssignmentAttachment } from "@/lib/types";

const AttachmentSchema = z.object({
  id: z.string(),
  name: z.string().min(1).max(200),
  url: z.string().min(1).max(500),
  mime_type: z.string().max(150).default("application/octet-stream"),
  size: z.number().nonnegative().default(0),
});

const UpdateAssignmentSchema = z.object({
  title: z.string().trim().min(1).max(180).optional(),
  grade_level: z.string().trim().max(60).optional(),
  subject: z.string().trim().max(80).optional(),
  description: z.string().max(10000).optional(),
  attachments: z.array(AttachmentSchema).max(20).optional(),
  classroom_ids: z.array(z.string()).max(50).optional(),
  open_at: z.string().nullable().optional(),
  due_at: z.string().nullable().optional(),
  show_result: z.boolean().optional(),
  require_login: z.boolean().optional(),
  allow_resubmit: z.boolean().optional(),
  status: z.enum(["draft", "published"]).optional(),
});

function parseJsonArr<T>(raw: unknown, fallback: T[]): T[] {
  try {
    const v = JSON.parse(String(raw || "[]"));
    return Array.isArray(v) ? (v as T[]) : fallback;
  } catch {
    return fallback;
  }
}

function findAssignment(idOrCode: string) {
  const db = getDb();
  return db
    .prepare(
      `SELECT a.*, u.display_name AS owner_name
       FROM assignments a
       LEFT JOIN users u ON u.id = a.owner_id
       WHERE (a.id = ? OR LOWER(a.code) = LOWER(?)) AND a.deleted_at IS NULL`
    )
    .get(idOrCode, idOrCode) as Record<string, unknown> | undefined;
}

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const user = await getCurrentUser();
  const row = findAssignment(id);
  if (!row) {
    return NextResponse.json({ error: "Không tìm thấy bài tập." }, { status: 404 });
  }

  const isOwner = Boolean(user && user.id === row.owner_id);
  if (row.status === "draft" && !isOwner) {
    return NextResponse.json({ error: "Bài tập chưa được xuất bản." }, { status: 403 });
  }

  const db = getDb();
  const cIds = parseJsonArr<string>(row.classroom_ids_json, []);
  let classroomNames: string[] = [];
  if (cIds.length > 0 && isOwner) {
    const classRows = db
      .prepare("SELECT id, name FROM classrooms WHERE owner_id = ?")
      .all(String(row.owner_id)) as { id: string; name: string }[];
    const map = new Map(classRows.map((c) => [c.id, c.name]));
    classroomNames = cIds.map((cid) => map.get(cid)).filter(Boolean) as string[];
  }

  let mySubmission: Record<string, unknown> | null = null;
  if (user) {
    const sub = db
      .prepare(
        `SELECT * FROM assignment_submissions
         WHERE assignment_id = ? AND user_id = ?
         ORDER BY submitted_at DESC LIMIT 1`
      )
      .get(String(row.id), user.id) as Record<string, unknown> | undefined;
    if (sub) {
      const showRes = isOwner || Boolean(row.show_result);
      mySubmission = {
        id: String(sub.id),
        assignment_id: String(sub.assignment_id),
        student_name: String(sub.student_name),
        student_class: String(sub.student_class || ""),
        content_text: String(sub.content_text || ""),
        attachments: parseJsonArr<AssignmentAttachment>(sub.attachments_json, []),
        score: showRes ? (sub.score as number | null) : null,
        max_score: Number(sub.max_score || 10),
        teacher_comment: showRes ? String(sub.teacher_comment || "") : "",
        status: String(sub.status),
        submitted_at: String(sub.submitted_at),
        graded_at: sub.graded_at ? String(sub.graded_at) : null,
      };
    }
  }

  return NextResponse.json({
    assignment: {
      id: String(row.id),
      code: String(row.code),
      owner_id: String(row.owner_id),
      owner_name: row.owner_name ? String(row.owner_name) : "Giáo viên",
      title: String(row.title),
      grade_level: String(row.grade_level || ""),
      subject: String(row.subject || "Tổng hợp"),
      description: String(row.description || ""),
      attachments: parseJsonArr<AssignmentAttachment>(row.attachments_json, []),
      classroom_ids: cIds,
      classroom_names: classroomNames,
      open_at: row.open_at ? String(row.open_at) : null,
      due_at: row.due_at ? String(row.due_at) : null,
      show_result: Boolean(row.show_result),
      require_login: Boolean(row.require_login),
      allow_resubmit: Boolean(row.allow_resubmit),
      status: row.status === "draft" ? "draft" : "published",
      created_at: String(row.created_at),
      updated_at: String(row.updated_at),
    },
    is_owner: isOwner,
    my_submission: mySubmission,
  });
}

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Vui lòng đăng nhập." }, { status: 401 });

  const row = findAssignment(id);
  if (!row) return NextResponse.json({ error: "Không tìm thấy bài tập." }, { status: 404 });
  if (row.owner_id !== user.id) {
    return NextResponse.json({ error: "Bạn không có quyền sửa bài tập này." }, { status: 403 });
  }

  const body = await req.json().catch(() => ({}));
  const parsed = UpdateAssignmentSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Dữ liệu không hợp lệ." },
      { status: 400 }
    );
  }

  const d = parsed.data;
  const db = getDb();
  const now = new Date().toISOString();

  db.prepare(
    `UPDATE assignments
     SET title = ?, grade_level = ?, subject = ?, description = ?,
         attachments_json = ?, classroom_ids_json = ?, open_at = ?, due_at = ?,
         show_result = ?, require_login = ?, allow_resubmit = ?, status = ?, updated_at = ?
     WHERE id = ?`
  ).run(
    d.title ?? String(row.title),
    d.grade_level !== undefined ? d.grade_level : String(row.grade_level || ""),
    d.subject ?? String(row.subject || "Tổng hợp"),
    d.description !== undefined ? d.description : String(row.description || ""),
    d.attachments !== undefined ? JSON.stringify(d.attachments) : String(row.attachments_json || "[]"),
    d.classroom_ids !== undefined ? JSON.stringify(d.classroom_ids) : String(row.classroom_ids_json || "[]"),
    d.open_at !== undefined ? d.open_at : (row.open_at as string | null),
    d.due_at !== undefined ? d.due_at : (row.due_at as string | null),
    d.show_result !== undefined ? (d.show_result ? 1 : 0) : Number(row.show_result ? 1 : 0),
    d.require_login !== undefined ? (d.require_login ? 1 : 0) : Number(row.require_login ? 1 : 0),
    d.allow_resubmit !== undefined ? (d.allow_resubmit ? 1 : 0) : Number(row.allow_resubmit ? 1 : 0),
    d.status ?? String(row.status),
    now,
    String(row.id)
  );

  const updated = findAssignment(String(row.id))!;
  return NextResponse.json({
    assignment: {
      id: String(updated.id),
      code: String(updated.code),
      owner_id: String(updated.owner_id),
      owner_name: updated.owner_name ? String(updated.owner_name) : "",
      title: String(updated.title),
      grade_level: String(updated.grade_level || ""),
      subject: String(updated.subject || "Tổng hợp"),
      description: String(updated.description || ""),
      attachments: parseJsonArr<AssignmentAttachment>(updated.attachments_json, []),
      classroom_ids: parseJsonArr<string>(updated.classroom_ids_json, []),
      open_at: updated.open_at ? String(updated.open_at) : null,
      due_at: updated.due_at ? String(updated.due_at) : null,
      show_result: Boolean(updated.show_result),
      require_login: Boolean(updated.require_login),
      allow_resubmit: Boolean(updated.allow_resubmit),
      status: updated.status === "draft" ? "draft" : "published",
      created_at: String(updated.created_at),
      updated_at: String(updated.updated_at),
    },
  });
}

export async function DELETE(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Vui lòng đăng nhập." }, { status: 401 });

  const row = findAssignment(id);
  if (!row) return NextResponse.json({ error: "Không tìm thấy bài tập." }, { status: 404 });
  if (row.owner_id !== user.id) {
    return NextResponse.json({ error: "Bạn không có quyền xóa bài tập này." }, { status: 403 });
  }

  const permanent = new URL(req.url).searchParams.get("permanent") === "1";
  if (permanent) {
    permanentDeleteTrashItem(user.id, "assignment", String(row.id));
    return NextResponse.json({ ok: true, permanent: true });
  }
  softDeleteItem(user.id, "assignment", String(row.id));
  return NextResponse.json({ ok: true, trashed: true });
}
