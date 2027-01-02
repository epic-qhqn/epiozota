import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/session";
import { getDb } from "@/lib/db/sqlite";
import {
  getGradeBandKey,
  normalizeScore10,
  type GradeBandKey,
  type GradeBandRow,
} from "@/lib/exam/examAnalytics";

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

export async function GET(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Vui lòng đăng nhập." }, { status: 401 });
  if (user.role === "student") {
    return NextResponse.json({ error: "Chỉ giáo viên mới xem được thống kê." }, { status: 403 });
  }

  const sp = new URL(req.url).searchParams;
  const range = sp.get("range") || "30d";
  const subjectFilter = (sp.get("subject") || "all").trim();
  const classroomFilter = (sp.get("classroomId") || "all").trim();

  const db = getDb();
  const nowMs = Date.now();
  const rangeDays = range === "7d" ? 7 : range === "30d" ? 30 : range === "180d" ? 180 : 0;
  const cutoffMs = rangeDays > 0 ? nowMs - rangeDays * 24 * 60 * 60 * 1000 : 0;

  const exams = db
    .prepare(
      `SELECT id, code, title, subject, status, total_questions
       FROM exams
       WHERE owner_id = ? AND deleted_at IS NULL`
    )
    .all(user.id) as {
    id: string;
    code: string;
    title: string;
    subject: string;
    status: string;
    total_questions: number;
  }[];

  const classes = db
    .prepare(
      `SELECT id, name FROM classrooms WHERE owner_id = ? AND deleted_at IS NULL ORDER BY name COLLATE NOCASE ASC`
    )
    .all(user.id) as { id: string; name: string }[];

  const examClassLinks = db
    .prepare(
      `SELECT ec.exam_id, ec.classroom_id
       FROM exam_classrooms ec
       JOIN exams e ON e.id = ec.exam_id
       WHERE e.owner_id = ? AND e.deleted_at IS NULL`
    )
    .all(user.id) as { exam_id: string; classroom_id: string }[];

  const examClassesMap = new Map<string, string[]>();
  for (const link of examClassLinks) {
    const arr = examClassesMap.get(link.exam_id) || [];
    arr.push(link.classroom_id);
    examClassesMap.set(link.exam_id, arr);
  }
  const classNameMap = new Map(classes.map((c) => [c.id, c.name]));

  const subjects = Array.from(new Set(exams.map((e) => e.subject || "Tổng hợp"))).sort();

  const rawAttempts = db
    .prepare(
      `SELECT ea.id, ea.exam_id, ea.user_id, ea.participant_name, ea.score, ea.max_score,
              ea.violation_count, ea.detail_json, ea.graded_at, ea.submitted_at,
              e.title AS exam_title, e.code AS exam_code, e.subject AS exam_subject
       FROM exam_attempts ea
       JOIN exams e ON e.id = ea.exam_id
       WHERE e.owner_id = ? AND e.deleted_at IS NULL AND ea.status = 'submitted'
       ORDER BY ea.submitted_at ASC`
    )
    .all(user.id) as {
    id: string;
    exam_id: string;
    user_id: string | null;
    participant_name: string;
    score: number | null;
    max_score: number;
    violation_count: number;
    detail_json: string | null;
    graded_at: string | null;
    submitted_at: string | null;
    exam_title: string;
    exam_code: string;
    exam_subject: string;
  }[];

  const filtered = rawAttempts.filter((a) => {
    if (cutoffMs > 0 && a.submitted_at) {
      const ms = new Date(a.submitted_at).getTime();
      if (Number.isFinite(ms) && ms < cutoffMs) return false;
    }
    const subj = a.exam_subject || "Tổng hợp";
    if (subjectFilter !== "all" && subj !== subjectFilter) return false;
    if (classroomFilter !== "all") {
      const clsIds = examClassesMap.get(a.exam_id) || [];
      if (!clsIds.includes(classroomFilter)) return false;
    }
    return true;
  });

  const totalAttempts = filtered.length;
  let scoreSum = 0;
  let passCount = 0;
  let totalViolations = 0;
  let pendingGrades = 0;

  const bandCounts: Record<GradeBandKey, number> = { gioi: 0, kha: 0, tb: 0, yeu: 0, kem: 0 };
  const trendMap = new Map<string, { sum: number; count: number; dateKey: string }>();
  const subjectMap = new Map<string, { sum: number; pass: number; count: number }>();
  const classMap = new Map<string, { sum: number; pass: number; count: number }>();
  const studentMap = new Map<
    string,
    { name: string; sum: number; count: number; violations: number }
  >();
  const examMap = new Map<
    string,
    { id: string; code: string; title: string; subject: string; sum: number; count: number }
  >();

  for (const a of filtered) {
    const s10 = normalizeScore10(a.score, a.max_score);
    scoreSum += s10;
    if (s10 >= 5) passCount += 1;
    totalViolations += Number(a.violation_count || 0);
    bandCounts[getGradeBandKey(s10)] += 1;

    if (!a.graded_at && a.detail_json && a.detail_json.includes('"type":"essay"')) {
      if (a.detail_json.includes('"is_correct":null')) pendingGrades += 1;
    }

    if (a.submitted_at) {
      const d = new Date(a.submitted_at);
      if (!Number.isNaN(d.getTime())) {
        const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
        const cur = trendMap.get(key) || { sum: 0, count: 0, dateKey: key };
        cur.sum += s10;
        cur.count += 1;
        trendMap.set(key, cur);
      }
    }

    const subj = a.exam_subject || "Tổng hợp";
    const sEntry = subjectMap.get(subj) || { sum: 0, pass: 0, count: 0 };
    sEntry.sum += s10;
    if (s10 >= 5) sEntry.pass += 1;
    sEntry.count += 1;
    subjectMap.set(subj, sEntry);

    const clsIds = examClassesMap.get(a.exam_id) || [];
    if (clsIds.length === 0) {
      const cEntry = classMap.get("Tự do") || { sum: 0, pass: 0, count: 0 };
      cEntry.sum += s10;
      if (s10 >= 5) cEntry.pass += 1;
      cEntry.count += 1;
      classMap.set("Tự do", cEntry);
    } else {
      for (const cid of clsIds) {
        const cName = classNameMap.get(cid) || "Lớp";
        const cEntry = classMap.get(cName) || { sum: 0, pass: 0, count: 0 };
        cEntry.sum += s10;
        if (s10 >= 5) cEntry.pass += 1;
        cEntry.count += 1;
        classMap.set(cName, cEntry);
      }
    }

    const stKey = (a.participant_name || "Ẩn danh").trim().toLowerCase();
    const stEntry = studentMap.get(stKey) || {
      name: a.participant_name || "Ẩn danh",
      sum: 0,
      count: 0,
      violations: 0,
    };
    stEntry.sum += s10;
    stEntry.count += 1;
    stEntry.violations += Number(a.violation_count || 0);
    studentMap.set(stKey, stEntry);

    const eEntry = examMap.get(a.exam_id) || {
      id: a.exam_id,
      code: a.exam_code,
      title: a.exam_title,
      subject: subj,
      sum: 0,
      count: 0,
    };
    eEntry.sum += s10;
    eEntry.count += 1;
    examMap.set(a.exam_id, eEntry);
  }

  const denom = totalAttempts || 1;
  const gradeBands: GradeBandRow[] = [
    { key: "gioi", label: "Giỏi", range_label: "8.0 - 10", count: bandCounts.gioi, pct: totalAttempts ? round1((bandCounts.gioi / denom) * 100) : 0, color_var: "--az-chart-2" },
    { key: "kha", label: "Khá", range_label: "6.5 - < 8.0", count: bandCounts.kha, pct: totalAttempts ? round1((bandCounts.kha / denom) * 100) : 0, color_var: "--az-chart-5" },
    { key: "tb", label: "Trung bình", range_label: "5.0 - < 6.5", count: bandCounts.tb, pct: totalAttempts ? round1((bandCounts.tb / denom) * 100) : 0, color_var: "--az-chart-3" },
    { key: "yeu", label: "Yếu", range_label: "3.5 - < 5.0", count: bandCounts.yeu, pct: totalAttempts ? round1((bandCounts.yeu / denom) * 100) : 0, color_var: "--az-chart-1" },
    { key: "kem", label: "Kém", range_label: "< 3.5", count: bandCounts.kem, pct: totalAttempts ? round1((bandCounts.kem / denom) * 100) : 0, color_var: "--az-chart-4" },
  ];

  const trendSeries = Array.from(trendMap.values())
    .sort((a, b) => a.dateKey.localeCompare(b.dateKey))
    .slice(-30)
    .map((pt) => {
      const [, mm, dd] = pt.dateKey.split("-");
      return {
        label: `${dd}/${mm}`,
        avg10: round2(pt.sum / pt.count),
        attempts: pt.count,
      };
    });

  const bySubject = Array.from(subjectMap.entries())
    .map(([name, v]) => ({
      name,
      avg10: round2(v.sum / v.count),
      passRate: round1((v.pass / v.count) * 100),
      attempts: v.count,
    }))
    .sort((a, b) => b.attempts - a.attempts);

  const byClassroom = Array.from(classMap.entries())
    .map(([name, v]) => ({
      name,
      avg10: round2(v.sum / v.count),
      passRate: round1((v.pass / v.count) * 100),
      attempts: v.count,
    }))
    .sort((a, b) => b.attempts - a.attempts);

  const atRiskStudents = Array.from(studentMap.values())
    .map((s) => ({
      name: s.name,
      attempts: s.count,
      avg10: round2(s.sum / s.count),
      violations: s.violations,
    }))
    .filter((s) => s.avg10 < 5 || s.violations >= 2)
    .sort((a, b) => a.avg10 - b.avg10 || b.violations - a.violations)
    .slice(0, 15);

  const hardestExams = Array.from(examMap.values())
    .map((e) => ({
      id: e.id,
      code: e.code,
      title: e.title,
      subject: e.subject,
      attempts: e.count,
      avg10: round2(e.sum / e.count),
    }))
    .sort((a, b) => a.avg10 - b.avg10)
    .slice(0, 8);

  return NextResponse.json({
    kpis: {
      total_attempts: totalAttempts,
      avg_score10: totalAttempts ? round2(scoreSum / totalAttempts) : 0,
      pass_rate_pct: totalAttempts ? round1((passCount / totalAttempts) * 100) : 0,
      total_violations: totalViolations,
      pending_grades: pendingGrades,
      exam_count: exams.length,
    },
    trend_series: trendSeries,
    grade_bands: gradeBands,
    by_subject: bySubject,
    by_classroom: byClassroom,
    at_risk_students: atRiskStudents,
    hardest_exams: hardestExams,
    filters: { subjects, classrooms: classes },
  });
}
