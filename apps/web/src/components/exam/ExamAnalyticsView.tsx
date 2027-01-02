"use client";

import { AlertTriangle, BarChart3, Clock, Eye, ExternalLink } from "lucide-react";
import Link from "next/link";
import React, { useMemo, useState } from "react";
import {
  CognitiveMasteryBarChart,
  GradeBandDonutChart,
  ScoreDistributionBarChart,
  ScoreVsTimeScatterChart,
} from "@/components/charts/EpioCharts";
import {
  SCORE_BUCKET_LABELS,
  formatDurationShort,
  type ExamAnalyticsSummary,
} from "@/lib/exam/examAnalytics";
import type { CognitiveMasteryRow, QuestionItemAnalysisRow } from "@/lib/exam/itemAnalysis";
import { QuestionPreviewModal, type QuestionPreviewDTO } from "./QuestionPreviewModal";

interface AttemptSummaryRow {
  id: string;
  participant_name: string;
  classroom_id: string;
  classroom_name: string;
  score: number | null;
  max_score: number;
  score10: number;
  duration_seconds: number | null;
  violation_count: number;
  needs_grading?: boolean;
  submitted_at: string;
}

interface AssignedClassItem {
  id: string;
  name: string;
  registered_count: number;
}

export function ExamAnalyticsView({
  examCode,
  analytics,
  attempts,
  assignedClassrooms,
  questionAnalysisByClass,
  cognitiveMastery,
  questionsPreview,
}: {
  examCode: string;
  analytics: ExamAnalyticsSummary;
  attempts: AttemptSummaryRow[];
  assignedClassrooms: AssignedClassItem[];
  questionAnalysisByClass: Record<string, QuestionItemAnalysisRow[]>;
  cognitiveMastery: CognitiveMasteryRow[];
  questionsPreview: QuestionPreviewDTO[];
}) {
  const [itemClassTab, setItemClassTab] = useState<string>("all");
  const [itemSort, setItemSort] = useState<"order" | "hardest" | "dindex">("order");
  const [scoreClassTab, setScoreClassTab] = useState<string>("all");
  const [scoreSort, setScoreSort] = useState<"score_desc" | "name_asc" | "dur_asc">("score_desc");
  const [previewQId, setPreviewQId] = useState<string | null>(null);

  const previewMap = useMemo(() => {
    const m = new Map<string, QuestionPreviewDTO>();
    for (const q of questionsPreview) m.set(q.id, q);
    return m;
  }, [questionsPreview]);

  const classTabs = useMemo(() => {
    const tabs: { id: string; label: string }[] = [{ id: "all", label: "Tất cả" }];
    for (const c of assignedClassrooms) tabs.push({ id: c.id, label: c.name });
    tabs.push({ id: "free", label: "Thí sinh tự do" });
    return tabs;
  }, [assignedClassrooms]);

  const currentItems = useMemo(() => {
    const base = questionAnalysisByClass[itemClassTab] || questionAnalysisByClass.all || [];
    if (itemSort === "hardest") {
      return [...base].sort((a, b) => a.correct_rate - b.correct_rate || b.wrong_count - a.wrong_count);
    }
    if (itemSort === "dindex") {
      return [...base].sort(
        (a, b) => (a.discrimination_index ?? 99) - (b.discrimination_index ?? 99)
      );
    }
    return base;
  }, [questionAnalysisByClass, itemClassTab, itemSort]);

  const mostMissedQuestions = useMemo(() => {
    const all = questionAnalysisByClass.all || [];
    return [...all]
      .filter((q) => q.wrong_count > 0)
      .sort((a, b) => b.wrong_count - a.wrong_count)
      .slice(0, 10);
  }, [questionAnalysisByClass]);

  const classScoresRows = useMemo(() => {
    const list =
      scoreClassTab === "all"
        ? attempts
        : attempts.filter((a) => a.classroom_id === scoreClassTab);
    return [...list].sort((a, b) => {
      if (scoreSort === "name_asc") return a.participant_name.localeCompare(b.participant_name, "vi");
      if (scoreSort === "dur_asc") {
        return (a.duration_seconds ?? 999999) - (b.duration_seconds ?? 999999);
      }
      return Number(b.score ?? 0) - Number(a.score ?? 0);
    });
  }, [attempts, scoreClassTab, scoreSort]);

  const activePreviewQ = previewQId ? previewMap.get(previewQId) || null : null;
  const activePreviewStat = previewQId
    ? currentItems.find((r) => r.question_id === previewQId) || null
    : null;

  return (
    <div className="space-y-6">
      {/* VUNG 1: Chi so thong ke co ban */}
      <section className="space-y-3" aria-label="Chỉ số thống kê cơ bản">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-bold text-azota-text inline-flex items-center gap-2">
            <BarChart3 className="w-4 h-4 text-azota-purple" />
            <span>1. Chỉ số thống kê cơ bản</span>
          </h2>
          {analytics.avg_duration_sec !== null && (
            <span className="text-xs text-azota-muted inline-flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5" />
              Thời gian TB: <strong className="text-azota-text">{formatDurationShort(analytics.avg_duration_sec)}</strong>
              <span>
                (nhanh nhất {formatDurationShort(analytics.fastest_sec)} - chậm nhất{" "}
                {formatDurationShort(analytics.slowest_sec)})
              </span>
            </span>
          )}
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2.5">
          {[
            { label: "Đăng ký thi", value: analytics.total_registered, cls: "text-azota-text" },
            { label: "Tổng lượt làm", value: analytics.total_attempts, cls: "text-azota-text" },
            { label: "Chưa thi", value: analytics.unsubmitted_count, cls: "text-azota-muted" },
            { label: "Điểm < 1", value: analytics.lt1_count, cls: "text-rose-700 dark:text-rose-300" },
            {
              label: "Điểm >= 5",
              value: `${analytics.gte5_count} (${analytics.pass_rate_pct}%)`,
              cls: "text-emerald-700 dark:text-emerald-300",
            },
            { label: "Điểm TB (10)", value: analytics.avg10, cls: "text-azota-purple" },
            { label: "Trung vị (Med)", value: analytics.median10, cls: "text-blue-700 dark:text-blue-300" },
            { label: "Độ lệch chuẩn", value: analytics.std_dev10, cls: "text-amber-700 dark:text-amber-300" },
          ].map((kpi) => (
            <div
              key={kpi.label}
              className="rounded-xl bg-azota-card border border-azota-border p-3 shadow-card"
            >
              <div className="text-[11px] text-azota-muted truncate">{kpi.label}</div>
              <div className={`text-lg font-bold mt-1 leading-tight ${kpi.cls}`}>{kpi.value}</div>
            </div>
          ))}
        </div>
      </section>

      {/* VUNG 2: Pho diem + Xep loai VN + Thoi gian + Muc do nhan thuc */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-4" aria-label="Phổ điểm và xếp loại">
        <div className="rounded-2xl bg-azota-card border border-azota-border p-5 space-y-3 shadow-card">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-azota-text">2. Phổ điểm (quy đổi thang 10)</h2>
            <span className="text-xs text-azota-muted">
              Mode:{" "}
              <strong className="text-azota-purple">
                {analytics.mode_score10}đ ({analytics.mode_count} bài)
              </strong>
            </span>
          </div>
          <ScoreDistributionBarChart buckets={analytics.buckets} height={240} />
          <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-azota-muted pt-1 border-t border-azota-borderSubtle">
            <span>P25: <strong className="text-azota-text">{analytics.p25_10}</strong></span>
            <span>P50 (Trung vị): <strong className="text-azota-text">{analytics.median10}</strong></span>
            <span>P75: <strong className="text-azota-text">{analytics.p75_10}</strong></span>
            <span>Cao nhất: <strong className="text-azota-text">{analytics.max}</strong></span>
            <span>Thấp nhất: <strong className="text-azota-text">{analytics.min}</strong></span>
          </div>
        </div>

        <div className="rounded-2xl bg-azota-card border border-azota-border p-5 space-y-3 shadow-card">
          <h2 className="text-sm font-bold text-azota-text">Phân bố xếp loại (chuẩn VN)</h2>
          <GradeBandDonutChart bands={analytics.grade_bands} height={220} />
        </div>

        <div className="rounded-2xl bg-azota-card border border-azota-border p-5 space-y-3 shadow-card">
          <h2 className="text-sm font-bold text-azota-text">Tương quan Điểm &amp; Thời gian làm bài</h2>
          <ScoreVsTimeScatterChart points={analytics.score_vs_time} height={230} />
        </div>

        <div className="rounded-2xl bg-azota-card border border-azota-border p-5 space-y-3 shadow-card">
          <h2 className="text-sm font-bold text-azota-text">Mức độ làm đúng theo nhận thức</h2>
          <CognitiveMasteryBarChart rows={cognitiveMastery} height={230} />
        </div>
      </section>

      {/* VUNG 3: Bang tan so theo Lop + Thi sinh tu do + Tong */}
      <section className="rounded-2xl bg-azota-card border border-azota-border overflow-hidden shadow-card">
        <div className="px-5 py-3.5 border-b border-azota-borderSubtle flex items-center justify-between gap-2 bg-azota-surfaceSubtle">
          <h2 className="text-sm font-bold text-azota-text">3. Bảng tần số theo lớp</h2>
          <span className="text-[11px] text-azota-muted">SL / % trên từng mốc điểm thang 10</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-[11px] min-w-[1080px] border-collapse">
            <thead className="bg-azota-tableHead text-azota-muted">
              <tr>
                <th rowSpan={2} className="text-left px-3 py-2 border-r border-azota-borderSubtle sticky left-0 bg-azota-tableHead z-10 min-w-[150px]">
                  Lớp
                </th>
                <th rowSpan={2} className="px-2 py-2 border-r border-azota-borderSubtle text-center">
                  Đăng ký
                </th>
                <th rowSpan={2} className="px-2 py-2 border-r border-azota-borderSubtle text-center">
                  Dự thi
                </th>
                {SCORE_BUCKET_LABELS.map((lbl) => (
                  <th
                    key={lbl}
                    colSpan={2}
                    className="px-1.5 py-1.5 border-r border-b border-azota-borderSubtle text-center whitespace-nowrap"
                  >
                    {lbl}
                  </th>
                ))}
                <th colSpan={2} className="px-2 py-1.5 border-b border-azota-borderSubtle text-center whitespace-nowrap text-emerald-700 dark:text-emerald-300">
                  Trên TB (&gt;=5)
                </th>
              </tr>
              <tr>
                {SCORE_BUCKET_LABELS.map((lbl) => (
                  <React.Fragment key={`sub-${lbl}`}>
                    <th className="px-1 py-1 text-center font-medium">SL</th>
                    <th className="px-1 py-1 text-center font-medium border-r border-azota-borderSubtle">%</th>
                  </React.Fragment>
                ))}
                <th className="px-1.5 py-1 text-center font-medium text-emerald-700 dark:text-emerald-300">SL</th>
                <th className="px-1.5 py-1 text-center font-medium text-emerald-700 dark:text-emerald-300">%</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-azota-borderSubtle">
              {analytics.class_frequency.map((fr) => (
                <tr
                  key={fr.classroom_id}
                  className={
                    fr.is_total
                      ? "bg-azota-surfaceSubtle font-bold text-azota-text"
                      : "hover:bg-azota-cardHover/50 text-azota-text"
                  }
                >
                  <td
                    className={`px-3 py-2 border-r border-azota-borderSubtle sticky left-0 z-10 ${
                      fr.is_total ? "bg-azota-surfaceSubtle" : "bg-azota-card"
                    }`}
                  >
                    {fr.classroom_name}
                  </td>
                  <td className="px-2 py-2 text-center border-r border-azota-borderSubtle">{fr.registered}</td>
                  <td className="px-2 py-2 text-center border-r border-azota-borderSubtle">{fr.attempted}</td>
                  {fr.buckets.map((b, i) => (
                    <React.Fragment key={`${fr.classroom_id}-b${i}`}>
                      <td className={`px-1 py-2 text-center ${b.count > 0 ? "font-semibold" : "text-azota-muted"}`}>
                        {b.count}
                      </td>
                      <td className="px-1 py-2 text-center text-azota-muted border-r border-azota-borderSubtle">
                        {b.pct}%
                      </td>
                    </React.Fragment>
                  ))}
                  <td className="px-1.5 py-2 text-center font-semibold text-emerald-700 dark:text-emerald-300">
                    {fr.pass_count}
                  </td>
                  <td className="px-1.5 py-2 text-center font-semibold text-emerald-700 dark:text-emerald-300">
                    {fr.pass_pct}%
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* VUNG 4: Bang thong ke ty le dung sai + D-index + Phan bo A/B/C/D + Xem cau hoi */}
      <section className="rounded-2xl bg-azota-card border border-azota-border overflow-hidden shadow-card">
        <div className="px-5 py-3.5 border-b border-azota-borderSubtle flex flex-wrap items-center justify-between gap-3 bg-azota-surfaceSubtle">
          <h2 className="text-sm font-bold text-azota-text">4. Bảng thống kê tỷ lệ đúng sai</h2>
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-lg bg-azota-card border border-azota-border p-0.5 text-[11px]">
              {classTabs.map((ct) => (
                <button
                  key={ct.id}
                  type="button"
                  onClick={() => setItemClassTab(ct.id)}
                  className={`px-2.5 py-1 rounded-md font-semibold transition ${
                    itemClassTab === ct.id ? "bg-azota-purple text-white" : "text-azota-muted hover:text-azota-text"
                  }`}
                >
                  {ct.label}
                </button>
              ))}
            </div>
            <select
              aria-label="Sắp xếp câu hỏi"
              value={itemSort}
              onChange={(e) => setItemSort(e.target.value as "order" | "hardest" | "dindex")}
              className="h-8 px-2.5 rounded-lg bg-azota-card border border-azota-border text-[11px] text-azota-text"
            >
              <option value="order">Theo thứ tự đề</option>
              <option value="hardest">Khó nhất trước</option>
              <option value="dindex">Phân cách (D) thấp trước</option>
            </select>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs min-w-[920px]">
            <thead className="bg-azota-tableHead text-azota-muted">
              <tr>
                <th className="px-3 py-2.5 text-center w-14">STT</th>
                <th className="px-3 py-2.5 text-left min-w-[200px]">Câu hỏi</th>
                <th className="px-2 py-2.5 text-center">Dự thi</th>
                <th className="px-2 py-2.5 text-center">Đã làm</th>
                <th className="px-2 py-2.5 text-center">Chưa làm</th>
                <th className="px-2 py-2.5 text-center text-emerald-700 dark:text-emerald-300">Đúng</th>
                <th className="px-2 py-2.5 text-center text-rose-700 dark:text-rose-300">Sai</th>
                <th className="px-2 py-2.5 text-center">Tỉ lệ đúng</th>
                <th className="px-3 py-2.5 text-left min-w-[160px]">Phân bố chọn</th>
                <th className="px-2 py-2.5 text-center">D-index</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-azota-borderSubtle">
              {currentItems.map((row, idx) => (
                <tr key={row.question_id} className="hover:bg-azota-cardHover/40">
                  <td className="px-3 py-2.5 text-center text-azota-muted">{idx + 1}</td>
                  <td className="px-3 py-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <span className="font-bold text-azota-text mr-1.5">Câu {row.display_number}</span>
                        {row.cognitive_level && (
                          <span className="px-1.5 py-0.5 rounded bg-azota-pill text-[10px] font-semibold text-azota-muted mr-1.5">
                            {row.cognitive_level}
                          </span>
                        )}
                        <div className="text-[11px] text-azota-muted truncate max-w-[260px]">
                          {row.stem_preview || "(Không có văn bản)"}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setPreviewQId(row.question_id)}
                        className="h-8 px-2.5 rounded-lg border border-azota-border bg-azota-canvas hover:bg-azota-cardHover text-[11px] font-medium text-azota-purple inline-flex items-center gap-1 shrink-0"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>Xem câu hỏi</span>
                      </button>
                    </div>
                  </td>
                  <td className="px-2 py-2.5 text-center text-azota-text">{row.total_attempts}</td>
                  <td className="px-2 py-2.5 text-center text-azota-text">{row.answered_count}</td>
                  <td className="px-2 py-2.5 text-center text-azota-muted">{row.unanswered_count}</td>
                  <td className="px-2 py-2.5 text-center font-semibold text-emerald-700 dark:text-emerald-300">
                    {row.correct_count}
                  </td>
                  <td className="px-2 py-2.5 text-center font-semibold text-rose-700 dark:text-rose-300">
                    {row.wrong_count}
                  </td>
                  <td className="px-2 py-2.5 text-center font-bold text-azota-text">
                    {row.total_attempts > 0 ? `${row.correct_rate}%` : "-"}
                  </td>
                  <td className="px-3 py-2.5">
                    {row.choice_distribution?.length > 0 && row.total_attempts > 0 ? (
                      <div className="flex flex-wrap gap-1">
                        {row.choice_distribution.map((cd) => (
                          <span
                            key={cd.key}
                            className={`px-1.5 py-0.5 rounded text-[10px] font-mono ${
                              cd.is_correct
                                ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-bold"
                                : "bg-azota-surfaceSubtle text-azota-muted"
                            }`}
                          >
                            {cd.key}:{cd.pct}%
                          </span>
                        ))}
                      </div>
                    ) : (
                      <span className="text-azota-muted">{row.top_wrong_choice || "-"}</span>
                    )}
                  </td>
                  <td className="px-2 py-2.5 text-center font-mono">
                    {row.discrimination_index === null ? (
                      <span className="text-azota-muted">-</span>
                    ) : (
                      <span
                        className={
                          row.discrimination_index >= 0.3
                            ? "text-emerald-700 dark:text-emerald-300 font-bold"
                            : row.discrimination_index >= 0.1
                              ? "text-amber-700 dark:text-amber-300 font-semibold"
                              : "text-rose-700 dark:text-rose-300 font-semibold"
                        }
                        title="Chỉ số phân cách (nhóm 27% cao - 27% thấp)"
                      >
                        {row.discrimination_index}
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* VUNG 5: Danh sach cau hoi hay tra loi sai */}
      <section className="rounded-2xl bg-azota-card border border-azota-border overflow-hidden shadow-card">
        <div className="px-5 py-3.5 border-b border-azota-borderSubtle flex items-center gap-2 bg-azota-surfaceSubtle">
          <AlertTriangle className="w-4 h-4 text-rose-500" />
          <h2 className="text-sm font-bold text-azota-text">5. Danh sách câu hỏi hay trả lời sai</h2>
        </div>
        {mostMissedQuestions.length === 0 ? (
          <div className="p-6 text-center text-xs text-azota-muted">Chưa có dữ liệu câu trả lời sai.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-azota-tableHead text-azota-muted">
                <tr>
                  <th className="px-4 py-2.5 text-center w-14">STT</th>
                  <th className="px-4 py-2.5 text-left w-24">Câu</th>
                  <th className="px-4 py-2.5 text-left">Nội dung câu hỏi</th>
                  <th className="px-4 py-2.5 text-center w-28">Số HS sai</th>
                  <th className="px-4 py-2.5 text-right w-32">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-azota-borderSubtle">
                {mostMissedQuestions.map((q, i) => (
                  <tr key={q.question_id} className="hover:bg-azota-cardHover/40">
                    <td className="px-4 py-2.5 text-center text-azota-muted">{i + 1}</td>
                    <td className="px-4 py-2.5 font-bold text-azota-text">Câu {q.display_number}</td>
                    <td className="px-4 py-2.5 text-azota-text truncate max-w-md">{q.stem_preview}</td>
                    <td className="px-4 py-2.5 text-center font-bold text-rose-700 dark:text-rose-300">
                      {q.wrong_count}
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      <button
                        type="button"
                        onClick={() => setPreviewQId(q.question_id)}
                        className="h-8 px-2.5 rounded-lg border border-azota-border text-azota-purple hover:bg-azota-pill text-[11px] font-medium"
                      >
                        Xem câu hỏi
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* VUNG 6: Bang diem chia theo Lop */}
      <section className="rounded-2xl bg-azota-card border border-azota-border overflow-hidden shadow-card">
        <div className="px-5 py-3.5 border-b border-azota-borderSubtle flex flex-wrap items-center justify-between gap-3 bg-azota-surfaceSubtle">
          <h2 className="text-sm font-bold text-azota-text">6. Bảng điểm theo lớp</h2>
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-lg bg-azota-card border border-azota-border p-0.5 text-[11px]">
              {classTabs.map((ct) => (
                <button
                  key={`sc-${ct.id}`}
                  type="button"
                  onClick={() => setScoreClassTab(ct.id)}
                  className={`px-2.5 py-1 rounded-md font-semibold transition ${
                    scoreClassTab === ct.id ? "bg-azota-purple text-white" : "text-azota-muted hover:text-azota-text"
                  }`}
                >
                  {ct.label}
                </button>
              ))}
            </div>
            <select
              aria-label="Sắp xếp bảng điểm"
              value={scoreSort}
              onChange={(e) => setScoreSort(e.target.value as "score_desc" | "name_asc" | "dur_asc")}
              className="h-8 px-2.5 rounded-lg bg-azota-card border border-azota-border text-[11px] text-azota-text"
            >
              <option value="score_desc">Điểm cao đến thấp</option>
              <option value="name_asc">Tên A - Z</option>
              <option value="dur_asc">Nhanh nhất trước</option>
            </select>
          </div>
        </div>
        {classScoresRows.length === 0 ? (
          <div className="p-6 text-center text-xs text-azota-muted">Chưa có học sinh dự thi trong nhóm này.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs min-w-[640px]">
              <thead className="bg-azota-tableHead text-azota-muted">
                <tr>
                  <th className="px-4 py-2.5 text-center w-14">STT</th>
                  <th className="px-4 py-2.5 text-left">Họ và tên</th>
                  <th className="px-4 py-2.5 text-left">Lớp</th>
                  <th className="px-4 py-2.5 text-center">Thời gian</th>
                  <th className="px-4 py-2.5 text-center">Điểm</th>
                  <th className="px-4 py-2.5 text-right">Chi tiết</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-azota-borderSubtle">
                {classScoresRows.map((a, idx) => (
                  <tr key={a.id} className="hover:bg-azota-cardHover/40">
                    <td className="px-4 py-2.5 text-center text-azota-muted">{idx + 1}</td>
                    <td className="px-4 py-2.5 font-semibold text-azota-text">{a.participant_name}</td>
                    <td className="px-4 py-2.5 text-azota-muted">{a.classroom_name}</td>
                    <td className="px-4 py-2.5 text-center text-azota-muted">
                      {formatDurationShort(a.duration_seconds)}
                    </td>
                    <td className="px-4 py-2.5 text-center font-bold text-amber-700 dark:text-amber-300">
                      {a.score ?? 0}/{a.max_score}
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      <Link
                        href={`/exam/${examCode}/result/${a.id}?grade=1`}
                        className="inline-flex items-center gap-1 text-azota-purple font-medium hover:underline"
                      >
                        Xem <ExternalLink className="w-3 h-3" />
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <QuestionPreviewModal
        question={activePreviewQ}
        stat={activePreviewStat}
        onClose={() => setPreviewQId(null)}
      />
    </div>
  );
}
