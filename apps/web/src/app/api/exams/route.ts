import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/session";
import { generateExamCode, getDb } from "@/lib/db/sqlite";
import { parseDslToGroups, serializeGroupsToDsl } from "@/lib/exam/dsl";
import {
  DEFAULT_EXAM_CONFIG,
  DEFAULT_GRADING_CONFIG,
  type ExamOnlineConfig,
  type GradingConfig,
  type GroupDTO,
  type RichTable,
} from "@/lib/types";

export async function GET(req: Request) {
  const user = await getCurrentUser();
  const db = getDb();
  const url = new URL(req.url);
  const scope = url.searchParams.get("scope") || "mine";

  if (scope === "mine") {
    if (!user) return NextResponse.json({ exams: [] });
    const rows = db
      .prepare(
        `SELECT e.id, e.code, e.owner_id, e.title, e.subject, e.duration_min, e.status,
                e.access_mode, e.total_questions, e.folder_id, e.created_at, e.updated_at, e.source_filename,
                u.display_name AS owner_name,
                (SELECT COUNT(*) FROM exam_attempts a WHERE a.exam_id = e.id AND a.status = 'submitted') AS attempt_count
         FROM exams e
         LEFT JOIN users u ON u.id = e.owner_id
         WHERE e.owner_id = ? AND e.deleted_at IS NULL
         ORDER BY e.updated_at DESC
         LIMIT 200`
      )
      .all(user.id);
    return NextResponse.json({ exams: rows });
  }

  const rows = db
    .prepare(
      `SELECT e.id, e.code, e.owner_id, e.title, e.subject, e.duration_min, e.status,
              e.access_mode, e.total_questions, e.created_at, e.updated_at,
              u.display_name AS owner_name,
              (SELECT COUNT(*) FROM exam_attempts a WHERE a.exam_id = e.id AND a.status = 'submitted') AS attempt_count
       FROM exams e
       LEFT JOIN users u ON u.id = e.owner_id
       WHERE e.status = 'published' AND e.access_mode != 'private' AND e.deleted_at IS NULL
       ORDER BY e.updated_at DESC
       LIMIT 50`
    )
    .all();
  return NextResponse.json({ exams: rows });
}

interface SaveExamBody {
  title: string;
  subject?: string;
  duration_min?: number;
  status?: "draft" | "published";
  access_mode?: "link" | "auth" | "private";
  grading_config?: Partial<GradingConfig>;
  config?: Partial<ExamOnlineConfig>;
  dsl_text?: string;
  media_manifest?: Record<string, string>;
  tables_manifest?: Record<string, RichTable>;
  source_filename?: string | null;
  source_file_url?: string | null;
  precheck?: unknown;
  groups: GroupDTO[];
}

export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Vui lòng đăng nhập để lưu đề thi." }, { status: 401 });
  }
  if (user.role === "student") {
    return NextResponse.json(
      { error: "Tài khoản học sinh không có quyền tạo đề thi." },
      { status: 403 }
    );
  }

  try {
    const body = (await req.json()) as SaveExamBody;
    const title = (body.title || "").trim() || "Đề thi chưa đặt tên";
    const subject = (body.subject || "").trim() || "Tổng hợp";
    const durationMin = Math.max(0, Math.min(300, Number(body.duration_min ?? 50)));
    const status = body.status === "published" ? "published" : "draft";
    const accessMode = ["link", "auth", "private"].includes(body.access_mode || "")
      ? body.access_mode!
      : "link";
    const gradingCfg: GradingConfig = { ...DEFAULT_GRADING_CONFIG, ...(body.grading_config || {}) };
    const onlineCfg: ExamOnlineConfig = {
      ...DEFAULT_EXAM_CONFIG,
      ...(body.config || {}),
      tf_scale_percent: {
        ...DEFAULT_EXAM_CONFIG.tf_scale_percent,
        ...(body.config?.tf_scale_percent || {}),
      },
    };

    let groups = Array.isArray(body.groups) ? body.groups : [];
    const mediaManifest: Record<string, string> = { ...(body.media_manifest || {}) };
    let dslText = body.dsl_text || "";
    let tablesManifest: Record<string, RichTable> = body.tables_manifest || {};

    // Ensure creating a visual/template exam from DSL immediately populates groups & question count
    if (groups.length === 0 && dslText.trim()) {
      groups = parseDslToGroups(dslText, mediaManifest, tablesManifest);
    }

    const totalQuestions = groups.reduce((acc, g) => acc + (g.questions?.length || 0), 0);

    // Ensure media manifest & tables manifest + DSL are populated immediately
    for (const g of groups) {
      for (const s of g.passage_segments || []) {
        if (s.kind === "image" && s.image_id && s.image_url) mediaManifest[s.image_id] = s.image_url;
        if (s.kind === "audio" && s.audio_id && s.audio_url) mediaManifest[s.audio_id] = s.audio_url;
      }
      for (const q of g.questions || []) {
        for (const s of q.stem_segments || []) {
          if (s.kind === "image" && s.image_id && s.image_url) mediaManifest[s.image_id] = s.image_url;
          if (s.kind === "audio" && s.audio_id && s.audio_url) mediaManifest[s.audio_id] = s.audio_url;
        }
        for (const o of q.options || []) {
          for (const s of o.segments || []) {
            if (s.kind === "image" && s.image_id && s.image_url) mediaManifest[s.image_id] = s.image_url;
          }
        }
        for (const si of q.sub_items || []) {
          for (const s of si.segments || []) {
            if (s.kind === "image" && s.image_id && s.image_url) mediaManifest[s.image_id] = s.image_url;
          }
        }
      }
    }

    if (!dslText && groups.length > 0) {
      const built = serializeGroupsToDsl(groups, tablesManifest);
      dslText = built.dsl;
      tablesManifest = built.tablesManifest;
    }

    const db = getDb();
    const examId = crypto.randomUUID();
    let code = generateExamCode();
    while (db.prepare("SELECT id FROM exams WHERE code = ?").get(code)) {
      code = generateExamCode();
    }

    const now = new Date().toISOString();

    db.prepare("BEGIN").run();
    try {
      db.prepare(
        `INSERT INTO exams (id, code, owner_id, title, subject, duration_min, status, access_mode,
                            grading_config_json, config_json, dsl_text, media_manifest_json, tables_manifest_json,
                            source_filename, source_file_url, precheck_json, total_questions, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        examId,
        code,
        user.id,
        title,
        subject,
        durationMin,
        status,
        accessMode,
        JSON.stringify(gradingCfg),
        JSON.stringify(onlineCfg),
        dslText,
        JSON.stringify(mediaManifest),
        JSON.stringify(tablesManifest),
        body.source_filename || null,
        body.source_file_url || null,
        body.precheck ? JSON.stringify(body.precheck) : null,
        totalQuestions,
        now,
        now
      );

      let gIdx = 0;
      let qGlobal = 0;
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

      for (const g of groups) {
        gIdx += 1;
        const gid = crypto.randomUUID();
        insertGroup.run(
          gid,
          examId,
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
            examId,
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
      db.prepare("COMMIT").run();
    } catch (inner) {
      db.prepare("ROLLBACK").run();
      throw inner;
    }

    return NextResponse.json({ id: examId, code, total_questions: totalQuestions }, { status: 201 });
  } catch (err) {
    console.error("create exam error:", err);
    return NextResponse.json({ error: "Không thể lưu đề thi." }, { status: 500 });
  }
}
