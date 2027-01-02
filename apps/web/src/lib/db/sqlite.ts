import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import bcrypt from "bcryptjs";

let _db: DatabaseSync | null = null;

export function getDataDir(): string {
  const envDir = process.env.EPIOZOTA_DATA_DIR;
  const dir = envDir ? path.resolve(envDir) : path.resolve(process.cwd(), "..", "..", "data");
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  return dir;
}

export function getUploadsDir(): string {
  const dir = path.join(getDataDir(), "uploads");
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  return dir;
}

export function resetDbForTesting() {
  if (_db) {
    try {
      _db.close();
    } catch {
      // ignore close errors during test teardown
    }
    _db = null;
  }
}

export function getDb(): DatabaseSync {
  if (_db) return _db;
  const dbPath = process.env.DATABASE_PATH
    ? path.resolve(process.env.DATABASE_PATH)
    : path.join(getDataDir(), "epiozota.db");
  const parent = path.dirname(dbPath);
  if (!fs.existsSync(parent)) {
    fs.mkdirSync(parent, { recursive: true });
  }

  const db = new DatabaseSync(dbPath);
  db.exec("PRAGMA journal_mode = WAL;");
  db.exec("PRAGMA foreign_keys = ON;");
  db.exec("PRAGMA busy_timeout = 5000;");
  db.exec("PRAGMA synchronous = NORMAL;");
  db.exec("PRAGMA cache_size = -32000;");
  db.exec("PRAGMA temp_store = MEMORY;");
  initSchema(db);
  runMigrations(db);
  _db = db;
  return db;
}

function initSchema(db: DatabaseSync) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      email TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      display_name TEXT NOT NULL,
      birth_date TEXT,
      gender TEXT,
      phone TEXT,
      school TEXT,
      date_format TEXT NOT NULL DEFAULT 'dd/MM/yyyy',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS folders (
      id TEXT PRIMARY KEY,
      owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS sessions (
      token TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS exams (
      id TEXT PRIMARY KEY,
      code TEXT UNIQUE NOT NULL,
      owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      subject TEXT NOT NULL DEFAULT 'Tổng hợp',
      duration_min INTEGER NOT NULL DEFAULT 50,
      status TEXT NOT NULL DEFAULT 'draft',
      access_mode TEXT NOT NULL DEFAULT 'link',
      grading_config_json TEXT NOT NULL,
      config_json TEXT,
      password_hash TEXT,
      dsl_text TEXT,
      media_manifest_json TEXT,
      tables_manifest_json TEXT,
      source_filename TEXT,
      source_file_url TEXT,
      precheck_json TEXT,
      total_questions INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS exam_groups (
      id TEXT PRIMARY KEY,
      exam_id TEXT NOT NULL REFERENCES exams(id) ON DELETE CASCADE,
      order_index INTEGER NOT NULL,
      title TEXT NOT NULL,
      subtitle TEXT NOT NULL DEFAULT '',
      passage_text TEXT NOT NULL DEFAULT '',
      passage_segments_json TEXT NOT NULL DEFAULT '[]',
      passage_tables_json TEXT NOT NULL DEFAULT '[]',
      question_type_hint TEXT,
      fixed_order INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS questions (
      id TEXT PRIMARY KEY,
      exam_id TEXT NOT NULL REFERENCES exams(id) ON DELETE CASCADE,
      group_id TEXT NOT NULL REFERENCES exam_groups(id) ON DELETE CASCADE,
      global_index INTEGER NOT NULL,
      display_number TEXT NOT NULL,
      cognitive_level TEXT,
      points REAL,
      type TEXT NOT NULL,
      stem_text TEXT NOT NULL DEFAULT '',
      stem_segments_json TEXT NOT NULL DEFAULT '[]',
      stem_tables_json TEXT NOT NULL DEFAULT '[]',
      options_json TEXT NOT NULL DEFAULT '[]',
      sub_items_json TEXT NOT NULL DEFAULT '[]',
      accepted_answers_json TEXT NOT NULL DEFAULT '[]',
      explanation_text TEXT NOT NULL DEFAULT '',
      confidence REAL NOT NULL DEFAULT 1.0,
      warnings_json TEXT NOT NULL DEFAULT '[]'
    );

    CREATE TABLE IF NOT EXISTS exam_attempts (
      id TEXT PRIMARY KEY,
      exam_id TEXT NOT NULL REFERENCES exams(id) ON DELETE CASCADE,
      user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
      participant_name TEXT NOT NULL,
      participant_meta_json TEXT,
      answers_json TEXT NOT NULL DEFAULT '{}',
      score REAL,
      max_score REAL,
      detail_json TEXT,
      seed INTEGER,
      violation_count INTEGER NOT NULL DEFAULT 0,
      violation_log_json TEXT,
      started_at TEXT NOT NULL,
      submitted_at TEXT,
      status TEXT NOT NULL DEFAULT 'in_progress'
    );

    CREATE TABLE IF NOT EXISTS exam_audio_plays (
      exam_id TEXT NOT NULL REFERENCES exams(id) ON DELETE CASCADE,
      actor_key TEXT NOT NULL,
      attempt_seed INTEGER NOT NULL DEFAULT 0,
      audio_id TEXT NOT NULL,
      play_count INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL,
      PRIMARY KEY (exam_id, actor_key, attempt_seed, audio_id)
    );

    CREATE TABLE IF NOT EXISTS question_rubrics (
      id TEXT PRIMARY KEY,
      owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      target_type TEXT NOT NULL,
      target_id TEXT NOT NULL,
      max_points REAL NOT NULL DEFAULT 10,
      criteria_json TEXT NOT NULL DEFAULT '[]',
      notes TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      UNIQUE (owner_id, target_type, target_id)
    );

    CREATE TABLE IF NOT EXISTS ai_grading_drafts (
      id TEXT PRIMARY KEY,
      owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      target_type TEXT NOT NULL,
      target_id TEXT NOT NULL,
      rubric_id TEXT,
      model TEXT NOT NULL DEFAULT '',
      suggested_score REAL NOT NULL DEFAULT 0,
      max_points REAL NOT NULL DEFAULT 10,
      items_json TEXT NOT NULL DEFAULT '[]',
      overall_comment TEXT NOT NULL DEFAULT '',
      transcribed_text TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'pending',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      UNIQUE (owner_id, target_type, target_id)
    );

    CREATE TABLE IF NOT EXISTS ai_response_cache (
      cache_key TEXT PRIMARY KEY,
      kind TEXT NOT NULL,
      model TEXT NOT NULL,
      response_json TEXT NOT NULL,
      prompt_tokens INTEGER NOT NULL DEFAULT 0,
      output_tokens INTEGER NOT NULL DEFAULT 0,
      total_tokens INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS ai_usage_logs (
      id TEXT PRIMARY KEY,
      user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
      kind TEXT NOT NULL,
      model TEXT NOT NULL,
      prompt_tokens INTEGER NOT NULL DEFAULT 0,
      output_tokens INTEGER NOT NULL DEFAULT 0,
      total_tokens INTEGER NOT NULL DEFAULT 0,
      cached INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS classrooms (
      id TEXT PRIMARY KEY,
      owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      grade TEXT NOT NULL DEFAULT '',
      school_year TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS classroom_students (
      id TEXT PRIMARY KEY,
      classroom_id TEXT NOT NULL REFERENCES classrooms(id) ON DELETE CASCADE,
      full_name TEXT NOT NULL,
      student_code TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS exam_classrooms (
      exam_id TEXT NOT NULL REFERENCES exams(id) ON DELETE CASCADE,
      classroom_id TEXT NOT NULL REFERENCES classrooms(id) ON DELETE CASCADE,
      PRIMARY KEY (exam_id, classroom_id)
    );

    CREATE TABLE IF NOT EXISTS student_archives (
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      item_type TEXT NOT NULL,
      item_id TEXT NOT NULL,
      created_at TEXT NOT NULL,
      PRIMARY KEY (user_id, item_type, item_id)
    );

    CREATE TABLE IF NOT EXISTS student_hidden_teachers (
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      teacher_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      created_at TEXT NOT NULL,
      PRIMARY KEY (user_id, teacher_id)
    );

    CREATE TABLE IF NOT EXISTS question_banks (
      id TEXT PRIMARY KEY,
      owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      subject TEXT NOT NULL DEFAULT 'Tổng hợp',
      grade_level TEXT NOT NULL DEFAULT '',
      description TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS bank_questions (
      id TEXT PRIMARY KEY,
      bank_id TEXT NOT NULL REFERENCES question_banks(id) ON DELETE CASCADE,
      owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      topic TEXT NOT NULL DEFAULT 'Chung',
      cognitive_level TEXT NOT NULL DEFAULT 'NB',
      type TEXT NOT NULL DEFAULT 'mcq',
      points REAL,
      stem_text TEXT NOT NULL DEFAULT '',
      stem_segments_json TEXT NOT NULL DEFAULT '[]',
      stem_tables_json TEXT NOT NULL DEFAULT '[]',
      options_json TEXT NOT NULL DEFAULT '[]',
      sub_items_json TEXT NOT NULL DEFAULT '[]',
      accepted_answers_json TEXT NOT NULL DEFAULT '[]',
      explanation_text TEXT NOT NULL DEFAULT '',
      media_manifest_json TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS teacher_invite_codes (
      code TEXT PRIMARY KEY,
      label TEXT NOT NULL DEFAULT '',
      max_uses INTEGER NOT NULL DEFAULT 10,
      used_count INTEGER NOT NULL DEFAULT 0,
      is_active INTEGER NOT NULL DEFAULT 1,
      expires_at TEXT,
      created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS courses (
      id TEXT PRIMARY KEY,
      code TEXT UNIQUE NOT NULL,
      owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      subject TEXT NOT NULL DEFAULT 'Tổng hợp',
      grade_level TEXT NOT NULL DEFAULT '',
      description TEXT NOT NULL DEFAULT '',
      classroom_ids_json TEXT NOT NULL DEFAULT '[]',
      status TEXT NOT NULL DEFAULT 'published',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS course_sections (
      id TEXT PRIMARY KEY,
      course_id TEXT NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
      order_index INTEGER NOT NULL,
      title TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS course_lessons (
      id TEXT PRIMARY KEY,
      course_id TEXT NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
      section_id TEXT NOT NULL REFERENCES course_sections(id) ON DELETE CASCADE,
      order_index INTEGER NOT NULL,
      title TEXT NOT NULL,
      kind TEXT NOT NULL DEFAULT 'text',
      content_text TEXT NOT NULL DEFAULT '',
      resource_url TEXT NOT NULL DEFAULT '',
      linked_exam_id TEXT,
      linked_assignment_id TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS course_enrollments (
      course_id TEXT NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      enrolled_at TEXT NOT NULL,
      PRIMARY KEY (course_id, user_id)
    );

    CREATE TABLE IF NOT EXISTS course_progress (
      course_id TEXT NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
      lesson_id TEXT NOT NULL REFERENCES course_lessons(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      completed_at TEXT NOT NULL,
      PRIMARY KEY (course_id, lesson_id, user_id)
    );

    CREATE TABLE IF NOT EXISTS teacher_groups (
      id TEXT PRIMARY KEY,
      owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      join_code TEXT UNIQUE NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS teacher_group_members (
      group_id TEXT NOT NULL REFERENCES teacher_groups(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      role TEXT NOT NULL DEFAULT 'member',
      joined_at TEXT NOT NULL,
      PRIMARY KEY (group_id, user_id)
    );

    CREATE TABLE IF NOT EXISTS teacher_group_items (
      id TEXT PRIMARY KEY,
      group_id TEXT NOT NULL REFERENCES teacher_groups(id) ON DELETE CASCADE,
      item_type TEXT NOT NULL,
      item_id TEXT NOT NULL,
      shared_by TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      shared_at TEXT NOT NULL,
      UNIQUE(group_id, item_type, item_id)
    );

    CREATE TABLE IF NOT EXISTS assignments (
      id TEXT PRIMARY KEY,
      code TEXT UNIQUE NOT NULL,
      owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      grade_level TEXT NOT NULL DEFAULT '',
      subject TEXT NOT NULL DEFAULT 'Tổng hợp',
      description TEXT NOT NULL DEFAULT '',
      attachments_json TEXT NOT NULL DEFAULT '[]',
      classroom_ids_json TEXT NOT NULL DEFAULT '[]',
      open_at TEXT,
      due_at TEXT,
      show_result INTEGER NOT NULL DEFAULT 1,
      require_login INTEGER NOT NULL DEFAULT 0,
      allow_resubmit INTEGER NOT NULL DEFAULT 1,
      status TEXT NOT NULL DEFAULT 'published',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS assignment_submissions (
      id TEXT PRIMARY KEY,
      assignment_id TEXT NOT NULL REFERENCES assignments(id) ON DELETE CASCADE,
      user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
      student_name TEXT NOT NULL,
      student_class TEXT NOT NULL DEFAULT '',
      content_text TEXT NOT NULL DEFAULT '',
      attachments_json TEXT NOT NULL DEFAULT '[]',
      score REAL,
      max_score REAL NOT NULL DEFAULT 10,
      teacher_comment TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'submitted',
      submitted_at TEXT NOT NULL,
      graded_at TEXT
    );

    CREATE TABLE IF NOT EXISTS notifications (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      type TEXT NOT NULL DEFAULT 'info',
      title TEXT NOT NULL,
      body TEXT NOT NULL DEFAULT '',
      link TEXT NOT NULL DEFAULT '',
      is_read INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS user_ai_settings (
      user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      encrypted_api_key TEXT NOT NULL,
      key_hint TEXT NOT NULL DEFAULT '',
      selected_model TEXT NOT NULL DEFAULT '',
      default_lowest_model TEXT NOT NULL DEFAULT '',
      available_models_json TEXT NOT NULL DEFAULT '[]',
      is_valid INTEGER NOT NULL DEFAULT 0,
      last_scanned_at TEXT,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS admin_audit_logs (
      id TEXT PRIMARY KEY,
      admin_id TEXT REFERENCES users(id) ON DELETE SET NULL,
      admin_email TEXT NOT NULL DEFAULT '',
      action TEXT NOT NULL,
      target_type TEXT NOT NULL,
      target_id TEXT NOT NULL DEFAULT '',
      target_label TEXT NOT NULL DEFAULT '',
      details_json TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS system_settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updated_by TEXT REFERENCES users(id) ON DELETE SET NULL,
      updated_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_exams_owner ON exams(owner_id);
    CREATE INDEX IF NOT EXISTS idx_exams_code ON exams(code);
    CREATE INDEX IF NOT EXISTS idx_groups_exam ON exam_groups(exam_id);
    CREATE INDEX IF NOT EXISTS idx_questions_exam ON questions(exam_id);
    CREATE TABLE IF NOT EXISTS exam_activity_logs (
      id TEXT PRIMARY KEY,
      exam_id TEXT NOT NULL REFERENCES exams(id) ON DELETE CASCADE,
      actor_id TEXT,
      actor_name TEXT NOT NULL,
      action TEXT NOT NULL,
      detail_json TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_exam_activity_exam ON exam_activity_logs(exam_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_attempts_exam ON exam_attempts(exam_id);
    CREATE INDEX IF NOT EXISTS idx_attempts_user ON exam_attempts(user_id);
    CREATE INDEX IF NOT EXISTS idx_classrooms_owner ON classrooms(owner_id);
    CREATE INDEX IF NOT EXISTS idx_students_class ON classroom_students(classroom_id);
    CREATE INDEX IF NOT EXISTS idx_assignments_owner ON assignments(owner_id);
    CREATE INDEX IF NOT EXISTS idx_assignments_code ON assignments(code);
    CREATE INDEX IF NOT EXISTS idx_asub_assignment ON assignment_submissions(assignment_id);
    CREATE INDEX IF NOT EXISTS idx_asub_user ON assignment_submissions(user_id);
    CREATE INDEX IF NOT EXISTS idx_exam_classrooms_class ON exam_classrooms(classroom_id);
    CREATE INDEX IF NOT EXISTS idx_qbanks_owner ON question_banks(owner_id);
    CREATE INDEX IF NOT EXISTS idx_bq_bank ON bank_questions(bank_id);
    CREATE INDEX IF NOT EXISTS idx_bq_owner ON bank_questions(owner_id);
    CREATE INDEX IF NOT EXISTS idx_courses_owner ON courses(owner_id);
    CREATE INDEX IF NOT EXISTS idx_csec_course ON course_sections(course_id);
    CREATE INDEX IF NOT EXISTS idx_cles_section ON course_lessons(section_id);
    CREATE INDEX IF NOT EXISTS idx_cprog_user ON course_progress(user_id);
    CREATE INDEX IF NOT EXISTS idx_tgroups_owner ON teacher_groups(owner_id);
    CREATE INDEX IF NOT EXISTS idx_tgm_user ON teacher_group_members(user_id);
    CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(user_id, is_read, created_at);
    CREATE INDEX IF NOT EXISTS idx_audit_created ON admin_audit_logs(created_at DESC);
  `);
}

function addColumnIfMissing(db: DatabaseSync, table: string, col: string, defSql: string) {
  const cols = db.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[];
  if (!cols.some((c) => c.name === col)) {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${col} ${defSql};`);
  }
}

function runMigrations(db: DatabaseSync) {
  addColumnIfMissing(db, "users", "birth_date", "TEXT");
  addColumnIfMissing(db, "users", "gender", "TEXT");
  addColumnIfMissing(db, "users", "phone", "TEXT");
  addColumnIfMissing(db, "users", "school", "TEXT");
  addColumnIfMissing(db, "users", "date_format", "TEXT NOT NULL DEFAULT 'dd/MM/yyyy'");
  addColumnIfMissing(db, "users", "provider", "TEXT NOT NULL DEFAULT 'local'");
  addColumnIfMissing(db, "users", "provider_account_id", "TEXT");
  addColumnIfMissing(db, "users", "avatar_url", "TEXT");
  addColumnIfMissing(db, "users", "role", "TEXT NOT NULL DEFAULT 'teacher'");
  addColumnIfMissing(db, "users", "can_teach", "INTEGER NOT NULL DEFAULT 0");
  addColumnIfMissing(db, "users", "is_admin", "INTEGER NOT NULL DEFAULT 0");
  addColumnIfMissing(db, "users", "used_invite_code", "TEXT");
  addColumnIfMissing(db, "users", "banned_until", "TEXT");
  addColumnIfMissing(db, "users", "ban_reason", "TEXT");
  addColumnIfMissing(db, "users", "deleted_at", "TEXT");
  addColumnIfMissing(db, "users", "purge_after", "TEXT");
  addColumnIfMissing(db, "users", "deleted_by", "TEXT");
  addColumnIfMissing(db, "users", "delete_reason", "TEXT");
  addColumnIfMissing(db, "users", "ui_preferences_json", "TEXT");
  db.exec("CREATE INDEX IF NOT EXISTS idx_users_deleted ON users(deleted_at, purge_after);");
  db.exec("UPDATE users SET can_teach = 1 WHERE role = 'teacher' AND can_teach = 0;");

  // Seed unique default admin account
  const adminEmail = (process.env.DEFAULT_ADMIN_EMAIL || "admin@admin.com")
    .trim()
    .toLowerCase();
  const adminPass = process.env.DEFAULT_ADMIN_PASSWORD || "@dmin09Jan";
  const existingAdmin = db
    .prepare("SELECT id FROM users WHERE lower(email) = ?")
    .get(adminEmail) as { id: string } | undefined;
  if (!existingAdmin) {
    const hash = bcrypt.hashSync(adminPass, 10);
    db.prepare(
      `INSERT INTO users (id, email, password_hash, display_name, role, can_teach, is_admin, provider, created_at)
       VALUES (?, ?, ?, 'Administrator', 'teacher', 1, 1, 'local', ?)`
    ).run(crypto.randomUUID(), adminEmail, hash, new Date().toISOString());
  } else {
    db.prepare("UPDATE users SET is_admin = 1, can_teach = 1 WHERE id = ?").run(
      existingAdmin.id
    );
  }

  // Seed default invite code only when table is empty
  const codeCount = db
    .prepare("SELECT COUNT(*) AS c FROM teacher_invite_codes")
    .get() as { c: number };
  if (codeCount.c === 0) {
    const defaultCode = (process.env.TEACHER_INVITE_CODE || "EPI27").trim().toUpperCase();
    db.prepare(
      `INSERT OR IGNORE INTO teacher_invite_codes (code, label, max_uses, used_count, is_active, expires_at, created_by, created_at)
       VALUES (?, 'Mã mặc định hệ thống', 0, 0, 1, NULL, ?, ?)`
    ).run(defaultCode, existingAdmin?.id || null, new Date().toISOString());
  }

  addColumnIfMissing(db, "exams", "folder_id", "TEXT");
  addColumnIfMissing(db, "exams", "config_json", "TEXT");
  addColumnIfMissing(db, "exams", "password_hash", "TEXT");
  addColumnIfMissing(db, "exams", "dsl_text", "TEXT");
  addColumnIfMissing(db, "exams", "media_manifest_json", "TEXT");
  addColumnIfMissing(db, "exams", "tables_manifest_json", "TEXT");
  addColumnIfMissing(db, "exams", "source_file_url", "TEXT");
  addColumnIfMissing(db, "exams", "deleted_at", "TEXT");
  addColumnIfMissing(db, "assignments", "deleted_at", "TEXT");
  addColumnIfMissing(db, "classrooms", "deleted_at", "TEXT");
  db.exec("CREATE INDEX IF NOT EXISTS idx_exams_owner_deleted ON exams(owner_id, deleted_at);");
  db.exec("CREATE INDEX IF NOT EXISTS idx_assignments_owner_deleted ON assignments(owner_id, deleted_at);");
  db.exec("CREATE INDEX IF NOT EXISTS idx_classrooms_owner_deleted ON classrooms(owner_id, deleted_at);");

  addColumnIfMissing(db, "exam_groups", "fixed_order", "INTEGER NOT NULL DEFAULT 0");
  addColumnIfMissing(db, "exam_groups", "transcript", "TEXT NOT NULL DEFAULT ''");
  addColumnIfMissing(db, "questions", "transcript", "TEXT NOT NULL DEFAULT ''");

  addColumnIfMissing(db, "exam_attempts", "participant_meta_json", "TEXT");
  addColumnIfMissing(db, "exam_attempts", "seed", "INTEGER");
  addColumnIfMissing(db, "exam_attempts", "violation_count", "INTEGER NOT NULL DEFAULT 0");
  addColumnIfMissing(db, "exam_attempts", "violation_log_json", "TEXT");
  addColumnIfMissing(db, "exam_attempts", "teacher_comment", "TEXT");
  addColumnIfMissing(db, "exam_attempts", "graded_at", "TEXT");
  addColumnIfMissing(db, "exam_attempts", "guest_token", "TEXT");
  db.exec("CREATE INDEX IF NOT EXISTS idx_attempts_guest ON exam_attempts(exam_id, guest_token);");

  addColumnIfMissing(db, "classrooms", "join_code", "TEXT");
  addColumnIfMissing(
    db,
    "classroom_students",
    "user_id",
    "TEXT REFERENCES users(id) ON DELETE SET NULL"
  );
  db.exec("CREATE INDEX IF NOT EXISTS idx_students_user ON classroom_students(user_id);");
  db.exec(
    "CREATE UNIQUE INDEX IF NOT EXISTS idx_classrooms_join_code ON classrooms(join_code) WHERE join_code IS NOT NULL;"
  );

  const missingCodeClasses = db
    .prepare("SELECT id FROM classrooms WHERE join_code IS NULL OR join_code = ''")
    .all() as { id: string }[];
  for (const row of missingCodeClasses) {
    let code = generateJoinCode();
    for (let i = 0; i < 10; i++) {
      const exists = db
        .prepare("SELECT id FROM classrooms WHERE UPPER(join_code) = UPPER(?)")
        .get(code);
      if (!exists) break;
      code = generateJoinCode();
    }
    db.prepare("UPDATE classrooms SET join_code = ? WHERE id = ?").run(code, row.id);
  }

  // Composite indexes for hot queries (early Phase 7.0 optimization)
  db.exec(`
    CREATE INDEX IF NOT EXISTS idx_attempts_exam_status_sub ON exam_attempts(exam_id, status, submitted_at DESC);
    CREATE INDEX IF NOT EXISTS idx_attempts_user_status ON exam_attempts(user_id, status, submitted_at DESC);
    CREATE INDEX IF NOT EXISTS idx_exams_owner_updated ON exams(owner_id, updated_at DESC);
    CREATE INDEX IF NOT EXISTS idx_questions_exam_order ON questions(exam_id, global_index ASC);
    CREATE INDEX IF NOT EXISTS idx_groups_exam_order ON exam_groups(exam_id, order_index ASC);
    CREATE INDEX IF NOT EXISTS idx_sub_assign_status ON assignment_submissions(assignment_id, status, submitted_at DESC);
    CREATE INDEX IF NOT EXISTS idx_notif_user_read ON notifications(user_id, is_read, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_class_students_cid ON classroom_students(classroom_id);
    CREATE INDEX IF NOT EXISTS idx_rubrics_target ON question_rubrics(owner_id, target_type, target_id);
    CREATE INDEX IF NOT EXISTS idx_ai_drafts_target ON ai_grading_drafts(owner_id, target_type, target_id);
    CREATE INDEX IF NOT EXISTS idx_ai_cache_created ON ai_response_cache(created_at DESC);
  `);
}

export function generateJoinCode(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code = "";
  for (let i = 0; i < 6; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return code;
}

export function generateExamCode(): string {
  const chars = "abcdefghijklmnopqrstuvwxyz0123456789";
  let code = "";
  for (let i = 0; i < 6; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return code;
}
