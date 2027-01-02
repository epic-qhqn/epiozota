"use client";

import {
  AlertTriangle,
  BarChart3,
  Check,
  Copy,
  Download,
  ExternalLink,
  Search,
  Settings2,
  Target,
  Trash2,
  Trophy,
  Users,
  X,
} from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import React, { useEffect, useMemo, useState } from "react";
import { AppShell } from "@/components/layout/AppShell";

interface ViolationEntry {
  at: string;
  reason: string;
}

interface AttemptRow {
  id: string;
  participant_name: string;
  score: number | null;
  max_score: number;
  violation_count: number;
  violation_log?: ViolationEntry[];
  essay_count?: number;
  needs_grading?: boolean;
  graded_at?: string | null;
  submitted_at: string;
}

interface QuestionAnalysisRow {
  question_id: string;
  display_number: string;
  global_index: number;
  type: string;
  stem_preview: string;
  total_attempts: number;
  correct_count: number;
  wrong_count: number;
  unanswered_count: number;
  correct_rate: number;
  difficulty: "hard" | "medium" | "easy" | "ungraded";
  top_wrong_choice: string | null;
}

export default function ExamAttemptsPage() {
  const params = useParams<{ id: string }>();
  const [attempts, setAttempts] = useState<AttemptRow[]>([]);
  const [questionAnalysis, setQuestionAnalysis] = useState<QuestionAnalysisRow[]>([]);
  const [analysisSort, setAnalysisSort] = useState<"order" | "hardest">("order");
  const [examTitle, setExamTitle] = useState("");
  const [examCode, setExamCode] = useState("");
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [tab, setTab] = useState<"list" | "leaderboard" | "distribution" | "analysis">("list");
  const [onlyNeedsGrading, setOnlyNeedsGrading] = useState(false);
  const [violationModal, setViolationModal] = useState<AttemptRow | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    fetch(`/api/exams/${params.id}/attempts`)
      .then((r) => r.json())
      .then((d) => {
        setAttempts(d.attempts || []);
        setQuestionAnalysis(d.question_analysis || []);
        setExamTitle(d.exam_title || "");
        setExamCode(d.exam_code || "");
      })
      .finally(() => setLoading(false));
  }, [params.id]);

  const stats = useMemo(() => {
    if (attempts.length === 0) {
      return { count: 0, avg: 0, max: 0, min: 0, totalViolations: 0 };
    }
    const scores = attempts.map((a) => Number(a.score ?? 0));
    const sum = scores.reduce((acc, s) => acc + s, 0);
    const totalViolations = attempts.reduce((acc, a) => acc + Number(a.violation_count || 0), 0);
    return {
      count: attempts.length,
      avg: Math.round((sum / attempts.length) * 100) / 100,
      max: Math.max(...scores),
      min: Math.min(...scores),
      totalViolations,
    };
  }, [attempts]);

  const distribution = useMemo(() => {
    const labels = ["< 1", "< 2", "< 3", "< 4", "< 5", "< 6", "< 7", "< 8", "< 9", "≤ 10"];
    const counts = Array(10).fill(0) as number[];
    let lt1 = 0;
    let gte5 = 0;
    const freqMap = new Map<number, number>();

    for (const a of attempts) {
      const raw = Number(a.score ?? 0);
      const maxS = Number(a.max_score || 10);
      const norm = maxS > 0 ? Math.max(0, Math.min(10, (raw / maxS) * 10)) : 0;
      const rounded = Math.round(norm * 4) / 4;
      freqMap.set(rounded, (freqMap.get(rounded) || 0) + 1);
      if (norm < 1) lt1 += 1;
      if (norm >= 5) gte5 += 1;
      const idx = norm >= 9 ? 9 : Math.floor(norm);
      counts[Math.max(0, Math.min(9, idx))] += 1;
    }

    let modeScore = 0;
    let modeCount = 0;
    freqMap.forEach((c, s) => {
      if (c > modeCount) {
        modeCount = c;
        modeScore = s;
      }
    });

    const maxBucket = Math.max(1, ...counts);
    const total = attempts.length || 1;
    return {
      buckets: labels.map((label, i) => ({
        label,
        count: counts[i],
        pct: Math.round((counts[i] / total) * 1000) / 10,
        heightPct: Math.round((counts[i] / maxBucket) * 100),
      })),
      lt1,
      gte5,
      modeScore,
      modeCount,
    };
  }, [attempts]);

  const needsGradingCount = useMemo(
    () => attempts.filter((a) => a.needs_grading).length,
    [attempts]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    let base = q
      ? attempts.filter((a) => a.participant_name.toLowerCase().includes(q))
      : attempts;
    if (onlyNeedsGrading) {
      base = base.filter((a) => a.needs_grading);
    }
    if (tab === "leaderboard") {
      return [...base].sort((a, b) => {
        const diff = Number(b.score ?? 0) - Number(a.score ?? 0);
        if (diff !== 0) return diff;
        return new Date(a.submitted_at || 0).getTime() - new Date(b.submitted_at || 0).getTime();
      });
    }
    return base;
  }, [attempts, query, tab, onlyNeedsGrading]);

  const handleDeleteAttempt = async (attempt: AttemptRow) => {
    const ok = window.confirm(
      `Xóa bài làm của "${attempt.participant_name}" để cho thí sinh thi lại?`
    );
    if (!ok) return;
    setDeletingId(attempt.id);
    try {
      const res = await fetch(`/api/attempts/${attempt.id}`, { method: "DELETE" });
      if (res.ok) {
        setAttempts((prev) => prev.filter((x) => x.id !== attempt.id));
      }
    } finally {
      setDeletingId(null);
    }
  };

  const copyShareLink = () => {
    if (!examCode) return;
    navigator.clipboard.writeText(`${window.location.origin}/exam/${examCode}`);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const exportCsv = () => {
    if (!filtered.length) return;
    const rows = [
      ["STT", "ThiSinh", "Diem", "DiemToiDa", "ThoatManHinh", "NopLuc"].join(","),
      ...filtered.map((a, idx) =>
        [
          idx + 1,
          `"${(a.participant_name || "").replace(/"/g, '""')}"`,
          a.score ?? 0,
          a.max_score,
          a.violation_count || 0,
          `"${a.submitted_at ? new Date(a.submitted_at).toLocaleString("vi-VN") : ""}"`,
        ].join(",")
      ),
    ];
    const blob = new Blob(["\uFEFF" + rows.join("\n")], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `danh-sach-da-thi-${examCode || "epiozota"}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <AppShell backHref="/exams" backLabel="Đề thi của tôi">
      <div className="max-w-6xl mx-auto px-3.5 sm:px-6 py-5 sm:py-7 space-y-5">
        {/* Header + quick action bar matching Azota exam-results-list */}
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-xl font-bold text-azota-text">
              Danh sách đã thi ({attempts.length})
            </h1>
            {examTitle && (
              <p className="text-sm text-azota-muted mt-1">
                {examTitle} - Mã đề{" "}
                <span className="font-mono text-purple-300">{examCode}</span>
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={copyShareLink}
              disabled={!examCode}
              className="h-9 px-3.5 rounded-xl bg-azota-card hover:bg-azota-cardHover border border-azota-border text-xs font-medium text-azota-text inline-flex items-center gap-1.5 disabled:opacity-50"
            >
              {copied ? (
                <Check className="w-3.5 h-3.5 text-emerald-400" />
              ) : (
                <Copy className="w-3.5 h-3.5 text-azota-muted" />
              )}
              <span>{copied ? "Đã copy link" : "Copy link"}</span>
            </button>
            <Link
              href={`/exams/${params.id}/settings`}
              className="h-9 px-3.5 rounded-xl bg-azota-card hover:bg-azota-cardHover border border-azota-border text-xs font-medium text-azota-text inline-flex items-center gap-1.5"
            >
              <Settings2 className="w-3.5 h-3.5 text-azota-muted" />
              <span>Cài đặt</span>
            </Link>
            <button
              type="button"
              onClick={exportCsv}
              disabled={filtered.length === 0}
              className="h-9 px-4 rounded-xl bg-azota-purple hover:bg-azota-purpleHover text-xs font-semibold text-white inline-flex items-center gap-1.5 shadow-glowPurple disabled:opacity-40"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Xuất file CSV</span>
            </button>
          </div>
        </div>

        {/* Quick Stats Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
          <div className="rounded-2xl bg-azota-card border border-azota-border p-4">
            <div className="text-xs text-azota-muted">Tổng lượt nộp</div>
            <div className="text-2xl font-bold text-azota-text mt-1">{stats.count}</div>
          </div>
          <div className="rounded-2xl bg-azota-card border border-azota-border p-4">
            <div className="text-xs text-azota-muted">Điểm trung bình</div>
            <div className="text-2xl font-bold text-purple-300 mt-1">{stats.avg}</div>
          </div>
          <div className="rounded-2xl bg-azota-card border border-azota-border p-4">
            <div className="text-xs text-azota-muted">Điểm cao nhất</div>
            <div className="text-2xl font-bold text-emerald-300 mt-1">{stats.max}</div>
          </div>
          <div className="rounded-2xl bg-azota-card border border-azota-border p-4">
            <div className="text-xs text-azota-muted">Điểm thấp nhất</div>
            <div className="text-2xl font-bold text-amber-300 mt-1">{stats.min}</div>
          </div>
        </div>

        {/* Tabs + Search */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex overflow-x-auto no-scrollbar max-w-full rounded-xl bg-azota-card border border-azota-border p-1">
            <button
              type="button"
              onClick={() => setTab("list")}
              className={`inline-flex items-center gap-1.5 px-3.5 sm:px-4 py-1.5 rounded-lg text-xs font-semibold transition whitespace-nowrap shrink-0 ${
                tab === "list"
                  ? "bg-azota-purple shadow-sm"
                  : "text-azota-muted hover:text-azota-text"
              }`}
              style={tab === "list" ? { color: "#ffffff" } : undefined}
            >
              <Users className="w-3.5 h-3.5" /> Danh sách bài làm
            </button>
            <button
              type="button"
              onClick={() => setTab("leaderboard")}
              className={`inline-flex items-center gap-1.5 px-3.5 sm:px-4 py-1.5 rounded-lg text-xs font-semibold transition whitespace-nowrap shrink-0 ${
                tab === "leaderboard"
                  ? "bg-azota-purple shadow-sm"
                  : "text-azota-muted hover:text-azota-text"
              }`}
              style={tab === "leaderboard" ? { color: "#ffffff" } : undefined}
            >
              <Trophy className="w-3.5 h-3.5" /> Bảng xếp hạng
            </button>
            <button
              type="button"
              onClick={() => setTab("distribution")}
              className={`inline-flex items-center gap-1.5 px-3.5 sm:px-4 py-1.5 rounded-lg text-xs font-semibold transition whitespace-nowrap shrink-0 ${
                tab === "distribution"
                  ? "bg-azota-purple shadow-sm"
                  : "text-azota-muted hover:text-azota-text"
              }`}
              style={tab === "distribution" ? { color: "#ffffff" } : undefined}
            >
              <BarChart3 className="w-3.5 h-3.5" /> Phổ điểm
            </button>
            <button
              type="button"
              onClick={() => setTab("analysis")}
              className={`inline-flex items-center gap-1.5 px-3.5 sm:px-4 py-1.5 rounded-lg text-xs font-semibold transition whitespace-nowrap shrink-0 ${
                tab === "analysis"
                  ? "bg-azota-purple shadow-sm"
                  : "text-azota-muted hover:text-azota-text"
              }`}
              style={tab === "analysis" ? { color: "#ffffff" } : undefined}
            >
              <Target className="w-3.5 h-3.5" /> Phân tích câu hỏi
            </button>
          </div>

          {tab !== "distribution" && tab !== "analysis" && (
            <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
              {needsGradingCount > 0 && (
                <button
                  type="button"
                  onClick={() => setOnlyNeedsGrading((v) => !v)}
                  className={`h-9 px-3 rounded-xl border text-xs font-semibold transition ${
                    onlyNeedsGrading
                      ? "bg-amber-500/20 border-amber-400/60 text-amber-300"
                      : "bg-azota-card border-azota-border text-azota-muted hover:text-azota-text"
                  }`}
                >
                  Chờ chấm tự luận ({needsGradingCount})
                </button>
              )}
              <div className="relative flex-1 sm:w-72">
                <Search className="w-4 h-4 text-azota-muted absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Tìm theo tên thí sinh..."
                  className="w-full h-9 rounded-xl bg-azota-card border border-azota-border pl-9 pr-3 text-xs text-azota-text placeholder:text-azota-muted focus:outline-none focus:border-azota-purple"
                />
              </div>
            </div>
          )}
        </div>

        {loading ? (
          <div className="text-sm text-azota-muted text-center py-12">Đang tải...</div>
        ) : tab === "distribution" ? (
          attempts.length === 0 ? (
            <div className="rounded-2xl bg-azota-card border border-azota-border p-10 text-center text-sm text-azota-muted">
              Chưa có dữ liệu bài làm để vẽ phổ điểm.
            </div>
          ) : (
            <div className="space-y-5">
              {/* Extra statistics mirroring Azota /statistic */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                <div className="rounded-2xl bg-azota-card border border-azota-border p-4">
                  <div className="text-xs text-azota-muted">Số thí sinh đạt điểm &lt; 1 (hệ 10)</div>
                  <div className="text-xl font-bold text-rose-300 mt-1">{distribution.lt1}</div>
                </div>
                <div className="rounded-2xl bg-azota-card border border-azota-border p-4">
                  <div className="text-xs text-azota-muted">Số thí sinh đạt điểm ≥ 5 (hệ 10)</div>
                  <div className="text-xl font-bold text-emerald-300 mt-1">{distribution.gte5}</div>
                </div>
                <div className="rounded-2xl bg-azota-card border border-azota-border p-4">
                  <div className="text-xs text-azota-muted">Mốc điểm phổ biến nhất (Mode)</div>
                  <div className="text-xl font-bold text-purple-300 mt-1">
                    {distribution.modeScore} điểm{" "}
                    <span className="text-xs font-normal text-azota-muted">
                      ({distribution.modeCount} bài)
                    </span>
                  </div>
                </div>
              </div>

              {/* 10-bucket bar chart */}
              <div className="rounded-3xl bg-azota-card border border-azota-border p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-sm font-bold text-azota-text">Phổ điểm (quy đổi thang 10)</h2>
                  <span className="text-xs text-azota-muted">
                    Điểm TB gốc: <strong className="text-azota-text">{stats.avg}</strong>
                  </span>
                </div>
                <div className="grid grid-cols-10 gap-2 sm:gap-3 items-end h-52 pt-6 pb-2 border-b border-azota-borderSubtle">
                  {distribution.buckets.map((b) => (
                    <div key={b.label} className="flex flex-col items-center justify-end h-full gap-1.5">
                      <span className="text-[11px] font-semibold text-slate-200">{b.count}</span>
                      <div className="w-full max-w-[44px] flex-1 flex items-end">
                        <div
                          className="w-full rounded-t-xl bg-gradient-to-t from-azota-purple to-purple-400 transition-all duration-300"
                          style={{ height: b.count > 0 ? `${Math.max(8, b.heightPct)}%` : "3px", opacity: b.count > 0 ? 1 : 0.25 }}
                          title={`${b.label}: ${b.count} bài (${b.pct}%)`}
                        />
                      </div>
                    </div>
                  ))}
                </div>
                <div className="grid grid-cols-10 gap-2 sm:gap-3 text-center text-[11px] text-azota-muted font-medium">
                  {distribution.buckets.map((b) => (
                    <span key={`lbl-${b.label}`}>{b.label}</span>
                  ))}
                </div>
              </div>

              {/* Frequency table */}
              <div className="rounded-2xl bg-azota-card border border-azota-border overflow-hidden">
                <div className="px-4 py-3 border-b border-azota-borderSubtle text-xs font-bold uppercase tracking-wider text-azota-muted">
                  Bảng tần số
                </div>
                <table className="w-full text-xs">
                  <thead className="bg-azota-rail/50 text-azota-muted">
                    <tr>
                      <th className="text-left px-4 py-2.5 w-28">Mốc điểm</th>
                      <th className="text-center px-3 py-2.5 w-24">Số lượng</th>
                      <th className="text-center px-3 py-2.5 w-24">Tỉ lệ</th>
                      <th className="text-left px-4 py-2.5">Biểu đồ</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-azota-borderSubtle">
                    {distribution.buckets.map((b) => (
                      <tr key={`row-${b.label}`} className="hover:bg-azota-cardHover/40">
                        <td className="px-4 py-2 font-medium text-azota-text">{b.label}</td>
                        <td className="px-3 py-2 text-center text-slate-200">{b.count}</td>
                        <td className="px-3 py-2 text-center text-purple-300">{b.pct}%</td>
                        <td className="px-4 py-2">
                          <div className="h-2 rounded-full bg-azota-canvas overflow-hidden">
                            <div
                              className="h-full rounded-full bg-azota-purple transition-all"
                              style={{ width: `${b.pct}%` }}
                            />
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )
        ) : tab === "analysis" ? (
          questionAnalysis.length === 0 ? (
            <div className="rounded-2xl bg-azota-card border border-azota-border p-10 text-center text-sm text-azota-muted">
              Chưa có dữ liệu phân tích câu hỏi.
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs text-azota-muted">
                  Thống kê tỷ lệ đúng/sai/bỏ trống và phương án hay chọn nhầm cho từng câu.
                </div>
                <div className="inline-flex rounded-xl bg-azota-card border border-azota-border p-0.5 text-[11px]">
                  <button
                    type="button"
                    onClick={() => setAnalysisSort("order")}
                    className={`px-3 py-1 rounded-lg font-semibold ${
                      analysisSort === "order" ? "bg-azota-purple" : "text-azota-muted"
                    }`}
                    style={analysisSort === "order" ? { color: "#ffffff" } : undefined}
                  >
                    Theo thứ tự đề
                  </button>
                  <button
                    type="button"
                    onClick={() => setAnalysisSort("hardest")}
                    className={`px-3 py-1 rounded-lg font-semibold ${
                      analysisSort === "hardest" ? "bg-azota-purple" : "text-azota-muted"
                    }`}
                    style={analysisSort === "hardest" ? { color: "#ffffff" } : undefined}
                  >
                    Khó nhất trước
                  </button>
                </div>
              </div>

              <div className="space-y-2.5">
                {(() => {
                  const sorted =
                    analysisSort === "hardest"
                      ? [...questionAnalysis].sort((a, b) => a.correct_rate - b.correct_rate)
                      : questionAnalysis;
                  return sorted.map((row) => {
                    const diffBadge =
                      row.difficulty === "hard"
                        ? { label: "Khó", cls: "bg-rose-500/15 text-rose-400 border-rose-500/30" }
                        : row.difficulty === "medium"
                        ? { label: "Trung bình", cls: "bg-amber-500/15 text-amber-400 border-amber-500/30" }
                        : row.difficulty === "easy"
                        ? { label: "Dễ", cls: "bg-emerald-500/15 text-emerald-400 border-emerald-500/30" }
                        : { label: "Tự luận / Chưa thi", cls: "bg-azota-pill text-azota-muted border-azota-border" };
                    return (
                      <div
                        key={row.question_id}
                        className="rounded-2xl bg-azota-card border border-azota-border p-4 space-y-2.5"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0 flex-1">
                            <span className="px-2 py-0.5 rounded-lg bg-azota-purple/15 text-azota-purple text-xs font-bold shrink-0">
                              Câu {row.display_number}
                            </span>
                            <span className="text-xs text-azota-text truncate">
                              {row.stem_preview || "(Không có nội dung văn bản)"}
                            </span>
                          </div>
                          <span className={`px-2 py-0.5 rounded-full border text-[10px] font-bold shrink-0 ${diffBadge.cls}`}>
                            {diffBadge.label}
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center justify-between gap-3 text-[11px]">
                          <div className="flex items-center gap-3 text-azota-muted">
                            <span className="text-emerald-400 font-semibold">
                              Đúng: {row.correct_count}
                            </span>
                            <span className="text-rose-400 font-semibold">
                              Sai: {row.wrong_count}
                            </span>
                            <span>Bỏ trống: {row.unanswered_count}</span>
                            {row.top_wrong_choice && (
                              <span className="text-amber-400 font-medium">
                                Hay chọn nhầm: {row.top_wrong_choice}
                              </span>
                            )}
                          </div>
                          <span className="font-bold text-azota-text">{row.correct_rate}% đúng</span>
                        </div>
                        <div className="h-1.5 rounded-full bg-azota-canvas overflow-hidden">
                          <div
                            className={`h-full rounded-full ${
                              row.correct_rate >= 80
                                ? "bg-emerald-500"
                                : row.correct_rate >= 40
                                ? "bg-amber-500"
                                : "bg-rose-500"
                            }`}
                            style={{ width: `${row.correct_rate}%` }}
                          />
                        </div>
                      </div>
                    );
                  });
                })()}
              </div>
            </div>
          )
        ) : filtered.length === 0 ? (
          <div className="rounded-2xl bg-azota-card border border-azota-border p-10 text-center text-sm text-azota-muted">
            {attempts.length === 0
              ? "Chưa có lượt làm bài nào."
              : "Không tìm thấy thí sinh nào khớp từ khóa."}
          </div>
        ) : (
          <div className="space-y-3">
            {/* Mobile Card List (< md) */}
            <div className="md:hidden space-y-2.5">
              {filtered.map((a, idx) => (
                <div
                  key={`m-att-${a.id}`}
                  className="rounded-2xl bg-azota-card border border-azota-border p-4 space-y-2.5 shadow-card"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="inline-flex items-center justify-center min-w-[26px] h-6 px-1.5 rounded-lg bg-azota-canvas border border-azota-borderSubtle text-xs font-bold text-azota-muted shrink-0">
                        {idx + 1}
                      </span>
                      <span className="text-sm font-semibold text-azota-text truncate">
                        {a.participant_name}
                      </span>
                    </div>
                    <span className="text-sm font-bold text-amber-500 shrink-0">
                      {a.score ?? 0}/{a.max_score}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-[11px]">
                    {a.needs_grading ? (
                      <span className="px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-500 font-semibold">
                        Chờ chấm TL
                      </span>
                    ) : (
                      <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-500 font-semibold">
                        Đã chấm
                      </span>
                    )}
                    {a.violation_count > 0 && (
                      <button
                        type="button"
                        onClick={() => setViolationModal(a)}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-500"
                      >
                        <AlertTriangle className="w-3 h-3" /> {a.violation_count} lần
                      </button>
                    )}
                    <span className="text-azota-muted">
                      {a.submitted_at ? new Date(a.submitted_at).toLocaleString("vi-VN") : "-"}
                    </span>
                  </div>
                  <div className="pt-1 flex items-center justify-end gap-2">
                    <Link
                      href={`/exam/${examCode}/result/${a.id}?grade=1`}
                      className="h-8 px-3 rounded-lg bg-azota-purple/15 text-azota-purple text-xs font-semibold inline-flex items-center gap-1"
                    >
                      {a.needs_grading ? "Chấm bài" : "Xem"} <ExternalLink className="w-3 h-3" />
                    </Link>
                    <button
                      type="button"
                      disabled={deletingId === a.id}
                      onClick={() => void handleDeleteAttempt(a)}
                      className="h-8 w-8 rounded-lg border border-azota-border text-azota-muted hover:text-rose-500 inline-flex items-center justify-center disabled:opacity-40"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>

            {/* Desktop Table (>= md) */}
            <div className="hidden md:block rounded-2xl bg-azota-card border border-azota-border overflow-x-auto shadow-card">
            <table className="w-full text-sm min-w-[680px]">
              <thead className="bg-azota-rail/60 text-xs uppercase text-azota-muted">
                <tr>
                  <th className="text-center px-3 py-3 w-16">
                    {tab === "leaderboard" ? "Hạng" : "STT"}
                  </th>
                  <th className="text-left px-4 py-3">Thí sinh</th>
                  <th className="text-center px-3 py-3">Điểm</th>
                  <th className="text-center px-3 py-3">Trạng thái</th>
                  <th className="text-center px-3 py-3">Thoát màn hình</th>
                  <th className="text-left px-4 py-3">Nộp lúc</th>
                  <th className="text-right px-4 py-3">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-azota-borderSubtle">
                {filtered.map((a, idx) => {
                  const rankBadge =
                    tab === "leaderboard" && idx === 0
                      ? "bg-amber-400/20 text-amber-300 border-amber-400/40"
                      : tab === "leaderboard" && idx === 1
                      ? "bg-slate-300/20 text-slate-200 border-slate-300/40"
                      : tab === "leaderboard" && idx === 2
                      ? "bg-orange-400/20 text-orange-300 border-orange-400/40"
                      : "bg-azota-canvas text-azota-muted border-azota-borderSubtle";
                  return (
                    <tr key={a.id} className="hover:bg-azota-cardHover/50 transition">
                      <td className="px-3 py-3 text-center">
                        <span
                          className={`inline-flex items-center justify-center min-w-[26px] h-6 px-1.5 rounded-lg border text-xs font-bold ${rankBadge}`}
                        >
                          {idx + 1}
                        </span>
                      </td>
                      <td className="px-4 py-3 font-medium text-azota-text">{a.participant_name}</td>
                      <td className="px-3 py-3 text-center font-bold text-amber-400">
                        {a.score ?? 0} / {a.max_score}
                      </td>
                      <td className="px-3 py-3 text-center">
                        {a.needs_grading ? (
                          <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-400 text-[11px] font-semibold">
                            Chờ chấm TL
                          </span>
                        ) : (
                          <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-400 text-[11px] font-semibold">
                            Đã chấm
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-3 text-center">
                        {a.violation_count > 0 ? (
                          <button
                            type="button"
                            onClick={() => setViolationModal(a)}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-500/20 hover:bg-amber-500/30 text-amber-400 text-xs transition"
                          >
                            <AlertTriangle className="w-3 h-3" /> {a.violation_count} lần
                          </button>
                        ) : (
                          <span className="text-xs text-emerald-400">0</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-xs text-azota-muted">
                        {a.submitted_at ? new Date(a.submitted_at).toLocaleString("vi-VN") : "-"}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-2.5">
                          <Link
                            href={`/exam/${examCode}/result/${a.id}?grade=1`}
                            className="inline-flex items-center gap-1 text-xs font-medium text-azota-purple hover:underline"
                          >
                            {a.needs_grading ? "Chấm bài" : "Xem"} <ExternalLink className="w-3 h-3" />
                          </Link>
                          <button
                            type="button"
                            disabled={deletingId === a.id}
                            onClick={() => void handleDeleteAttempt(a)}
                            title="Xóa lượt làm bài"
                            className="p-1 rounded-lg text-azota-muted hover:text-rose-400 hover:bg-rose-500/10 disabled:opacity-40"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          </div>
        )}

        {violationModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-sm p-4">
            <div className="w-full max-w-md rounded-2xl bg-azota-card border border-azota-border p-5 shadow-2xl space-y-4">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-bold text-azota-text">
                    Nhật ký thoát màn hình ({violationModal.violation_count} lần)
                  </h3>
                  <p className="text-xs text-azota-muted">{violationModal.participant_name}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setViolationModal(null)}
                  className="p-1.5 rounded-lg text-azota-muted hover:text-azota-text hover:bg-azota-pill"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="max-h-64 overflow-y-auto space-y-2">
                {violationModal.violation_log && violationModal.violation_log.length > 0 ? (
                  violationModal.violation_log.map((v, i) => (
                    <div
                      key={i}
                      className="rounded-xl bg-azota-canvas border border-azota-borderSubtle px-3 py-2 text-xs flex items-center justify-between gap-3"
                    >
                      <span className="text-azota-text">{v.reason || "Rời khỏi màn hình thi"}</span>
                      <span className="text-azota-muted shrink-0">
                        {v.at ? new Date(v.at).toLocaleTimeString("vi-VN") : "-"}
                      </span>
                    </div>
                  ))
                ) : (
                  <div className="text-xs text-azota-muted py-4 text-center">
                    Không có chi tiết log.
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}
