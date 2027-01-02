import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/session";
import { getDb } from "@/lib/db/sqlite";

interface ExamRow {
  id: string;
  code: string;
  title: string;
  subject: string;
  duration_min: number;
  total_questions: number;
  updated_at: string;
  owner_name: string | null;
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
}

export async function GET() {
  const user = await getCurrentUser();
  const db = getDb();

  const allExams = db
    .prepare(
      `SELECT e.id, e.code, e.title, e.subject, e.duration_min, e.total_questions, e.updated_at,
              u.display_name AS owner_name
       FROM exams e
       LEFT JOIN users u ON u.id = e.owner_id
       WHERE e.status = 'published' AND e.access_mode != 'private'
       ORDER BY e.updated_at DESC
       LIMIT 60`
    )
    .all() as unknown as ExamRow[];

  let submittedAttempts: AttemptRow[] = [];
  let enrolledClasses: EnrolledClassRow[] = [];
  let pendingExams: ExamRow[] = allExams;
  let completedExams: ExamRow[] = [];

  if (user) {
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

    const submittedExamIds = new Set(
      submittedAttempts
        .filter((a) => a.status === "submitted")
        .map((a) => a.exam_id)
    );
    pendingExams = allExams.filter((e) => !submittedExamIds.has(e.id));
    completedExams = allExams.filter((e) => submittedExamIds.has(e.id));

    if (user.display_name?.trim()) {
      enrolledClasses = db
        .prepare(
          `SELECT DISTINCT c.id, c.name, c.grade, c.school_year
           FROM classroom_students cs
           JOIN classrooms c ON c.id = cs.classroom_id
           WHERE lower(cs.full_name) = lower(?)
           ORDER BY c.name ASC`
        )
        .all(user.display_name.trim()) as unknown as EnrolledClassRow[];
    }
  }

  return NextResponse.json({
    user_role: user?.role || null,
    pending_exams: pendingExams,
    completed_exams: completedExams,
    submitted_attempts: submittedAttempts,
    all_exams: allExams,
    enrolled_classes: enrolledClasses,
  });
}
