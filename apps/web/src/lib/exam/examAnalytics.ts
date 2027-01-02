export interface AttemptAnalyticsInput {
  id: string;
  user_id?: string | null;
  participant_name: string;
  score: number | null;
  max_score: number;
  started_at?: string | null;
  submitted_at?: string | null;
  status?: string;
  violation_count?: number;
  classroom_id?: string | null;
  classroom_name?: string | null;
}

export interface ClassroomRosterSummary {
  id: string;
  name: string;
  registered_count: number;
  student_user_ids: string[];
  student_names_lower: string[];
}

export interface ScoreBucket {
  label: string;
  count: number;
  pct: number;
}

export type GradeBandKey = "gioi" | "kha" | "tb" | "yeu" | "kem";

export interface GradeBandRow {
  key: GradeBandKey;
  label: string;
  range_label: string;
  count: number;
  pct: number;
  color_var: string;
}

export interface ClassFrequencyRow {
  classroom_id: string;
  classroom_name: string;
  is_total?: boolean;
  registered: number;
  attempted: number;
  buckets: { count: number; pct: number }[];
  pass_count: number;
  pass_pct: number;
}

export interface ScoreVsTimePoint {
  attempt_id: string;
  name: string;
  score10: number;
  duration_min: number;
}

export interface ExamAnalyticsSummary {
  total_registered: number;
  total_attempts: number;
  unsubmitted_count: number;
  avg: number;
  avg10: number;
  median10: number;
  std_dev10: number;
  p25_10: number;
  p75_10: number;
  min: number;
  max: number;
  mode_score10: number;
  mode_count: number;
  lt1_count: number;
  gte5_count: number;
  pass_rate_pct: number;
  total_violations: number;
  avg_duration_sec: number | null;
  median_duration_sec: number | null;
  fastest_sec: number | null;
  slowest_sec: number | null;
  buckets: ScoreBucket[];
  grade_bands: GradeBandRow[];
  score_vs_time: ScoreVsTimePoint[];
  class_frequency: ClassFrequencyRow[];
}

export const SCORE_BUCKET_LABELS = [
  "< 1",
  "< 2",
  "< 3",
  "< 4",
  "< 5",
  "< 6",
  "< 7",
  "< 8",
  "< 9",
  "<= 10",
] as const;

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

export function normalizeScore10(score: number | null | undefined, maxScore: number | null | undefined): number {
  const s = Number(score ?? 0);
  const m = Number(maxScore ?? 10);
  if (!Number.isFinite(s) || !Number.isFinite(m) || m <= 0) return 0;
  return Math.max(0, Math.min(10, (s / m) * 10));
}

export function getGradeBandKey(score10: number): GradeBandKey {
  if (score10 >= 8) return "gioi";
  if (score10 >= 6.5) return "kha";
  if (score10 >= 5) return "tb";
  if (score10 >= 3.5) return "yeu";
  return "kem";
}

export function getGradeBandLabel(score10: number): string {
  const key = getGradeBandKey(score10);
  if (key === "gioi") return "Giỏi";
  if (key === "kha") return "Khá";
  if (key === "tb") return "Trung bình";
  if (key === "yeu") return "Yếu";
  return "Kém";
}

export function computeDurationSeconds(
  startedAt?: string | null,
  submittedAt?: string | null
): number | null {
  if (!startedAt || !submittedAt) return null;
  const startMs = new Date(startedAt).getTime();
  const endMs = new Date(submittedAt).getTime();
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs < startMs) return null;
  return Math.round((endMs - startMs) / 1000);
}

export function formatDurationShort(sec: number | null | undefined): string {
  if (sec === null || sec === undefined || !Number.isFinite(sec) || sec < 0) return "-";
  const total = Math.round(sec);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  if (h > 0) return `${h}g ${m}p`;
  if (m > 0) return `${m}p ${String(s).padStart(2, "0")}s`;
  return `${s}s`;
}

function percentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  if (sorted.length === 1) return sorted[0];
  const idx = (sorted.length - 1) * p;
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  if (lo === hi) return sorted[lo];
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (idx - lo);
}

export function resolveAttemptClassroom(
  attempt: { user_id?: string | null; participant_name: string },
  rosters: ClassroomRosterSummary[]
): { id: string; name: string } {
  const normName = (attempt.participant_name || "").trim().toLowerCase();
  if (attempt.user_id) {
    for (const r of rosters) {
      if (r.student_user_ids.includes(attempt.user_id)) {
        return { id: r.id, name: r.name };
      }
    }
  }
  if (normName) {
    for (const r of rosters) {
      if (r.student_names_lower.includes(normName)) {
        return { id: r.id, name: r.name };
      }
    }
  }
  return { id: "free", name: "Thí sinh tự do" };
}

function bucketIndex(score10: number): number {
  if (score10 >= 9) return 9;
  return Math.max(0, Math.min(8, Math.floor(score10)));
}

export function computeExamAnalytics(
  attempts: AttemptAnalyticsInput[],
  rosters: ClassroomRosterSummary[] = []
): ExamAnalyticsSummary {
  const submitted = attempts.filter((a) => !a.status || a.status === "submitted");
  const totalRegistered = rosters.reduce((acc, r) => acc + r.registered_count, 0);
  const count = submitted.length;
  const totalViolations = submitted.reduce((acc, a) => acc + Number(a.violation_count || 0), 0);

  const emptyBands: GradeBandRow[] = [
    { key: "gioi", label: "Giỏi", range_label: "8.0 - 10", count: 0, pct: 0, color_var: "--az-chart-2" },
    { key: "kha", label: "Khá", range_label: "6.5 - < 8.0", count: 0, pct: 0, color_var: "--az-chart-5" },
    { key: "tb", label: "Trung bình", range_label: "5.0 - < 6.5", count: 0, pct: 0, color_var: "--az-chart-3" },
    { key: "yeu", label: "Yếu", range_label: "3.5 - < 5.0", count: 0, pct: 0, color_var: "--az-chart-1" },
    { key: "kem", label: "Kém", range_label: "< 3.5", count: 0, pct: 0, color_var: "--az-chart-4" },
  ];

  const makeFreqRow = (
    classroomId: string,
    classroomName: string,
    registered: number,
    list: AttemptAnalyticsInput[],
    isTotal = false
  ): ClassFrequencyRow => {
    const bCounts = Array(10).fill(0) as number[];
    let passCount = 0;
    for (const a of list) {
      const s10 = normalizeScore10(a.score, a.max_score);
      bCounts[bucketIndex(s10)] += 1;
      if (s10 >= 5) passCount += 1;
    }
    const denom = list.length || 1;
    return {
      classroom_id: classroomId,
      classroom_name: classroomName,
      is_total: isTotal,
      registered,
      attempted: list.length,
      buckets: bCounts.map((c) => ({ count: c, pct: list.length > 0 ? round1((c / denom) * 100) : 0 })),
      pass_count: passCount,
      pass_pct: list.length > 0 ? round1((passCount / denom) * 100) : 0,
    };
  };

  if (count === 0) {
    const freqRows: ClassFrequencyRow[] = rosters.map((r) =>
      makeFreqRow(r.id, r.name, r.registered_count, [])
    );
    if (freqRows.length === 0) {
      freqRows.push(makeFreqRow("free", "Thí sinh tự do", 0, []));
    }
    freqRows.push(makeFreqRow("total", "Tổng", totalRegistered, [], true));
    return {
      total_registered: totalRegistered,
      total_attempts: 0,
      unsubmitted_count: totalRegistered,
      avg: 0,
      avg10: 0,
      median10: 0,
      std_dev10: 0,
      p25_10: 0,
      p75_10: 0,
      min: 0,
      max: 0,
      mode_score10: 0,
      mode_count: 0,
      lt1_count: 0,
      gte5_count: 0,
      pass_rate_pct: 0,
      total_violations: 0,
      avg_duration_sec: null,
      median_duration_sec: null,
      fastest_sec: null,
      slowest_sec: null,
      buckets: SCORE_BUCKET_LABELS.map((label) => ({ label, count: 0, pct: 0 })),
      grade_bands: emptyBands,
      score_vs_time: [],
      class_frequency: freqRows,
    };
  }

  const rawScores = submitted.map((a) => Number(a.score ?? 0));
  const scores10 = submitted.map((a) => normalizeScore10(a.score, a.max_score));
  const sorted10 = [...scores10].sort((a, b) => a - b);

  const avg = round2(rawScores.reduce((acc, s) => acc + s, 0) / count);
  const avg10Raw = scores10.reduce((acc, s) => acc + s, 0) / count;
  const avg10 = round2(avg10Raw);
  const median10 = round2(percentile(sorted10, 0.5));
  const p25_10 = round2(percentile(sorted10, 0.25));
  const p75_10 = round2(percentile(sorted10, 0.75));
  const variance = scores10.reduce((acc, s) => acc + (s - avg10Raw) ** 2, 0) / count;
  const stdDev10 = round2(Math.sqrt(variance));

  const bucketCounts = Array(10).fill(0) as number[];
  const bandCounts: Record<GradeBandKey, number> = {
    gioi: 0,
    kha: 0,
    tb: 0,
    yeu: 0,
    kem: 0,
  };
  const freqMap = new Map<number, number>();
  let lt1 = 0;
  let gte5 = 0;

  const durations: number[] = [];
  const scoreVsTime: ScoreVsTimePoint[] = [];

  for (let i = 0; i < submitted.length; i++) {
    const a = submitted[i];
    const s10 = scores10[i];
    bucketCounts[bucketIndex(s10)] += 1;
    bandCounts[getGradeBandKey(s10)] += 1;
    if (s10 < 1) lt1 += 1;
    if (s10 >= 5) gte5 += 1;
    const rounded = Math.round(s10 * 4) / 4;
    freqMap.set(rounded, (freqMap.get(rounded) || 0) + 1);

    const dur = computeDurationSeconds(a.started_at, a.submitted_at);
    if (dur !== null && dur > 0) {
      durations.push(dur);
      scoreVsTime.push({
        attempt_id: a.id,
        name: a.participant_name,
        score10: round2(s10),
        duration_min: round1(dur / 60),
      });
    }
  }

  let modeScore10 = 0;
  let modeCount = 0;
  freqMap.forEach((c, score) => {
    if (c > modeCount || (c === modeCount && score > modeScore10)) {
      modeCount = c;
      modeScore10 = score;
    }
  });

  const sortedDur = [...durations].sort((a, b) => a - b);
  const avgDurationSec =
    sortedDur.length > 0
      ? Math.round(sortedDur.reduce((acc, d) => acc + d, 0) / sortedDur.length)
      : null;
  const medianDurationSec =
    sortedDur.length > 0 ? Math.round(percentile(sortedDur, 0.5)) : null;

  // Group attempts by classroom for frequency table
  const byClass = new Map<string, AttemptAnalyticsInput[]>();
  const freeAttempts: AttemptAnalyticsInput[] = [];
  for (const a of submitted) {
    const resolved = a.classroom_id
      ? { id: a.classroom_id, name: a.classroom_name || "Thí sinh tự do" }
      : resolveAttemptClassroom(a, rosters);
    if (resolved.id === "free") {
      freeAttempts.push(a);
    } else {
      const arr = byClass.get(resolved.id) || [];
      arr.push(a);
      byClass.set(resolved.id, arr);
    }
  }

  const classFrequency: ClassFrequencyRow[] = rosters.map((r) =>
    makeFreqRow(r.id, r.name, r.registered_count, byClass.get(r.id) || [])
  );
  if (freeAttempts.length > 0 || classFrequency.length === 0) {
    classFrequency.push(makeFreqRow("free", "Thí sinh tự do", 0, freeAttempts));
  }
  classFrequency.push(makeFreqRow("total", "Tổng", totalRegistered, submitted, true));

  const uniqueRegisteredSubmitted =
    totalRegistered > 0
      ? Math.min(totalRegistered, submitted.length - freeAttempts.length)
      : 0;

  return {
    total_registered: totalRegistered,
    total_attempts: count,
    unsubmitted_count: Math.max(0, totalRegistered - uniqueRegisteredSubmitted),
    avg,
    avg10,
    median10,
    std_dev10: stdDev10,
    p25_10,
    p75_10,
    min: round2(Math.min(...rawScores)),
    max: round2(Math.max(...rawScores)),
    mode_score10: modeScore10,
    mode_count: modeCount,
    lt1_count: lt1,
    gte5_count: gte5,
    pass_rate_pct: round1((gte5 / count) * 100),
    total_violations: totalViolations,
    avg_duration_sec: avgDurationSec,
    median_duration_sec: medianDurationSec,
    fastest_sec: sortedDur.length > 0 ? sortedDur[0] : null,
    slowest_sec: sortedDur.length > 0 ? sortedDur[sortedDur.length - 1] : null,
    buckets: SCORE_BUCKET_LABELS.map((label, i) => ({
      label,
      count: bucketCounts[i],
      pct: round1((bucketCounts[i] / count) * 100),
    })),
    grade_bands: emptyBands.map((b) => ({
      ...b,
      count: bandCounts[b.key],
      pct: round1((bandCounts[b.key] / count) * 100),
    })),
    score_vs_time: scoreVsTime.slice(0, 200),
    class_frequency: classFrequency,
  };
}
