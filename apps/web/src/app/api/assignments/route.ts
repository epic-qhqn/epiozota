import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth/session";
import { generateExamCode, getDb } from "@/lib/db/sqlite";
import { createBulkNotifications, getClassroomStudentUserIds } from "@/lib/notifications";
import type { AssignmentAttachment } from "@/lib/types";

const AttachmentSchema = z.object({
  id: z.string(),
  name: z.string().min(1).max(200),
  url: z.string().min(1).max(500),
  mime_type: z.string().max(150).default("application/octet-stream"),
  size: z.number().nonnegative().default(0),
});

const CreateAssignmentSchema = z.object({
  title: z.string().trim().min(1, "Vui lòng nhập tên bài tập.").max(180),
  grade_level: z.string().trim().max(60).default(""),
  subject: z.string().trim().max(80).default("Tổng hợp"),
  description: z.string().max(10000).default(""),
  attachments: z.array(AttachmentSchema).max(20).default([]),
  classroom_ids: z.array(z.string()).max(50).default([]),
  open_at: z.string().nullable().optional(),
  due_at: z.string().nullable().optional(),
  show_result: z.boolean().default(true),
  require_login: z.boolean().default(false),
  allow_resubmit: z.boolean().default(true),
  status: z.enum(["draft", "published"]).default("published"),
});

function parseJsonArr<T>(raw: unknown, fallback: T[]): T[] {
  try {
    const v = JSON.parse(String(raw || "[]"));
    return Array.isArray(v) ? (v as T[]) : fallback;
  } catch {
    return fallback;
  }
}

export async function GET(req: Request) {
  const user = await getCurrentUser();
  const db = getDb();
  const url = new URL(req.url);
  const scope = url.searchParams.get("scope") || "mine";

  if (scope === "mine") {
    if (!user) return NextResponse.json({ assignments: [] });
    const rows = db
      .prepare(
        `SELECT a.*, u.display_name AS owner_name,
                (SELECT COUNT(*) FROM assignment_submissions s WHERE s.assignment_id = a.id) AS submission_count,
                (SELECT COUNT(*) FROM assignment_submissions s WHERE s.assignment_id = a.id AND s.status = 'graded') AS graded_count
         FROM assignments a
         LEFT JOIN users u ON u.id = a.owner_id
         WHERE a.owner_id = ? AND a.deleted_at IS NULL
         ORDER BY a.updated_at DESC`
      )
      .all(user.id) as Record<string, unknown>[];

    const classRows = db
      .prepare("SELECT id, name FROM classrooms WHERE owner_id = ? AND deleted_at IS NULL")
      .all(user.id) as { id: string; name: string }[];
    const classNameMap = new Map(classRows.map((c) => [c.id, c.name]));

    const assignments = rows.map((r) => {
      const cIds = parseJsonArr<string>(r.classroom_ids_json, []);
      return {
        id: String(r.id),
        code: String(r.code),
        owner_id: String(r.owner_id),
        owner_name: r.owner_name ? String(r.owner_name) : "",
        title: String(r.title),
        grade_level: String(r.grade_level || ""),
        subject: String(r.subject || "Tổng hợp"),
        description: String(r.description || ""),
        attachments: parseJsonArr<AssignmentAttachment>(r.attachments_json, []),
        classroom_ids: cIds,
        classroom_names: cIds.map((id) => classNameMap.get(id)).filter(Boolean),
        open_at: r.open_at ? String(r.open_at) : null,
        due_at: r.due_at ? String(r.due_at) : null,
        show_result: Boolean(r.show_result),
        require_login: Boolean(r.require_login),
        allow_resubmit: Boolean(r.allow_resubmit),
        status: r.status === "draft" ? "draft" : "published",
        submission_count: Number(r.submission_count || 0),
        graded_count: Number(r.graded_count || 0),
        created_at: String(r.created_at),
        updated_at: String(r.updated_at),
      };
    });

    return NextResponse.json({ assignments });
  }

  // student / public scope
  const rows = db
    .prepare(
      `SELECT a.*, u.display_name AS owner_name
       FROM assignments a
       LEFT JOIN users u ON u.id = a.owner_id
       WHERE a.status = 'published' AND a.deleted_at IS NULL
       ORDER BY a.updated_at DESC
       LIMIT 60`
    )
    .all() as Record<string, unknown>[];

  let mySubs = new Map<string, Record<string, unknown>>();
  if (user) {
    const subRows = db
      .prepare(
        `SELECT * FROM assignment_submissions
         WHERE user_id = ?
         ORDER BY submitted_at DESC`
      )
      .all(user.id) as Record<string, unknown>[];
    for (const s of subRows) {
      const aid = String(s.assignment_id);
      if (!mySubs.has(aid)) mySubs.set(aid, s);
    }
  }

  const assignments = rows.map((r) => {
    const id = String(r.id);
    const sub = mySubs.get(id);
    const showRes = Boolean(r.show_result);
    return {
      id,
      code: String(r.code),
      owner_id: String(r.owner_id),
      owner_name: r.owner_name ? String(r.owner_name) : "Giáo viên",
      title: String(r.title),
      grade_level: String(r.grade_level || ""),
      subject: String(r.subject || "Tổng hợp"),
      description: String(r.description || ""),
      attachments: parseJsonArr<AssignmentAttachment>(r.attachments_json, []),
      classroom_ids: parseJsonArr<string>(r.classroom_ids_json, []),
      open_at: r.open_at ? String(r.open_at) : null,
      due_at: r.due_at ? String(r.due_at) : null,
      show_result: showRes,
      require_login: Boolean(r.require_login),
      allow_resubmit: Boolean(r.allow_resubmit),
      status: "published" as const,
      created_at: String(r.created_at),
      updated_at: String(r.updated_at),
      my_submission: sub
        ? {
            id: String(sub.id),
            status: String(sub.status),
            score: showRes ? (sub.score as number | null) : null,
            max_score: Number(sub.max_score || 10),
            submitted_at: String(sub.submitted_at),
          }
        : null,
    };
  });

  return NextResponse.json({ assignments });
}

export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Vui lòng đăng nhập để tạo bài tập." }, { status: 401 });
  }
  if (user.role === "student") {
    return NextResponse.json(
      { error: "Tài khoản học sinh không có quyền tạo bài tập." },
      { status: 403 }
    );
  }

  const body = await req.json().catch(() => ({}));
  const parsed = CreateAssignmentSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Dữ liệu không hợp lệ." },
      { status: 400 }
    );
  }

  const db = getDb();
  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  let code = generateExamCode();
  for (let i = 0; i < 6; i++) {
    const exists = db.prepare("SELECT id FROM assignments WHERE LOWER(code) = LOWER(?)").get(code);
    if (!exists) break;
    code = generateExamCode();
  }

  const d = parsed.data;
  db.prepare(
    `INSERT INTO assignments (
      id, code, owner_id, title, grade_level, subject, description,
      attachments_json, classroom_ids_json, open_at, due_at,
      show_result, require_login, allow_resubmit, status, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    code,
    user.id,
    d.title,
    d.grade_level,
    d.subject || "Tổng hợp",
    d.description,
    JSON.stringify(d.attachments),
    JSON.stringify(d.classroom_ids),
    d.open_at || null,
    d.due_at || null,
    d.show_result ? 1 : 0,
    d.require_login ? 1 : 0,
    d.allow_resubmit ? 1 : 0,
    d.status,
    now,
    now
  );

  if (d.status === "published" && d.classroom_ids.length > 0) {
    const studentIds = getClassroomStudentUserIds(d.classroom_ids).filter(
      (uid) => uid !== user.id
    );
    if (studentIds.length > 0) {
      createBulkNotifications(studentIds, {
        type: "assignment",
        title: "Bài tập mới được giao",
        body: d.title,
        link: `/assignment/${code}`,
      });
    }
  }

  return NextResponse.json({
    assignment: {
      id,
      code,
      owner_id: user.id,
      owner_name: user.display_name,
      title: d.title,
      grade_level: d.grade_level,
      subject: d.subject || "Tổng hợp",
      description: d.description,
      attachments: d.attachments,
      classroom_ids: d.classroom_ids,
      open_at: d.open_at || null,
      due_at: d.due_at || null,
      show_result: d.show_result,
      require_login: d.require_login,
      allow_resubmit: d.allow_resubmit,
      status: d.status,
      submission_count: 0,
      graded_count: 0,
      created_at: now,
      updated_at: now,
    },
  });
}
