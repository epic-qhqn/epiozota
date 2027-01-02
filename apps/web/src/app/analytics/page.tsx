"use client";

import { AlertTriangle, BarChart3, CheckCircle2, Clock, ExternalLink, TrendingUp } from "lucide-react";
import dynamic from "next/dynamic";
import Link from "next/link";
import React, { useEffect, useState } from "react";
import { AppShell } from "@/components/layout/AppShell";
import type { GradeBandRow } from "@/lib/exam/examAnalytics";

const ClassComparisonBarChart = dynamic(
  () => import("@/components/charts/EpioCharts").then((m) => m.ClassComparisonBarChart),
  { ssr: false }
);
const GradeBandDonutChart = dynamic(
  () => import("@/components/charts/EpioCharts").then((m) => m.GradeBandDonutChart),
  { ssr: false }
);
const TrendAreaChart = dynamic(
  () => import("@/components/charts/EpioCharts").then((m) => m.TrendAreaChart),
  { ssr: false }
);

interface AnalyticsResponse {
  kpis: {
    total_attempts: number;
    avg_score10: number;
    pass_rate_pct: number;
    total_violations: number;
    pending_grades: number;
    exam_count: number;
  };
  trend_series: { label: string; avg10: number; attempts: number }[];
  grade_bands: GradeBandRow[];
  by_subject: { name: string; avg10: number; passRate: number; attempts: number }[];
  by_classroom: { name: string; avg10: number; passRate: number; attempts: number }[];
  at_risk_students: { name: string; attempts: number; avg10: number; violations: number }[];
  hardest_exams: { id: string; code: string; title: string; subject: string; attempts: number; avg10: number }[];
  filters: { subjects: string[]; classrooms: { id: string; name: string }[] };
}

export default function TeacherAnalyticsPage() {
  const [range, setRange] = useState<"7d" | "30d" | "180d" | "all">("30d");
  const [subject, setSubject] = useState("all");
  const [classroomId, setClassroomId] = useState("all");
  const [compareMode, setCompareMode] = useState<"class" | "subject">("class");
  const [data, setData] = useState<AnalyticsResponse | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    const qs = new URLSearchParams({ range, subject, classroomId });
    fetch(`/api/teacher/analytics?${qs.toString()}`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => setData(d))
      .finally(() => setLoading(false));
  }, [range, subject, classroomId]);

  const compareData = compareMode === "class" ? data?.by_classroom || [] : data?.by_subject || [];

  return (
    <AppShell backHref="/" backLabel="Trang chủ">
      <div className="max-w-6xl mx-auto px-3.5 sm:px-6 py-5 sm:py-7 space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-xl font-bold text-azota-text inline-flex items-center gap-2">
              <BarChart3 className="w-5 h-5 text-azota-purple" />
              <span>Thống kê &amp; Phân tích tổng hợp</span>
            </h1>
            <p className="text-xs text-azota-muted mt-1">
              Theo dõi xu hướng điểm số, so sánh các lớp/môn học và phát hiện sớm học sinh cần hỗ trợ.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-xl bg-azota-card border border-azota-border p-1 text-xs">
              {(
                [
                  { id: "7d", label: "7 ngày" },
                  { id: "30d", label: "30 ngày" },
                  { id: "180d", label: "Học kỳ" },
                  { id: "all", label: "Tất cả" },
                ] as const
              ).map((r) => (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => setRange(r.id)}
                  className={`h-8 px-3 rounded-lg font-semibold transition ${
                    range === r.id
                      ? "bg-azota-purple text-white"
                      : "text-azota-muted hover:text-azota-text"
                  }`}
                >
                  {r.label}
                </button>
              ))}
            </div>

            <select
              aria-label="Lọc theo môn học"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              className="h-10 px-3 rounded-xl bg-azota-card border border-azota-border text-xs text-azota-text"
            >
              <option value="all">Tất cả môn</option>
              {(data?.filters.subjects || []).map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>

            <select
              aria-label="Lọc theo lớp học"
              value={classroomId}
              onChange={(e) => setClassroomId(e.target.value)}
              className="h-10 px-3 rounded-xl bg-azota-card border border-azota-border text-xs text-azota-text"
            >
              <option value="all">Tất cả lớp</option>
              {(data?.filters.classrooms || []).map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        {loading ? (
          <div className="py-16 text-center text-sm text-azota-muted">Đang tổng hợp số liệu...</div>
        ) : !data ? (
          <div className="rounded-2xl bg-azota-card border border-azota-border p-10 text-center text-sm text-azota-muted">
            Không tải được dữ liệu thống kê.
          </div>
        ) : (
          <>
            {/* KPI strip */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
              <div className="rounded-2xl bg-azota-card border border-azota-border p-4 shadow-card">
                <div className="text-xs text-azota-muted">Tổng lượt nộp bài</div>
                <div className="text-2xl font-bold text-azota-text mt-1">{data.kpis.total_attempts}</div>
                <div className="text-[11px] text-azota-muted mt-0.5">Trên {data.kpis.exam_count} đề thi</div>
              </div>
              <div className="rounded-2xl bg-azota-card border border-azota-border p-4 shadow-card">
                <div className="text-xs text-azota-muted">Điểm TB (hệ 10)</div>
                <div className="text-2xl font-bold text-azota-purple mt-1">{data.kpis.avg_score10}</div>
                <div className="text-[11px] text-azota-muted mt-0.5 inline-flex items-center gap-1">
                  <TrendingUp className="w-3 h-3" /> Quy đổi thang 10
                </div>
              </div>
              <div className="rounded-2xl bg-azota-card border border-azota-border p-4 shadow-card">
                <div className="text-xs text-azota-muted">Tỉ lệ đạt (&gt;= 5đ)</div>
                <div className="text-2xl font-bold text-emerald-700 dark:text-emerald-300 mt-1">
                  {data.kpis.pass_rate_pct}%
                </div>
                <div className="text-[11px] text-azota-muted mt-0.5 inline-flex items-center gap-1">
                  <CheckCircle2 className="w-3 h-3" /> Chuẩn trung bình trở lên
                </div>
              </div>
              <div className="rounded-2xl bg-azota-card border border-azota-border p-4 shadow-card">
                <div className="text-xs text-azota-muted">Cảnh báo / Chờ chấm</div>
                <div className="text-2xl font-bold text-amber-700 dark:text-amber-300 mt-1">
                  {data.kpis.total_violations} / {data.kpis.pending_grades}
                </div>
                <div className="text-[11px] text-azota-muted mt-0.5 inline-flex items-center gap-1">
                  <Clock className="w-3 h-3" /> Thoát MH / Tự luận chờ chấm
                </div>
              </div>
            </div>

            {/* Charts */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <section className="rounded-2xl bg-azota-card border border-azota-border p-5 space-y-3 shadow-card">
                <h2 className="text-sm font-bold text-azota-text">Xu hướng điểm TB theo ngày</h2>
                <TrendAreaChart data={data.trend_series} height={240} />
              </section>

              <section className="rounded-2xl bg-azota-card border border-azota-border p-5 space-y-3 shadow-card">
                <h2 className="text-sm font-bold text-azota-text">Phân bố xếp loại toàn bộ bài thi</h2>
                <GradeBandDonutChart bands={data.grade_bands} height={220} />
              </section>

              <section className="lg:col-span-2 rounded-2xl bg-azota-card border border-azota-border p-5 space-y-3 shadow-card">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-sm font-bold text-azota-text">
                    So sánh điểm TB &amp; Tỉ lệ đạt
                  </h2>
                  <div className="inline-flex rounded-xl bg-azota-surfaceSubtle border border-azota-borderSubtle p-0.5 text-xs">
                    <button
                      type="button"
                      onClick={() => setCompareMode("class")}
                      className={`h-8 px-3 rounded-lg font-semibold transition ${
                        compareMode === "class"
                          ? "bg-azota-card text-azota-text shadow-sm"
                          : "text-azota-muted hover:text-azota-text"
                      }`}
                    >
                      Theo lớp học
                    </button>
                    <button
                      type="button"
                      onClick={() => setCompareMode("subject")}
                      className={`h-8 px-3 rounded-lg font-semibold transition ${
                        compareMode === "subject"
                          ? "bg-azota-card text-azota-text shadow-sm"
                          : "text-azota-muted hover:text-azota-text"
                      }`}
                    >
                      Theo môn học
                    </button>
                  </div>
                </div>
                <ClassComparisonBarChart data={compareData} height={260} />
              </section>
            </div>

            {/* Actionable tables */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <section className="rounded-2xl bg-azota-card border border-azota-border overflow-hidden shadow-card">
                <div className="px-5 py-3.5 border-b border-azota-borderSubtle bg-azota-surfaceSubtle flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-rose-500" />
                  <h2 className="text-sm font-bold text-azota-text">
                    Học sinh cần hỗ trợ / Cảnh báo vi phạm
                  </h2>
                </div>
                {data.at_risk_students.length === 0 ? (
                  <div className="p-6 text-center text-xs text-azota-muted">
                    Không có học sinh nào nằm trong nhóm cảnh báo.
                  </div>
                ) : (
                  <table className="w-full text-xs">
                    <thead className="bg-azota-tableHead text-azota-muted">
                      <tr>
                        <th className="px-4 py-2.5 text-left">Học sinh</th>
                        <th className="px-3 py-2.5 text-center">Số bài</th>
                        <th className="px-3 py-2.5 text-center">Điểm TB</th>
                        <th className="px-4 py-2.5 text-center">Thoát MH</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-azota-borderSubtle">
                      {data.at_risk_students.map((st, i) => (
                        <tr key={`${st.name}-${i}`} className="hover:bg-azota-cardHover/40">
                          <td className="px-4 py-2.5 font-semibold text-azota-text">{st.name}</td>
                          <td className="px-3 py-2.5 text-center text-azota-muted">{st.attempts}</td>
                          <td
                            className={`px-3 py-2.5 text-center font-bold ${
                              st.avg10 < 5
                                ? "text-rose-700 dark:text-rose-300"
                                : "text-azota-text"
                            }`}
                          >
                            {st.avg10}
                          </td>
                          <td className="px-4 py-2.5 text-center font-semibold text-amber-700 dark:text-amber-300">
                            {st.violations}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </section>

              <section className="rounded-2xl bg-azota-card border border-azota-border overflow-hidden shadow-card">
                <div className="px-5 py-3.5 border-b border-azota-borderSubtle bg-azota-surfaceSubtle">
                  <h2 className="text-sm font-bold text-azota-text">Đề thi điểm TB thấp nhất</h2>
                </div>
                {data.hardest_exams.length === 0 ? (
                  <div className="p-6 text-center text-xs text-azota-muted">
                    Chưa có bài thi nào để xếp hạng.
                  </div>
                ) : (
                  <table className="w-full text-xs">
                    <thead className="bg-azota-tableHead text-azota-muted">
                      <tr>
                        <th className="px-4 py-2.5 text-left">Đề thi</th>
                        <th className="px-3 py-2.5 text-center">Lượt nộp</th>
                        <th className="px-3 py-2.5 text-center">Điểm TB</th>
                        <th className="px-4 py-2.5 text-right">Mở</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-azota-borderSubtle">
                      {data.hardest_exams.map((ex) => (
                        <tr key={ex.id} className="hover:bg-azota-cardHover/40">
                          <td className="px-4 py-2.5">
                            <div className="font-semibold text-azota-text truncate max-w-[200px]">
                              {ex.title}
                            </div>
                            <div className="text-[10px] text-azota-muted">{ex.subject}</div>
                          </td>
                          <td className="px-3 py-2.5 text-center text-azota-muted">{ex.attempts}</td>
                          <td className="px-3 py-2.5 text-center font-bold text-rose-700 dark:text-rose-300">
                            {ex.avg10}
                          </td>
                          <td className="px-4 py-2.5 text-right">
                            <Link
                              href={`/exams/${ex.id}/attempts?tab=statistics`}
                              className="inline-flex items-center gap-1 text-azota-purple font-medium hover:underline"
                            >
                              Chi tiết <ExternalLink className="w-3 h-3" />
                            </Link>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </section>
            </div>
          </>
        )}
      </div>
    </AppShell>
  );
}
