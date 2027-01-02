import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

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

    CREATE INDEX IF NOT EXISTS idx_exams_owner ON exams(owner_id);
    CREATE INDEX IF NOT EXISTS idx_exams_code ON exams(code);
    CREATE INDEX IF NOT EXISTS idx_groups_exam ON exam_groups(exam_id);
    CREATE INDEX IF NOT EXISTS idx_questions_exam ON questions(exam_id);
    CREATE INDEX IF NOT EXISTS idx_attempts_exam ON exam_attempts(exam_id);
    CREATE INDEX IF NOT EXISTS idx_attempts_user ON exam_attempts(user_id);
    CREATE INDEX IF NOT EXISTS idx_classrooms_owner ON classrooms(owner_id);
    CREATE INDEX IF NOT EXISTS idx_students_class ON classroom_students(classroom_id);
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

  addColumnIfMissing(db, "exams", "folder_id", "TEXT");
  addColumnIfMissing(db, "exams", "config_json", "TEXT");
  addColumnIfMissing(db, "exams", "password_hash", "TEXT");
  addColumnIfMissing(db, "exams", "dsl_text", "TEXT");
  addColumnIfMissing(db, "exams", "media_manifest_json", "TEXT");
  addColumnIfMissing(db, "exams", "tables_manifest_json", "TEXT");

  addColumnIfMissing(db, "exam_groups", "fixed_order", "INTEGER NOT NULL DEFAULT 0");

  addColumnIfMissing(db, "exam_attempts", "participant_meta_json", "TEXT");
  addColumnIfMissing(db, "exam_attempts", "seed", "INTEGER");
  addColumnIfMissing(db, "exam_attempts", "violation_count", "INTEGER NOT NULL DEFAULT 0");
  addColumnIfMissing(db, "exam_attempts", "violation_log_json", "TEXT");
}

export function generateExamCode(): string {
  const chars = "abcdefghijklmnopqrstuvwxyz0123456789";
  let code = "";
  for (let i = 0; i < 6; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return code;
}
