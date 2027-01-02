import { getDb } from "../db/sqlite";
import { serializeGroupsToDsl } from "./dsl";
import type {
  ExamDTO,
  ExamOnlineConfig,
  ExamOption,
  ExamSubItem,
  GradingConfig,
  GroupDTO,
  QuestionDTO,
  RichTable,
} from "../types";
import { DEFAULT_EXAM_CONFIG, DEFAULT_GRADING_CONFIG } from "../types";

export function loadExamByIdOrCode(idOrCode: string, includeAnswers: boolean): ExamDTO | null {
  const db = getDb();
  const row = db
    .prepare(
      `SELECT e.*, u.display_name AS owner_name,
              (SELECT COUNT(*) FROM exam_attempts a WHERE a.exam_id = e.id AND a.status = 'submitted') AS attempt_count
       FROM exams e
       LEFT JOIN users u ON u.id = e.owner_id
       WHERE (e.id = ? OR LOWER(e.code) = LOWER(?)) AND e.deleted_at IS NULL`
    )
    .get(idOrCode, idOrCode) as Record<string, unknown> | undefined;

  if (!row) return null;

  const groupRows = db
    .prepare("SELECT * FROM exam_groups WHERE exam_id = ? ORDER BY order_index ASC")
    .all(row.id as string) as Record<string, unknown>[];

  const questionRows = db
    .prepare("SELECT * FROM questions WHERE exam_id = ? ORDER BY global_index ASC")
    .all(row.id as string) as Record<string, unknown>[];

  const qByGroup = new Map<string, QuestionDTO[]>();
  for (const qr of questionRows) {
    const rawOpts = safeJson<ExamOption[]>(qr.options_json as string, []);
    const rawSubs = safeJson<ExamSubItem[]>(qr.sub_items_json as string, []);
    const rawAcc = safeJson<string[]>(qr.accepted_answers_json as string, []);

    const q: QuestionDTO = {
      id: qr.id as string,
      exam_id: qr.exam_id as string,
      group_id: qr.group_id as string,
      global_index: qr.global_index as number,
      display_number: qr.display_number as string,
      cognitive_level: qr.cognitive_level as string | null,
      points: qr.points as number | null,
      type: qr.type as QuestionDTO["type"],
      stem_text: qr.stem_text as string,
      stem_segments: safeJson(qr.stem_segments_json as string, []),
      stem_tables: safeJson(qr.stem_tables_json as string, []),
      options: includeAnswers
        ? rawOpts
        : rawOpts.map((o) => ({ ...o, is_correct: false, marker_reason: null })),
      sub_items: includeAnswers
        ? rawSubs
        : rawSubs.map((s) => ({ ...s, answer: null, marker_reason: null })),
      accepted_answers: includeAnswers ? rawAcc : [],
      explanation_text: includeAnswers ? (qr.explanation_text as string) : "",
      transcript: includeAnswers ? String(qr.transcript || "") : "",
      confidence: qr.confidence as number,
      warnings: safeJson(qr.warnings_json as string, []),
    };
    const arr = qByGroup.get(qr.group_id as string) ?? [];
    arr.push(q);
    qByGroup.set(qr.group_id as string, arr);
  }

  const groups: GroupDTO[] = groupRows.map((gr) => ({
    id: gr.id as string,
    order_index: gr.order_index as number,
    title: gr.title as string,
    subtitle: gr.subtitle as string,
    passage_text: gr.passage_text as string,
    passage_segments: safeJson(gr.passage_segments_json as string, []),
    passage_tables: safeJson(gr.passage_tables_json as string, []),
    transcript: includeAnswers ? String(gr.transcript || "") : "",
    question_type_hint: gr.question_type_hint as string | null,
    fixed_order: Boolean(gr.fixed_order),
    questions: qByGroup.get(gr.id as string) ?? [],
  }));

  const cfg = safeJson<GradingConfig>(row.grading_config_json as string, DEFAULT_GRADING_CONFIG);
  const rawOnline = safeJson<Partial<ExamOnlineConfig>>(row.config_json as string, {});
  const onlineCfg: ExamOnlineConfig = {
    ...DEFAULT_EXAM_CONFIG,
    ...rawOnline,
    has_password: Boolean(row.password_hash),
    tf_scale_percent: {
      ...DEFAULT_EXAM_CONFIG.tf_scale_percent,
      ...(rawOnline.tf_scale_percent || {}),
    },
  };

  const mediaManifest = safeJson<Record<string, string>>(row.media_manifest_json as string, {});
  const tablesManifest = safeJson<Record<string, RichTable>>(row.tables_manifest_json as string, {});

  // Auto-generate DSL for legacy exams created before DSL column existed
  let dslText = (row.dsl_text as string) || "";
  if (includeAnswers && !dslText && groups.length > 0) {
    const built = serializeGroupsToDsl(groups, tablesManifest);
    dslText = built.dsl;
    Object.assign(tablesManifest, built.tablesManifest);
  }

  // Ensure media manifest includes any image/audio URLs present in segments
  if (Object.keys(mediaManifest).length === 0) {
    for (const g of groups) {
      for (const s of g.passage_segments || []) {
        if (s.kind === "image" && s.image_id && s.image_url) mediaManifest[s.image_id] = s.image_url;
        if (s.kind === "audio" && s.audio_id && s.audio_url) mediaManifest[s.audio_id] = s.audio_url;
      }
      for (const q of g.questions) {
        for (const s of q.stem_segments || []) {
          if (s.kind === "image" && s.image_id && s.image_url) mediaManifest[s.image_id] = s.image_url;
          if (s.kind === "audio" && s.audio_id && s.audio_url) mediaManifest[s.audio_id] = s.audio_url;
        }
        for (const o of q.options) {
          for (const s of o.segments || []) {
            if (s.kind === "image" && s.image_id && s.image_url) mediaManifest[s.image_id] = s.image_url;
          }
        }
        for (const si of q.sub_items) {
          for (const s of si.segments || []) {
            if (s.kind === "image" && s.image_id && s.image_url) mediaManifest[s.image_id] = s.image_url;
          }
        }
      }
    }
  }

  const classRows = db
    .prepare("SELECT classroom_id FROM exam_classrooms WHERE exam_id = ?")
    .all(row.id as string) as { classroom_id: string }[];

  return {
    id: row.id as string,
    code: row.code as string,
    owner_id: row.owner_id as string,
    owner_name: (row.owner_name as string) || "Người dùng",
    title: row.title as string,
    subject: row.subject as string,
    duration_min: row.duration_min as number,
    status: row.status as "draft" | "published",
    access_mode: row.access_mode as "link" | "auth" | "private",
    grading_config: { ...DEFAULT_GRADING_CONFIG, ...cfg },
    config: onlineCfg,
    source_filename: row.source_filename as string | null,
    source_file_url: (row.source_file_url as string | null) || null,
    dsl_text: includeAnswers ? dslText : undefined,
    media_manifest: includeAnswers ? mediaManifest : undefined,
    tables_manifest: includeAnswers ? tablesManifest : undefined,
    precheck: row.precheck_json ? safeJson(row.precheck_json as string, null) : null,
    total_questions: row.total_questions as number,
    attempt_count: (row.attempt_count as number) ?? 0,
    classroom_ids: classRows.map((c) => c.classroom_id),
    created_at: row.created_at as string,
    updated_at: row.updated_at as string,
    groups,
  };
}

export function isUserInAnyClassroom(
  userId: string,
  displayName: string,
  classroomIds: string[]
): boolean {
  if (classroomIds.length === 0) return true;
  const db = getDb();
  const placeholders = classroomIds.map(() => "?").join(",");
  const row = db
    .prepare(
      `SELECT 1 FROM classroom_students
       WHERE classroom_id IN (${placeholders})
         AND (user_id = ? OR (user_id IS NULL AND lower(full_name) = lower(?)))
       LIMIT 1`
    )
    .get(...classroomIds, userId, (displayName || "").trim());
  return Boolean(row);
}

export function getExamPasswordHash(idOrCode: string): string | null {
  const db = getDb();
  const row = db
    .prepare("SELECT password_hash FROM exams WHERE id = ? OR LOWER(code) = LOWER(?)")
    .get(idOrCode, idOrCode) as { password_hash?: string | null } | undefined;
  return row?.password_hash || null;
}

function safeJson<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function getParserBaseUrl(): string {
  return (process.env.PARSER_SERVICE_URL || "http://127.0.0.1:8001").replace(/\/$/, "");
}
