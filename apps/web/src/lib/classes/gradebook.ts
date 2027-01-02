import { getDb } from "../db/sqlite";
import { normalizeScore10 } from "../exam/examAnalytics";

export interface GradebookColumn {
  key: string;
  id: string;
  code: string;
  title: string;
  kind: "exam" | "assignment";
  subject: string;
}

export interface GradebookCell {
  score: number | null;
  max_score: number;
  score10: number | null;
  status: "graded" | "needs_grading" | "missing";
  link: string;
}

export interface GradebookStudentRow {
  student_id: string;
  user_id: string | null;
  full_name: string;
  student_code: string;
  cells: Record<string, GradebookCell>;
  submitted_count: number;
  total_items: number;
  completion_pct: number;
  avg10: number | null;
  violation_total: number;
  needs_attention: boolean;
}

export interface ClassGradebookResult {
  classroom: {
    id: string;
    name: string;
    grade: string;
    school_year: string;
  };
  columns: GradebookColumn[];
  rows: GradebookStudentRow[];
  summary: {
    student_count: number;
    item_count: number;
    avg_completion_pct: number;
    class_avg10: number | null;
    at_risk_count: number;
  };
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

export function computeClassGradebook(
  classroomId: string,
  ownerId: string
): ClassGradebookResult | null {
  const db = getDb();
  const classroom = db
    .prepare("SELECT id, name, grade, school_year FROM classrooms WHERE id = ? AND owner_id = ? AND deleted_at IS NULL")
    .get(classroomId, ownerId) as
    | { id: string; name: string; grade: string; school_year: string }
    | undefined;
  if (!classroom) return null;

  const students = db
    .prepare(
      `SELECT id, full_name, student_code, user_id
       FROM classroom_students
       WHERE classroom_id = ?
       ORDER BY full_name COLLATE NOCASE ASC`
    )
    .all(classroomId) as {
    id: string;
    full_name: string;
    student_code: string;
    user_id: string | null;
  }[];

  const assignedExams = db
    .prepare(
      `SELECT e.id, e.code, e.title, e.subject
       FROM exams e
       JOIN exam_classrooms ec ON ec.exam_id = e.id
       WHERE ec.classroom_id = ? AND e.owner_id = ? AND e.deleted_at IS NULL
       ORDER BY e.created_at ASC`
    )
    .all(classroomId, ownerId) as { id: string; code: string; title: string; subject: string }[];

  const allOwnerAssignments = db
    .prepare(
      `SELECT id, code, title, subject, classroom_ids_json
       FROM assignments
       WHERE owner_id = ? AND deleted_at IS NULL
       ORDER BY created_at ASC`
    )
    .all(ownerId) as {
    id: string;
    code: string;
    title: string;
    subject: string;
    classroom_ids_json: string;
  }[];

  const assignedAssignments = allOwnerAssignments.filter((a) => {
    try {
      const ids = JSON.parse(a.classroom_ids_json || "[]");
      return Array.isArray(ids) && ids.includes(classroomId);
    } catch {
      return false;
    }
  });

  const columns: GradebookColumn[] = [
    ...assignedExams.map((e) => ({
      key: `exam:${e.id}`,
      id: e.id,
      code: e.code,
      title: e.title,
      kind: "exam" as const,
      subject: e.subject || "Tổng hợp",
    })),
    ...assignedAssignments.map((a) => ({
      key: `assignment:${a.id}`,
      id: a.id,
      code: a.code,
      title: a.title,
      kind: "assignment" as const,
      subject: a.subject || "Tổng hợp",
    })),
  ];

  // Fetch attempts per exam
  const examAttemptsMap = new Map<
    string,
    {
      id: string;
      user_id: string | null;
      participant_name: string;
      score: number | null;
      max_score: number;
      detail_json: string | null;
      graded_at: string | null;
      violation_count: number;
    }[]
  >();
  for (const e of assignedExams) {
    const list = db
      .prepare(
        `SELECT id, user_id, participant_name, score, max_score, detail_json, graded_at, violation_count
         FROM exam_attempts
         WHERE exam_id = ? AND status = 'submitted'
         ORDER BY submitted_at DESC`
      )
      .all(e.id) as {
      id: string;
      user_id: string | null;
      participant_name: string;
      score: number | null;
      max_score: number;
      detail_json: string | null;
      graded_at: string | null;
      violation_count: number;
    }[];
    examAttemptsMap.set(e.id, list);
  }

  // Fetch submissions per assignment
  const assignmentSubsMap = new Map<
    string,
    {
      id: string;
      user_id: string | null;
      student_name: string;
      score: number | null;
      max_score: number;
      status: string;
    }[]
  >();
  for (const a of assignedAssignments) {
    const list = db
      .prepare(
        `SELECT id, user_id, student_name, score, max_score, status
         FROM assignment_submissions
         WHERE assignment_id = ?
         ORDER BY submitted_at DESC`
      )
      .all(a.id) as {
      id: string;
      user_id: string | null;
      student_name: string;
      score: number | null;
      max_score: number;
      status: string;
    }[];
    assignmentSubsMap.set(a.id, list);
  }

  const rows: GradebookStudentRow[] = students.map((st) => {
    const nameKey = (st.full_name || "").trim().toLowerCase();
    const cells: Record<string, GradebookCell> = {};
    let submittedCount = 0;
    const score10List: number[] = [];
    let violationTotal = 0;

    for (const e of assignedExams) {
      const colKey = `exam:${e.id}`;
      const list = examAttemptsMap.get(e.id) || [];
      const matches = list.filter(
        (att) =>
          (st.user_id && att.user_id === st.user_id) ||
          (nameKey && (att.participant_name || "").trim().toLowerCase() === nameKey)
      );
      if (matches.length === 0) {
        cells[colKey] = {
          score: null,
          max_score: 10,
          score10: null,
          status: "missing",
          link: `/exams/${e.id}/attempts`,
        };
      } else {
        submittedCount += 1;
        // Pick best attempt score
        const best = matches.reduce((prev, cur) =>
          normalizeScore10(cur.score, cur.max_score) >= normalizeScore10(prev.score, prev.max_score)
            ? cur
            : prev
        );
        const s10 = round2(normalizeScore10(best.score, best.max_score));
        let needsGrading = false;
        if (!best.graded_at && best.detail_json && best.detail_json.includes('"type":"essay"')) {
          try {
            const det = JSON.parse(best.detail_json) as { type: string; is_correct: boolean | null }[];
            needsGrading = det.some((d) => d.type === "essay" && d.is_correct === null);
          } catch {}
        }
        violationTotal += matches.reduce((acc, m) => acc + Number(m.violation_count || 0), 0);
        if (!needsGrading) score10List.push(s10);
        cells[colKey] = {
          score: best.score,
          max_score: best.max_score || 10,
          score10: s10,
          status: needsGrading ? "needs_grading" : "graded",
          link: `/exam/${e.code}/result/${best.id}?grade=1`,
        };
      }
    }

    for (const a of assignedAssignments) {
      const colKey = `assignment:${a.id}`;
      const list = assignmentSubsMap.get(a.id) || [];
      const matches = list.filter(
        (sub) =>
          (st.user_id && sub.user_id === st.user_id) ||
          (nameKey && (sub.student_name || "").trim().toLowerCase() === nameKey)
      );
      if (matches.length === 0) {
        cells[colKey] = {
          score: null,
          max_score: 10,
          score10: null,
          status: "missing",
          link: `/assignments/${a.id}/submissions`,
        };
      } else {
        submittedCount += 1;
        const latest = matches[0];
        if (latest.status === "graded" && latest.score !== null) {
          const s10 = round2(normalizeScore10(latest.score, latest.max_score || 10));
          score10List.push(s10);
          cells[colKey] = {
            score: latest.score,
            max_score: latest.max_score || 10,
            score10: s10,
            status: "graded",
            link: `/assignments/${a.id}/submissions`,
          };
        } else {
          cells[colKey] = {
            score: null,
            max_score: latest.max_score || 10,
            score10: null,
            status: "needs_grading",
            link: `/assignments/${a.id}/submissions`,
          };
        }
      }
    }

    const totalItems = columns.length;
    const completionPct = totalItems > 0 ? round1((submittedCount / totalItems) * 100) : 0;
    const avg10 =
      score10List.length > 0
        ? round2(score10List.reduce((acc, s) => acc + s, 0) / score10List.length)
        : null;
    const needsAttention =
      (avg10 !== null && avg10 < 5) || (totalItems > 0 && completionPct < 50) || violationTotal >= 3;

    return {
      student_id: st.id,
      user_id: st.user_id,
      full_name: st.full_name,
      student_code: st.student_code || "",
      cells,
      submitted_count: submittedCount,
      total_items: totalItems,
      completion_pct: completionPct,
      avg10,
      violation_total: violationTotal,
      needs_attention: needsAttention,
    };
  });

  const gradedAvgs = rows.map((r) => r.avg10).filter((v): v is number => v !== null);
  const classAvg10 =
    gradedAvgs.length > 0
      ? round2(gradedAvgs.reduce((acc, v) => acc + v, 0) / gradedAvgs.length)
      : null;
  const avgCompletionPct =
    rows.length > 0 && columns.length > 0
      ? round1(rows.reduce((acc, r) => acc + r.completion_pct, 0) / rows.length)
      : 0;

  return {
    classroom,
    columns,
    rows,
    summary: {
      student_count: rows.length,
      item_count: columns.length,
      avg_completion_pct: avgCompletionPct,
      class_avg10: classAvg10,
      at_risk_count: rows.filter((r) => r.needs_attention).length,
    },
  };
}
