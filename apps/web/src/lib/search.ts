import { getDb } from "./db/sqlite";

export interface SearchHit {
  id: string;
  code?: string;
  title: string;
  subtitle: string;
  href: string;
}

export interface SearchResults {
  exams: SearchHit[];
  assignments: SearchHit[];
  classrooms: SearchHit[];
  courses: SearchHit[];
  banks: SearchHit[];
}

export function searchWorkspaceForUser(
  user: { id: string; role?: string },
  rawQuery: string
): SearchResults {
  const q = (rawQuery || "").trim().slice(0, 80);
  if (!q) {
    return { exams: [], assignments: [], classrooms: [], courses: [], banks: [] };
  }

  const pattern = `%${q.toLowerCase()}%`;
  const db = getDb();
  const isStudent = user.role === "student";

  if (isStudent) {
    const exams = db
      .prepare(
        `SELECT id, code, title, subject, total_questions
         FROM exams
         WHERE status = 'published' AND access_mode != 'private' AND deleted_at IS NULL
           AND (lower(title) LIKE ? OR lower(code) LIKE ? OR lower(subject) LIKE ?)
         ORDER BY updated_at DESC
         LIMIT 6`
      )
      .all(pattern, pattern, pattern) as {
      id: string;
      code: string;
      title: string;
      subject: string;
      total_questions: number;
    }[];

    const assignments = db
      .prepare(
        `SELECT id, code, title, subject, grade_level
         FROM assignments
         WHERE status = 'published' AND deleted_at IS NULL
           AND (lower(title) LIKE ? OR lower(code) LIKE ? OR lower(subject) LIKE ?)
         ORDER BY updated_at DESC
         LIMIT 5`
      )
      .all(pattern, pattern, pattern) as {
      id: string;
      code: string;
      title: string;
      subject: string;
      grade_level: string;
    }[];

    const classrooms = db
      .prepare(
        `SELECT DISTINCT c.id, c.name, c.grade, c.join_code
         FROM classrooms c
         JOIN classroom_students cs ON cs.classroom_id = c.id
         WHERE cs.user_id = ? AND c.deleted_at IS NULL
           AND (lower(c.name) LIKE ? OR lower(c.grade) LIKE ? OR lower(COALESCE(c.join_code, '')) LIKE ?)
         ORDER BY c.created_at DESC
         LIMIT 5`
      )
      .all(user.id, pattern, pattern, pattern) as {
      id: string;
      name: string;
      grade: string;
      join_code: string | null;
    }[];

    const courses = db
      .prepare(
        `SELECT id, code, title, subject, grade_level
         FROM courses
         WHERE status = 'published'
           AND (lower(title) LIKE ? OR lower(code) LIKE ? OR lower(subject) LIKE ?)
         ORDER BY updated_at DESC
         LIMIT 4`
      )
      .all(pattern, pattern, pattern) as {
      id: string;
      code: string;
      title: string;
      subject: string;
      grade_level: string;
    }[];

    return {
      exams: exams.map((e) => ({
        id: e.id,
        code: e.code,
        title: e.title,
        subtitle: `${e.subject} · ${e.total_questions} câu · Mã ${e.code}`,
        href: `/exam/${e.code}`,
      })),
      assignments: assignments.map((a) => ({
        id: a.id,
        code: a.code,
        title: a.title,
        subtitle: `${a.subject}${a.grade_level ? ` · ${a.grade_level}` : ""} · Mã ${a.code}`,
        href: `/assignment/${a.code}`,
      })),
      classrooms: classrooms.map((c) => ({
        id: c.id,
        code: c.join_code || undefined,
        title: c.name,
        subtitle: `${c.grade || "Lớp học"}${c.join_code ? ` · Mã ${c.join_code}` : ""}`,
        href: "/student/assigned",
      })),
      courses: courses.map((c) => ({
        id: c.id,
        code: c.code,
        title: c.title,
        subtitle: `${c.subject}${c.grade_level ? ` · ${c.grade_level}` : ""}`,
        href: `/courses/${c.id}`,
      })),
      banks: [],
    };
  }

  // Teacher / Admin: search own workspace records
  const exams = db
    .prepare(
      `SELECT id, code, title, subject, total_questions, status
       FROM exams
       WHERE owner_id = ? AND deleted_at IS NULL
         AND (lower(title) LIKE ? OR lower(code) LIKE ? OR lower(subject) LIKE ?)
       ORDER BY updated_at DESC
       LIMIT 6`
    )
    .all(user.id, pattern, pattern, pattern) as {
    id: string;
    code: string;
    title: string;
    subject: string;
    total_questions: number;
    status: string;
  }[];

  const assignments = db
    .prepare(
      `SELECT id, code, title, subject, status
       FROM assignments
       WHERE owner_id = ? AND deleted_at IS NULL
         AND (lower(title) LIKE ? OR lower(code) LIKE ? OR lower(subject) LIKE ?)
       ORDER BY updated_at DESC
       LIMIT 5`
    )
    .all(user.id, pattern, pattern, pattern) as {
    id: string;
    code: string;
    title: string;
    subject: string;
    status: string;
  }[];

  const classrooms = db
    .prepare(
      `SELECT id, name, grade, join_code
       FROM classrooms
       WHERE owner_id = ? AND deleted_at IS NULL
         AND (lower(name) LIKE ? OR lower(grade) LIKE ? OR lower(COALESCE(join_code, '')) LIKE ?)
       ORDER BY created_at DESC
       LIMIT 5`
    )
    .all(user.id, pattern, pattern, pattern) as {
    id: string;
    name: string;
    grade: string;
    join_code: string | null;
  }[];

  const courses = db
    .prepare(
      `SELECT id, code, title, subject, grade_level
       FROM courses
       WHERE owner_id = ?
         AND (lower(title) LIKE ? OR lower(code) LIKE ? OR lower(subject) LIKE ?)
       ORDER BY updated_at DESC
       LIMIT 4`
    )
    .all(user.id, pattern, pattern, pattern) as {
    id: string;
    code: string;
    title: string;
    subject: string;
    grade_level: string;
  }[];

  const banks = db
    .prepare(
      `SELECT id, name, subject, grade_level
       FROM question_banks
       WHERE owner_id = ?
         AND (lower(name) LIKE ? OR lower(subject) LIKE ? OR lower(grade_level) LIKE ?)
       ORDER BY updated_at DESC
       LIMIT 4`
    )
    .all(user.id, pattern, pattern, pattern) as {
    id: string;
    name: string;
    subject: string;
    grade_level: string;
  }[];

  return {
    exams: exams.map((e) => ({
      id: e.id,
      code: e.code,
      title: e.title,
      subtitle: `${e.subject} · ${e.total_questions} câu · ${e.status === "published" ? "Xuất bản" : "Nháp"} · Mã ${e.code}`,
      href: `/exams/${e.id}/edit`,
    })),
    assignments: assignments.map((a) => ({
      id: a.id,
      code: a.code,
      title: a.title,
      subtitle: `${a.subject} · ${a.status === "published" ? "Xuất bản" : "Nháp"} · Mã ${a.code}`,
      href: `/assignments/${a.id}/submissions`,
    })),
    classrooms: classrooms.map((c) => ({
      id: c.id,
      code: c.join_code || undefined,
      title: c.name,
      subtitle: `${c.grade || "Lớp học"}${c.join_code ? ` · Mã ${c.join_code}` : ""}`,
      href: "/classes",
    })),
    courses: courses.map((c) => ({
      id: c.id,
      code: c.code,
      title: c.title,
      subtitle: `${c.subject}${c.grade_level ? ` · ${c.grade_level}` : ""}`,
      href: `/courses/${c.id}`,
    })),
    banks: banks.map((b) => ({
      id: b.id,
      title: b.name,
      subtitle: `${b.subject}${b.grade_level ? ` · ${b.grade_level}` : ""}`,
      href: `/bank/${b.id}`,
    })),
  };
}
