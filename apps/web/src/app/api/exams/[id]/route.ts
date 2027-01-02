import crypto from "node:crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { getCurrentUser, hashPassword } from "@/lib/auth/session";
import { getDb } from "@/lib/db/sqlite";
import { loadExamByIdOrCode, isUserInAnyClassroom } from "@/lib/exam/exams";
import { permanentDeleteTrashItem, softDeleteItem } from "@/lib/trash/trashService";
import { createBulkNotifications, getClassroomStudentUserIds } from "@/lib/notifications";
import {
  DEFAULT_EXAM_CONFIG,
  DEFAULT_GRADING_CONFIG,
  type ExamOnlineConfig,
  type GradingConfig,
  type GroupDTO,
  type RichTable,
} from "@/lib/types";

export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const user = await getCurrentUser();
  const url = new URL(req.url);
  const forEdit = url.searchParams.get("edit") === "1";

  const preview = loadExamByIdOrCode(id, false);
  if (!preview) {
    return NextResponse.json({ error: "Không tìm thấy đề thi." }, { status: 404 });
  }

  const isOwner = Boolean(user && user.id === preview.owner_id);
  if (preview.status === "draft" && !isOwner) {
    return NextResponse.json({ error: "Đề thi chưa được xuất bản." }, { status: 403 });
  }
  if (preview.access_mode === "private" && !isOwner) {
    return NextResponse.json({ error: "Đề thi đang ở chế độ riêng tư." }, { status: 403 });
  }
  if (preview.access_mode === "auth" && !user && !isOwner) {
    return NextResponse.json({ error: "Vui lòng đăng nhập để xem đề thi này." }, { status: 401 });
  }
  if (
    !isOwner &&
    preview.access_mode === "auth" &&
    user &&
    (preview.classroom_ids?.length || 0) > 0 &&
    !isUserInAnyClassroom(user.id, user.display_name, preview.classroom_ids!)
  ) {
    return NextResponse.json(
      { error: "Đề thi này chỉ dành cho học sinh thuộc lớp được giao." },
      { status: 403 }
    );
  }
  if (forEdit && !isOwner) {
    return NextResponse.json({ error: "Bạn không có quyền chỉnh sửa đề này." }, { status: 403 });
  }

  const exam = loadExamByIdOrCode(id, isOwner && forEdit);
  if (exam) {
    if (!isOwner && exam.config.hide_attempt_count) {
      exam.attempt_count = undefined;
    }
    const db = getDb();
    const guestToken = (await cookies()).get("epiozota_guest_id")?.value || "";
    let myAttemptCount = 0;
    if (user) {
      const cnt = db
        .prepare(
          "SELECT COUNT(*) AS c FROM exam_attempts WHERE exam_id = ? AND user_id = ? AND status = 'submitted'"
        )
        .get(exam.id, user.id) as { c: number };
      myAttemptCount = Number(cnt?.c || 0);
    } else if (guestToken) {
      const cnt = db
        .prepare(
          "SELECT COUNT(*) AS c FROM exam_attempts WHERE exam_id = ? AND user_id IS NULL AND guest_token = ? AND status = 'submitted'"
        )
        .get(exam.id, guestToken) as { c: number };
      myAttemptCount = Number(cnt?.c || 0);
    }
    exam.my_attempt_count = myAttemptCount;
  }
  return NextResponse.json({ exam, is_owner: isOwner });
}

interface UpdateExamBody {
  title?: string;
  subject?: string;
  duration_min?: number;
  status?: "draft" | "published";
  access_mode?: "link" | "auth" | "private";
  grading_config?: Partial<GradingConfig>;
  config?: Partial<ExamOnlineConfig>;
  password?: string | null; // null/"" clears password, undefined keeps current
  dsl_text?: string;
  media_manifest?: Record<string, string>;
  tables_manifest?: Record<string, RichTable>;
  source_file_url?: string | null;
  folder_id?: string | null;
  classroom_ids?: string[];
  groups?: GroupDTO[];
}

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Vui lòng đăng nhập." }, { status: 401 });
  }
  if (user.role === "student") {
    return NextResponse.json(
      { error: "Tài khoản học sinh không có quyền chỉnh sửa đề thi." },
      { status: 403 }
    );
  }

  const existing = loadExamByIdOrCode(id, true);
  if (!existing) {
    return NextResponse.json({ error: "Không tìm thấy đề thi." }, { status: 404 });
  }
  if (existing.owner_id !== user.id) {
    return NextResponse.json({ error: "Bạn không có quyền sửa đề này." }, { status: 403 });
  }

  const body = (await req.json()) as UpdateExamBody;
  const db = getDb();
  const now = new Date().toISOString();
  const title = body.title?.trim() || existing.title;
  const subject = body.subject?.trim() || existing.subject;
  const durationMin =
    body.duration_min !== undefined
      ? Math.max(0, Math.min(300, Number(body.duration_min) || 0))
      : existing.duration_min;
  const status = body.status === "published" || body.status === "draft" ? body.status : existing.status;
  const accessMode =
    body.access_mode && ["link", "auth", "private"].includes(body.access_mode)
      ? body.access_mode
      : existing.access_mode;

  const gradingCfg: GradingConfig = {
    ...DEFAULT_GRADING_CONFIG,
    ...existing.grading_config,
    ...(body.grading_config || {}),
  };

  const mergedOnline: ExamOnlineConfig = {
    ...DEFAULT_EXAM_CONFIG,
    ...existing.config,
    ...(body.config || {}),
    tf_scale_percent: {
      ...DEFAULT_EXAM_CONFIG.tf_scale_percent,
      ...(existing.config?.tf_scale_percent || {}),
      ...(body.config?.tf_scale_percent || {}),
    },
  };
  if (!["classic", "ielts", "focus"].includes(mergedOnline.default_exam_layout)) {
    mergedOnline.default_exam_layout = "classic";
  }
  const rawMaxPlays = Number(mergedOnline.audio_max_plays);
  mergedOnline.audio_max_plays = Number.isFinite(rawMaxPlays)
    ? Math.max(0, Math.min(20, Math.round(rawMaxPlays)))
    : 2;

  // Optional password update
  let updatePw = false;
  let newPwHash: string | null = null;
  if (body.password !== undefined) {
    updatePw = true;
    const trimmed = (body.password || "").trim();
    newPwHash = trimmed ? await hashPassword(trimmed) : null;
    mergedOnline.has_password = Boolean(newPwHash);
  }

  const dslText = body.dsl_text !== undefined ? body.dsl_text : existing.dsl_text || "";
  const mediaManifest = body.media_manifest !== undefined ? body.media_manifest : existing.media_manifest || {};
  const tablesManifest = body.tables_manifest !== undefined ? body.tables_manifest : existing.tables_manifest || {};
  const sourceFileUrl =
    body.source_file_url !== undefined ? body.source_file_url || null : existing.source_file_url ?? null;

  // Optional folder_id update (null/"" moves exam back to root)
  let updateFolder = false;
  let newFolderId: string | null = null;
  if (body.folder_id !== undefined) {
    updateFolder = true;
    const rawFid = (body.folder_id || "").trim();
    if (rawFid) {
      const fRow = db
        .prepare("SELECT id FROM folders WHERE id = ? AND owner_id = ?")
        .get(rawFid, user.id) as { id: string } | undefined;
      if (!fRow) {
        return NextResponse.json({ error: "Không tìm thấy thư mục." }, { status: 404 });
      }
      newFolderId = fRow.id;
    } else {
      newFolderId = null;
    }
  }

  db.prepare("BEGIN").run();
  try {
    let totalQ = existing.total_questions;
    if (Array.isArray(body.groups)) {
      db.prepare("DELETE FROM exam_groups WHERE exam_id = ?").run(existing.id);
      const insertGroup = db.prepare(
        `INSERT INTO exam_groups (id, exam_id, order_index, title, subtitle, passage_text, passage_segments_json, passage_tables_json, transcript, question_type_hint, fixed_order)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      );
      const insertQ = db.prepare(
        `INSERT INTO questions (id, exam_id, group_id, global_index, display_number, cognitive_level, points, type,
                                stem_text, stem_segments_json, stem_tables_json, options_json, sub_items_json,
                                accepted_answers_json, explanation_text, transcript, confidence, warnings_json)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      );
      let gIdx = 0;
      let qGlobal = 0;
      for (const g of body.groups) {
        gIdx += 1;
        const gid = crypto.randomUUID();
        insertGroup.run(
          gid,
          existing.id,
          gIdx,
          g.title || `Nhóm ${gIdx}`,
          g.subtitle || "",
          g.passage_text || "",
          JSON.stringify(g.passage_segments || []),
          JSON.stringify(g.passage_tables || []),
          g.transcript || "",
          g.question_type_hint || null,
          g.fixed_order ? 1 : 0
        );
        for (const q of g.questions || []) {
          qGlobal += 1;
          insertQ.run(
            crypto.randomUUID(),
            existing.id,
            gid,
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
            q.transcript || "",
            typeof q.confidence === "number" ? q.confidence : 1.0,
            JSON.stringify(q.warnings || [])
          );
        }
      }
      totalQ = qGlobal;
    }

    if (updateFolder) {
      db.prepare("UPDATE exams SET folder_id = ?, updated_at = ? WHERE id = ?").run(
        newFolderId,
        now,
        existing.id
      );
    }

    if (Array.isArray(body.classroom_ids)) {
      db.prepare("DELETE FROM exam_classrooms WHERE exam_id = ?").run(existing.id);
      if (body.classroom_ids.length > 0) {
        const ownedRows = db
          .prepare("SELECT id FROM classrooms WHERE owner_id = ?")
          .all(user.id) as { id: string }[];
        const ownedSet = new Set(ownedRows.map((c) => c.id));
        const insLink = db.prepare(
          "INSERT OR IGNORE INTO exam_classrooms (exam_id, classroom_id) VALUES (?, ?)"
        );
        for (const cid of body.classroom_ids) {
          if (typeof cid === "string" && ownedSet.has(cid)) {
            insLink.run(existing.id, cid);
          }
        }
      }
    }

    if (updatePw) {
      db.prepare(
        `UPDATE exams
         SET title = ?, subject = ?, duration_min = ?, status = ?, access_mode = ?,
             grading_config_json = ?, config_json = ?, password_hash = ?, dsl_text = ?,
             media_manifest_json = ?, tables_manifest_json = ?, source_file_url = ?, total_questions = ?, updated_at = ?
         WHERE id = ?`
      ).run(
        title,
        subject,
        durationMin,
        status,
        accessMode,
        JSON.stringify(gradingCfg),
        JSON.stringify(mergedOnline),
        newPwHash,
        dslText,
        JSON.stringify(mediaManifest),
        JSON.stringify(tablesManifest),
        sourceFileUrl,
        totalQ,
        now,
        existing.id
      );
    } else {
      db.prepare(
        `UPDATE exams
         SET title = ?, subject = ?, duration_min = ?, status = ?, access_mode = ?,
             grading_config_json = ?, config_json = ?, dsl_text = ?,
             media_manifest_json = ?, tables_manifest_json = ?, source_file_url = ?, total_questions = ?, updated_at = ?
         WHERE id = ?`
      ).run(
        title,
        subject,
        durationMin,
        status,
        accessMode,
        JSON.stringify(gradingCfg),
        JSON.stringify(mergedOnline),
        dslText,
        JSON.stringify(mediaManifest),
        JSON.stringify(tablesManifest),
        sourceFileUrl,
        totalQ,
        now,
        existing.id
      );
    }

    db.prepare("COMMIT").run();
  } catch (err) {
    db.prepare("ROLLBACK").run();
    console.error("update exam error:", err);
    return NextResponse.json({ error: "Không thể cập nhật đề thi." }, { status: 500 });
  }

  if (existing.status !== "published" && status === "published") {
    const targetClassIds = Array.isArray(body.classroom_ids)
      ? body.classroom_ids
      : existing.classroom_ids || [];
    if (targetClassIds.length > 0) {
      const studentIds = getClassroomStudentUserIds(targetClassIds).filter(
        (uid) => uid !== user.id
      );
      if (studentIds.length > 0) {
        createBulkNotifications(studentIds, {
          type: "exam",
          title: "Đề thi mới được giao",
          body: title,
          link: `/exam/${existing.code}`,
        });
      }
    }
  }

  return NextResponse.json({ exam: loadExamByIdOrCode(existing.id, true) });
}

export async function DELETE(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Vui lòng đăng nhập." }, { status: 401 });
  if (user.role === "student") {
    return NextResponse.json(
      { error: "Tài khoản học sinh không có quyền chỉnh sửa đề thi." },
      { status: 403 }
    );
  }
  const db = getDb();
  const row = db
    .prepare("SELECT id, owner_id FROM exams WHERE id = ? OR LOWER(code) = LOWER(?)")
    .get(id, id) as { id: string; owner_id: string } | undefined;
  if (!row) return NextResponse.json({ error: "Không tìm thấy đề." }, { status: 404 });
  if (row.owner_id !== user.id) return NextResponse.json({ error: "Không có quyền xóa đề này." }, { status: 403 });

  const permanent = new URL(req.url).searchParams.get("permanent") === "1";
  if (permanent) {
    permanentDeleteTrashItem(user.id, "exam", row.id);
    return NextResponse.json({ ok: true, permanent: true });
  }
  softDeleteItem(user.id, "exam", row.id);
  return NextResponse.json({ ok: true, trashed: true });
}
