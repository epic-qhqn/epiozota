import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth/session";
import { getDb } from "@/lib/db/sqlite";
import { createNotification } from "@/lib/notifications";
import type { AssignmentAttachment } from "@/lib/types";

const AttachmentSchema = z.object({
  id: z.string(),
  name: z.string().min(1).max(200),
  url: z.string().min(1).max(500),
  mime_type: z.string().max(150).default("application/octet-stream"),
  size: z.number().nonnegative().default(0),
});

const SubmitSchema = z.object({
  student_name: z.string().trim().min(1).max(100).optional(),
  student_class: z.string().trim().max(80).default(""),
  content_text: z.string().max(10000).default(""),
  attachments: z.array(AttachmentSchema).max(20).default([]),
});

function parseJsonArr<T>(raw: unknown): T[] {
  try {
    const v = JSON.parse(String(raw || "[]"));
    return Array.isArray(v) ? (v as T[]) : [];
  } catch {
    return [];
  }
}

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const user = await getCurrentUser();
  const db = getDb();

  const aRow = db
    .prepare("SELECT * FROM assignments WHERE (id = ? OR LOWER(code) = LOWER(?)) AND deleted_at IS NULL")
    .get(id, id) as Record<string, unknown> | undefined;
  if (!aRow) {
    return NextResponse.json({ error: "Không tìm thấy bài tập." }, { status: 404 });
  }

  const isOwner = Boolean(user && user.id === aRow.owner_id);
  const dueMs = aRow.due_at ? new Date(String(aRow.due_at)).getTime() : NaN;

  const mapRow = (s: Record<string, unknown>) => {
    const subMs = new Date(String(s.submitted_at)).getTime();
    const showRes = isOwner || Boolean(aRow.show_result);
    return {
      id: String(s.id),
      assignment_id: String(s.assignment_id),
      user_id: s.user_id ? String(s.user_id) : null,
      student_name: String(s.student_name),
      student_class: String(s.student_class || ""),
      content_text: String(s.content_text || ""),
      attachments: parseJsonArr<AssignmentAttachment>(s.attachments_json),
      score: showRes ? (s.score as number | null) : null,
      max_score: Number(s.max_score || 10),
      teacher_comment: showRes ? String(s.teacher_comment || "") : "",
      status: s.status === "graded" ? "graded" : "submitted",
      submitted_at: String(s.submitted_at),
      graded_at: s.graded_at ? String(s.graded_at) : null,
      is_late: Number.isFinite(dueMs) && Number.isFinite(subMs) && subMs > dueMs,
    };
  };

  if (isOwner) {
    const rows = db
      .prepare(
        `SELECT * FROM assignment_submissions
         WHERE assignment_id = ?
         ORDER BY submitted_at DESC`
      )
      .all(String(aRow.id)) as Record<string, unknown>[];
    return NextResponse.json({
      submissions: rows.map(mapRow),
      is_owner: true,
      assignment: {
        id: String(aRow.id),
        code: String(aRow.code),
        title: String(aRow.title),
        subject: String(aRow.subject || "Tổng hợp"),
        grade_level: String(aRow.grade_level || ""),
        due_at: aRow.due_at ? String(aRow.due_at) : null,
      },
    });
  }

  if (!user) return NextResponse.json({ submissions: [], is_owner: false });
  const rows = db
    .prepare(
      `SELECT * FROM assignment_submissions
       WHERE assignment_id = ? AND user_id = ?
       ORDER BY submitted_at DESC`
    )
    .all(String(aRow.id), user.id) as Record<string, unknown>[];
  return NextResponse.json({ submissions: rows.map(mapRow), is_owner: false });
}

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const user = await getCurrentUser();
  const db = getDb();

  const aRow = db
    .prepare("SELECT * FROM assignments WHERE (id = ? OR LOWER(code) = LOWER(?)) AND deleted_at IS NULL")
    .get(id, id) as Record<string, unknown> | undefined;
  if (!aRow) {
    return NextResponse.json({ error: "Không tìm thấy bài tập." }, { status: 404 });
  }

  const isOwner = Boolean(user && user.id === aRow.owner_id);
  if (aRow.status !== "published" && !isOwner) {
    return NextResponse.json({ error: "Bài tập chưa được xuất bản." }, { status: 403 });
  }
  if (Boolean(aRow.require_login) && !user) {
    return NextResponse.json({ error: "Vui lòng đăng nhập để nộp bài tập này." }, { status: 401 });
  }
  if (!isOwner && aRow.open_at && new Date(String(aRow.open_at)).getTime() > Date.now()) {
    return NextResponse.json({ error: "Chưa đến thời gian mở nộp bài tập." }, { status: 403 });
  }

  const body = await req.json().catch(() => ({}));
  const parsed = SubmitSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Dữ liệu nộp bài không hợp lệ." },
      { status: 400 }
    );
  }

  const d = parsed.data;
  if (!d.content_text.trim() && d.attachments.length === 0) {
    return NextResponse.json(
      { error: "Vui lòng nhập nội dung bài làm hoặc đính kèm ít nhất 1 tệp." },
      { status: 400 }
    );
  }

  const studentName = (d.student_name || user?.display_name || "Học sinh").trim().slice(0, 100);
  const now = new Date().toISOString();
  const allowResubmit = Boolean(aRow.allow_resubmit);

  if (user) {
    const existing = db
      .prepare(
        `SELECT id FROM assignment_submissions
         WHERE assignment_id = ? AND user_id = ?
         ORDER BY submitted_at DESC LIMIT 1`
      )
      .get(String(aRow.id), user.id) as { id: string } | undefined;

    if (existing && !allowResubmit && !isOwner) {
      return NextResponse.json(
        { error: "Bài tập này không cho phép nộp lại." },
        { status: 403 }
      );
    }

    if (existing && allowResubmit) {
      db.prepare(
        `UPDATE assignment_submissions
         SET student_name = ?, student_class = ?, content_text = ?, attachments_json = ?,
             status = 'submitted', submitted_at = ?
         WHERE id = ?`
      ).run(
        studentName,
        d.student_class,
        d.content_text,
        JSON.stringify(d.attachments),
        now,
        existing.id
      );

      if (String(aRow.owner_id) !== user.id) {
        createNotification({
          userId: String(aRow.owner_id),
          type: "assignment",
          title: `${studentName} vừa nộp lại bài tập`,
          body: String(aRow.title),
          link: `/assignments/${String(aRow.id)}/submissions`,
        });
      }

      return NextResponse.json({
        submission: {
          id: existing.id,
          assignment_id: String(aRow.id),
          student_name: studentName,
          student_class: d.student_class,
          content_text: d.content_text,
          attachments: d.attachments,
          score: null,
          max_score: 10,
          teacher_comment: "",
          status: "submitted",
          submitted_at: now,
          graded_at: null,
        },
        resubmitted: true,
      });
    }
  }

  const subId = crypto.randomUUID();
  db.prepare(
    `INSERT INTO assignment_submissions (
      id, assignment_id, user_id, student_name, student_class,
      content_text, attachments_json, score, max_score, teacher_comment, status, submitted_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, NULL, 10, '', 'submitted', ?)`
  ).run(
    subId,
    String(aRow.id),
    user?.id || null,
    studentName,
    d.student_class,
    d.content_text,
    JSON.stringify(d.attachments),
    now
  );

  if (!isOwner && aRow.owner_id) {
    createNotification({
      userId: String(aRow.owner_id),
      type: "assignment",
      title: `${studentName} vừa nộp bài tập`,
      body: String(aRow.title),
      link: `/assignments/${String(aRow.id)}/submissions`,
    });
  }

  return NextResponse.json({
    submission: {
      id: subId,
      assignment_id: String(aRow.id),
      student_name: studentName,
      student_class: d.student_class,
      content_text: d.content_text,
      attachments: d.attachments,
      score: null,
      max_score: 10,
      teacher_comment: "",
      status: "submitted",
      submitted_at: now,
      graded_at: null,
    },
  });
}
