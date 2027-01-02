export interface ContentSegment {
  kind: "text" | "math" | "image" | "tab" | "br";
  text?: string;
  latex?: string;
  image_id?: string | null;
  image_url?: string | null;
  is_ole?: boolean;
  ole_prog_id?: string | null;
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  highlight?: string | null;
  color?: string | null;
  shading?: string | null;
  superscript?: boolean;
  subscript?: boolean;
}

export interface RichTableCell {
  text: string;
  segments?: ContentSegment[];
  colspan?: number;
  rowspan?: number;
}

export interface RichTable {
  table_id?: string | null;
  rows: RichTableCell[][];
}

export interface ExamOption {
  key: string;
  text: string;
  segments?: ContentSegment[];
  is_correct: boolean;
  marker_reason?: string | null;
}

export interface ExamSubItem {
  key: string;
  text: string;
  segments?: ContentSegment[];
  answer: boolean | null;
  marker_reason?: string | null;
}

export type QuestionType = "mcq" | "true_false" | "short_answer" | "essay";

export interface QuestionDTO {
  id: string;
  exam_id?: string;
  group_id?: string;
  global_index: number;
  display_number: string;
  cognitive_level?: string | null;
  points?: number | null;
  type: QuestionType;
  stem_text: string;
  stem_segments: ContentSegment[];
  stem_tables: RichTable[];
  options: ExamOption[];
  sub_items: ExamSubItem[];
  accepted_answers: string[];
  explanation_text: string;
  confidence: number;
  warnings: string[];
}

export interface GroupDTO {
  id: string;
  order_index?: number;
  title: string;
  subtitle: string;
  passage_text: string;
  passage_segments: ContentSegment[];
  passage_tables: RichTable[];
  question_type_hint?: string | null;
  fixed_order?: boolean;
  questions: QuestionDTO[];
}

export interface PrecheckIssue {
  severity: "info" | "warning" | "error";
  code: string;
  message: string;
  suggestion: string;
  question_ids: string[];
}

export interface MediaAsset {
  image_id: string;
  filename: string;
  ext: string;
  mime_type: string;
  rel_path: string;
  url?: string;
  is_vector_legacy: boolean;
  ole_prog_id?: string | null;
  needs_conversion: boolean;
}

export interface GradingConfig {
  mcq_points: number;
  tf_mode: "vn_2025" | "proportional";
  tf_scale: { 1: number; 2: number; 3: number; 4: number };
  short_answer_points: number;
}

export const DEFAULT_GRADING_CONFIG: GradingConfig = {
  mcq_points: 0.25,
  tf_mode: "vn_2025",
  tf_scale: { 1: 0.1, 2: 0.25, 3: 0.5, 4: 1.0 },
  short_answer_points: 0.5,
};

export interface ExamOnlineConfig {
  mode: "exam" | "practice";
  grade_level: string;
  purpose: string;
  open_at: string | null;
  close_at: string | null;
  lab_mode: boolean; // auto logout after submit
  max_attempts: number; // 0 = unlimited
  has_password: boolean;
  anti_cheat_tab_switch: boolean;
  require_student_info: boolean;
  shuffle_questions: boolean;
  shuffle_options: boolean;
  shuffle_groups_mode: "none" | "all";
  hide_group_titles: boolean;
  reset_numbering_per_group: boolean;
  input_keyboards: ("basic" | "math_fx" | "rich_text")[];
  tf_scale_percent: { 1: number; 2: number; 3: number; 4: number };
  show_score_policy: "never" | "after_submit" | "after_close";
  show_answer_policy: "never" | "after_submit" | "after_close" | "min_score";
  min_score_to_show_answer: number;
  hide_answer_for_wrong: boolean;
  hide_attempt_count: boolean;
  hide_leaderboard: boolean;
  header_note: string;
  pre_exam_notice: string;
}

export const DEFAULT_EXAM_CONFIG: ExamOnlineConfig = {
  mode: "exam",
  grade_level: "Khối 12",
  purpose: "Ôn tập theo chương bài",
  open_at: null,
  close_at: null,
  lab_mode: false,
  max_attempts: 0,
  has_password: false,
  anti_cheat_tab_switch: false,
  require_student_info: false,
  shuffle_questions: false,
  shuffle_options: false,
  shuffle_groups_mode: "none",
  hide_group_titles: false,
  reset_numbering_per_group: false,
  input_keyboards: ["basic"],
  tf_scale_percent: { 1: 10, 2: 25, 3: 50, 4: 100 },
  show_score_policy: "after_submit",
  show_answer_policy: "after_submit",
  min_score_to_show_answer: 0,
  hide_answer_for_wrong: false,
  hide_attempt_count: false,
  hide_leaderboard: false,
  header_note: "",
  pre_exam_notice: "",
};

export interface ExamDTO {
  id: string;
  code: string;
  owner_id: string;
  owner_name?: string;
  title: string;
  subject: string;
  duration_min: number;
  status: "draft" | "published";
  access_mode: "link" | "auth" | "private";
  grading_config: GradingConfig;
  config: ExamOnlineConfig;
  source_filename?: string | null;
  dsl_text?: string;
  media_manifest?: Record<string, string>; // image_id -> url
  tables_manifest?: Record<string, RichTable>;
  precheck?: {
    detected_answer_mode?: string;
    has_het_marker?: boolean;
    has_answer_section?: boolean;
    skipped_preamble_blocks?: number;
    table_stats?: Record<string, number>;
    ole_summary?: Record<string, number>;
    issues?: PrecheckIssue[];
    guidance?: string[];
    media?: MediaAsset[];
    overall_confidence?: number;
  } | null;
  total_questions: number;
  attempt_count?: number;
  created_at: string;
  updated_at: string;
  groups: GroupDTO[];
}

export interface UserDTO {
  id: string;
  email: string;
  display_name: string;
  role?: "teacher" | "student";
  avatar_url?: string | null;
  provider?: string;
  created_at: string;
}

export interface AttemptAnswerMap {
  [questionId: string]:
    | { type: "mcq"; choice: string | null }
    | { type: "true_false"; choices: Record<string, boolean | null> }
    | { type: "short_answer"; value: string }
    | { type: "essay"; value: string };
}

export interface ViolationLogEntry {
  at: string;
  reason: string;
}
