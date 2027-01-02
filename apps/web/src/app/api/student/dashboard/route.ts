import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/session";
import { getDb } from "@/lib/db/sqlite";

interface ExamRow {
  id: string;
  code: string;
  owner_id: string;
  title: string;
  subject: string;
  duration_min: number;
  total_questions: number;
  updated_at: string;
  owner_name: string | null;
  classroom_ids?: string[];
  classroom_names?: string[];
  assigned_to_my_class?: boolean;
}

interface AttemptRow {
  id: string;
  exam_id: string;
  exam_code: string;
  exam_title: string;
  subject: string;
  participant_name: string;
  score: number | null;
  max_score: number | null;
  started_at: string;
  submitted_at: string | null;
  status: string;
}

interface EnrolledClassRow {
  id: string;
  name: string;
  grade: string;
  school_year: string;
  join_code: string | null;
  teacher_id: string;
  teacher_name: string | null;
}

function safeJsonArr(raw: unknown): string[] {
  try {
    const v = JSON.parse(String(raw || "[]"));
    return Array.isArray(v) ? v.filter((x) => typeof x === "string") : [];
  } catch {
    return [];
  }
}

export async function GET() {
  const user = await getCurrentUser();
  const db = getDb();

  let submittedAttempts: AttemptRow[] = [];
  let enrolledClasses: EnrolledClassRow[] = [];
  let archivedKeys: string[] = [];
  let hiddenTeachers: { id: string; display_name: string }[] = [];

  if (user) {
    enrolledClasses = db
      .prepare(
        `SELECT DISTINCT c.id, c.name, c.grade, c.school_year, c.join_code,
                c.owner_id AS teacher_id, u.display_name AS teacher_name
         FROM classroom_students cs
         JOIN classrooms c ON c.id = cs.classroom_id
         LEFT JOIN users u ON u.id = c.owner_id
         WHERE c.deleted_at IS NULL AND (cs.user_id = ?
            OR (cs.user_id IS NULL AND lower(cs.full_name) = lower(?)))
         ORDER BY c.name ASC`
      )
      .all(user.id, (user.display_name || "").trim()) as unknown as EnrolledClassRow[];

    submittedAttempts = db
      .prepare(
        `SELECT a.id, a.exam_id, e.code AS exam_code, e.title AS exam_title, e.subject,
                a.participant_name, a.score, a.max_score, a.started_at, a.submitted_at, a.status
         FROM exam_attempts a
         JOIN exams e ON e.id = a.exam_id
         WHERE a.user_id = ?
         ORDER BY a.submitted_at DESC, a.started_at DESC
         LIMIT 100`
      )
      .all(user.id) as unknown as AttemptRow[];

    const archRows = db
      .prepare("SELECT item_type, item_id FROM student_archives WHERE user_id = ?")
      .all(user.id) as { item_type: string; item_id: string }[];
    archivedKeys = archRows.map((r) => `${r.item_type}:${r.item_id}`);

    hiddenTeachers = db
      .prepare(
        `SELECT u.id, u.display_name
         FROM student_hidden_teachers sht
         JOIN users u ON u.id = sht.teacher_id
         WHERE sht.user_id = ?
         ORDER BY u.display_name COLLATE NOCASE ASC`
      )
      .all(user.id) as { id: string; display_name: string }[];
  }

  const enrolledClassIds = new Set(enrolledClasses.map((c) => c.id));
  const allClassRows = db.prepare("SELECT id, name FROM classrooms WHERE deleted_at IS NULL").all() as {
    id: string;
    name: string;
  }[];
  const classNameMap = new Map(allClassRows.map((c) => [c.id, c.name]));

  // Map exam_id -> classroom_ids[]
  const ecRows = db
    .prepare("SELECT exam_id, classroom_id FROM exam_classrooms")
    .all() as { exam_id: string; classroom_id: string }[];
  const examClassMap = new Map<string, string[]>();
  for (const r of ecRows) {
    const arr = examClassMap.get(r.exam_id) || [];
    arr.push(r.classroom_id);
    examClassMap.set(r.exam_id, arr);
  }

  const rawExams = db
    .prepare(
      `SELECT e.id, e.code, e.owner_id, e.title, e.subject, e.duration_min, e.total_questions, e.updated_at,
              u.display_name AS owner_name
       FROM exams e
       LEFT JOIN users u ON u.id = e.owner_id
       WHERE e.status = 'published' AND e.access_mode != 'private' AND e.deleted_at IS NULL
       ORDER BY e.updated_at DESC
       LIMIT 80`
    )
    .all() as unknown as ExamRow[];

  const allExams: ExamRow[] = [];
  for (const e of rawExams) {
    const cIds = examClassMap.get(e.id) || [];
    const assignedToMyClass = cIds.some((cid) => enrolledClassIds.has(cid));
    if (cIds.length > 0 && !assignedToMyClass) continue;
    allExams.push({
      ...e,
      classroom_ids: cIds,
      classroom_names: cIds.map((cid) => classNameMap.get(cid)).filter(Boolean) as string[],
      assigned_to_my_class: assignedToMyClass,
    });
  }

  let pendingExams: ExamRow[] = allExams;
  let completedExams: ExamRow[] = [];
  if (user) {
    const submittedExamIds = new Set(
      submittedAttempts
        .filter((a) => a.status === "submitted")
        .map((a) => a.exam_id)
    );
    pendingExams = allExams.filter((e) => !submittedExamIds.has(e.id));
    completedExams = allExams.filter((e) => submittedExamIds.has(e.id));
  }

  const assignmentRows = db
    .prepare(
      `SELECT a.id, a.code, a.owner_id, a.title, a.subject, a.grade_level, a.due_at,
              a.updated_at, a.show_result, a.classroom_ids_json,
              u.display_name AS owner_name
       FROM assignments a
       LEFT JOIN users u ON u.id = a.owner_id
       WHERE a.status = 'published' AND a.deleted_at IS NULL
       ORDER BY a.updated_at DESC
       LIMIT 80`
    )
    .all() as Record<string, unknown>[];

  const mySubMap = new Map<string, Record<string, unknown>>();
  if (user) {
    const subs = db
      .prepare(
        `SELECT assignment_id, id, status, score, max_score, submitted_at
         FROM assignment_submissions
         WHERE user_id = ?
         ORDER BY submitted_at DESC`
      )
      .all(user.id) as Record<string, unknown>[];
    for (const s of subs) {
      const aid = String(s.assignment_id);
      if (!mySubMap.has(aid)) mySubMap.set(aid, s);
    }
  }

  const assignments = [];
  for (const a of assignmentRows) {
    const cIds = safeJsonArr(a.classroom_ids_json);
    const assignedToMyClass = cIds.some((cid) => enrolledClassIds.has(cid));
    if (cIds.length > 0 && !assignedToMyClass) continue;

    const aid = String(a.id);
    const sub = mySubMap.get(aid);
    const showRes = Boolean(a.show_result);
    assignments.push({
      id: aid,
      code: String(a.code),
      owner_id: String(a.owner_id),
      title: String(a.title),
      subject: String(a.subject || "Tổng hợp"),
      grade_level: String(a.grade_level || ""),
      due_at: a.due_at ? String(a.due_at) : null,
      updated_at: String(a.updated_at),
      owner_name: a.owner_name ? String(a.owner_name) : "Giáo viên",
      classroom_ids: cIds,
      classroom_names: cIds.map((cid) => classNameMap.get(cid)).filter(Boolean) as string[],
      assigned_to_my_class: assignedToMyClass,
      submission: sub
        ? {
            id: String(sub.id),
            status: String(sub.status),
            score: showRes ? (sub.score as number | null) : null,
            max_score: Number(sub.max_score || 10),
            submitted_at: String(sub.submitted_at),
          }
        : null,
    });
  }

  return NextResponse.json({
    user_role: user?.role || null,
    pending_exams: pendingExams,
    completed_exams: completedExams,
    submitted_attempts: submittedAttempts,
    all_exams: allExams,
    enrolled_classes: enrolledClasses,
    assignments,
    archived_keys: archivedKeys,
    hidden_teachers: hiddenTeachers,
  });
}
