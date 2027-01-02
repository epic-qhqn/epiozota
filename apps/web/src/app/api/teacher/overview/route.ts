import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/session";
import { getDb } from "@/lib/db/sqlite";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Vui lòng đăng nhập." }, { status: 401 });
  }
  if (user.role === "student") {
    return NextResponse.json(
      { error: "Chỉ giáo viên mới xem được tổng quan này." },
      { status: 403 }
    );
  }

  const db = getDb();
  const examStats = db
    .prepare(
      `SELECT COUNT(*) AS total,
              SUM(CASE WHEN status = 'published' THEN 1 ELSE 0 END) AS published
       FROM exams WHERE owner_id = ? AND deleted_at IS NULL`
    )
    .get(user.id) as { total: number; published: number | null };

  const classesCount = db
    .prepare("SELECT COUNT(*) AS c FROM classrooms WHERE owner_id = ? AND deleted_at IS NULL")
    .get(user.id) as { c: number };

  const assignmentsCount = db
    .prepare("SELECT COUNT(*) AS c FROM assignments WHERE owner_id = ? AND deleted_at IS NULL")
    .get(user.id) as { c: number };

  const banksCount = db
    .prepare("SELECT COUNT(*) AS c FROM question_banks WHERE owner_id = ?")
    .get(user.id) as { c: number };

  const pendingEssays = db
    .prepare(
      `SELECT COUNT(*) AS c
       FROM exam_attempts ea
       JOIN exams e ON e.id = ea.exam_id
       WHERE e.owner_id = ? AND e.deleted_at IS NULL
         AND ea.status = 'submitted'
         AND ea.graded_at IS NULL
         AND ea.detail_json LIKE '%"type":"essay"%'
         AND ea.detail_json LIKE '%"is_correct":null%'`
    )
    .get(user.id) as { c: number };

  const pendingAssignments = db
    .prepare(
      `SELECT COUNT(*) AS c
       FROM assignment_submissions s
       JOIN assignments a ON a.id = s.assignment_id
       WHERE a.owner_id = ? AND a.deleted_at IS NULL AND s.status = 'submitted'`
    )
    .get(user.id) as { c: number };

  const recentExams = db
    .prepare(
      `SELECT e.id, e.code, e.title, e.subject, e.status, e.total_questions, e.updated_at,
              (SELECT COUNT(*) FROM exam_attempts a WHERE a.exam_id = e.id AND a.status = 'submitted') AS attempt_count
       FROM exams e
       WHERE e.owner_id = ? AND e.deleted_at IS NULL
       ORDER BY e.updated_at DESC
       LIMIT 4`
    )
    .all(user.id);

  const recentAssignments = db
    .prepare(
      `SELECT a.id, a.code, a.title, a.subject, a.status, a.due_at, a.updated_at,
              (SELECT COUNT(*) FROM assignment_submissions s WHERE s.assignment_id = a.id) AS submission_count
       FROM assignments a
       WHERE a.owner_id = ? AND a.deleted_at IS NULL
       ORDER BY a.updated_at DESC
       LIMIT 3`
    )
    .all(user.id);

  return NextResponse.json({
    counts: {
      exams: Number(examStats?.total || 0),
      published_exams: Number(examStats?.published || 0),
      classes: Number(classesCount?.c || 0),
      assignments: Number(assignmentsCount?.c || 0),
      banks: Number(banksCount?.c || 0),
      pending_essay_grades: Number(pendingEssays?.c || 0),
      pending_assignment_grades: Number(pendingAssignments?.c || 0),
    },
    recent_exams: recentExams,
    recent_assignments: recentAssignments,
  });
}
