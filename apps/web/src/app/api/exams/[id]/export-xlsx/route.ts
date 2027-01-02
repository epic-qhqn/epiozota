import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/session";
import { getDb } from "@/lib/db/sqlite";
import {
  computeDurationSeconds,
  computeExamAnalytics,
  normalizeScore10,
  resolveAttemptClassroom,
  type ClassroomRosterSummary,
} from "@/lib/exam/examAnalytics";
import { loadExamByIdOrCode } from "@/lib/exam/exams";
import { computeQuestionItemAnalysis, type AttemptDetailEntry } from "@/lib/exam/itemAnalysis";
import { buildExamReportWorkbookBuffer } from "@/lib/export/excelExport";
import { checkRateLimit } from "@/lib/security/rateLimit";

function loadExamClassRosters(examId: string): ClassroomRosterSummary[] {
  const db = getDb();
  const classes = db
    .prepare(
      `SELECT c.id, c.name
       FROM exam_classrooms ec
       JOIN classrooms c ON c.id = ec.classroom_id
       WHERE ec.exam_id = ?
       ORDER BY c.name COLLATE NOCASE ASC`
    )
    .all(examId) as { id: string; name: string }[];

  return classes.map((c) => {
    const students = db
      .prepare("SELECT full_name, user_id FROM classroom_students WHERE classroom_id = ?")
      .all(c.id) as { full_name: string; user_id: string | null }[];
    return {
      id: c.id,
      name: c.name,
      registered_count: students.length,
      student_user_ids: students.map((s) => s.user_id).filter((v): v is string => Boolean(v)),
      student_names_lower: students
        .map((s) => (s.full_name || "").trim().toLowerCase())
        .filter(Boolean),
    };
  });
}

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Vui lòng đăng nhập." }, { status: 401 });
  const rl = checkRateLimit(`export:${user.id}`, 20, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: `Bạn xuất file quá nhanh. Vui lòng chờ ${rl.retryAfterSec}s.` },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSec) } }
    );
  }

  const exam = loadExamByIdOrCode(id, true);
  if (!exam) return NextResponse.json({ error: "Không tìm thấy đề thi." }, { status: 404 });
  if (exam.owner_id !== user.id) {
    return NextResponse.json({ error: "Không có quyền xuất báo cáo." }, { status: 403 });
  }

  const db = getDb();
  const rosters = loadExamClassRosters(exam.id);
  const rawRows = db
    .prepare(
      `SELECT id, user_id, participant_name, score, max_score, detail_json, teacher_comment,
              graded_at, violation_count, started_at, submitted_at, status
       FROM exam_attempts
       WHERE exam_id = ?
       ORDER BY submitted_at DESC, started_at DESC`
    )
    .all(exam.id) as Record<string, unknown>[];

  const detailsList: AttemptDetailEntry[][] = [];
  const scores10List: number[] = [];

  const attemptRows = rawRows.map((r) => {
    let details: AttemptDetailEntry[] = [];
    try {
      details = JSON.parse(String(r.detail_json || "[]"));
    } catch {}
    const resolved = resolveAttemptClassroom(
      { user_id: r.user_id as string | null, participant_name: String(r.participant_name || "") },
      rosters
    );
    const maxS = Number(r.max_score || 10);
    const score = r.score === null || r.score === undefined ? null : Number(r.score);
    if (r.status === "submitted") {
      detailsList.push(details);
      scores10List.push(normalizeScore10(score, maxS));
    }
    const needsGrading =
      details.some((d) => d.type === "essay") &&
      !r.graded_at &&
      details.some((d) => d.type === "essay" && d.is_correct === null);

    return {
      id: String(r.id),
      user_id: (r.user_id as string | null) || null,
      participant_name: String(r.participant_name || ""),
      classroom_id: resolved.id,
      classroom_name: resolved.name,
      score,
      max_score: maxS,
      duration_seconds: computeDurationSeconds(
        r.started_at as string | null,
        r.submitted_at as string | null
      ),
      violation_count: Number(r.violation_count || 0),
      needs_grading: needsGrading,
      started_at: (r.started_at as string | null) || null,
      submitted_at: String(r.submitted_at || ""),
      status: String(r.status || "submitted"),
      teacher_comment: String(r.teacher_comment || ""),
    };
  });

  const analytics = computeExamAnalytics(attemptRows, rosters);
  const questionAnalysis = computeQuestionItemAnalysis(exam.groups, detailsList, scores10List);

  const buf = await buildExamReportWorkbookBuffer({
    exam_title: exam.title,
    exam_code: exam.code,
    subject: exam.subject || "Tổng hợp",
    analytics,
    attempts: attemptRows,
    question_analysis: questionAnalysis,
  });

  return new NextResponse(new Uint8Array(buf), {
    status: 200,
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="thong-ke-${exam.code}.xlsx"`,
      "X-Content-Type-Options": "nosniff",
    },
  });
}
