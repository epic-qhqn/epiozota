"use client";

import {
  Activity,
  AlertTriangle,
  BarChart3,
  Check,
  Copy,
  Download,
  Edit3,
  ExternalLink,
  FileSpreadsheet,
  PanelLeftClose,
  PanelLeftOpen,
  Printer,
  QrCode,
  Search,
  Settings2,
  Trash2,
  Trophy,
  Users,
  X,
} from "lucide-react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useParams } from "next/navigation";
import QRCode from "qrcode";
import React, { useEffect, useMemo, useState } from "react";
import type { QuestionPreviewDTO } from "@/components/exam/QuestionPreviewModal";
import { AppShell } from "@/components/layout/AppShell";

const ExamAnalyticsView = dynamic(
  () => import("@/components/exam/ExamAnalyticsView").then((m) => m.ExamAnalyticsView),
  { ssr: false }
);
import { formatDurationShort, type ExamAnalyticsSummary } from "@/lib/exam/examAnalytics";
import type { CognitiveMasteryRow, QuestionItemAnalysisRow } from "@/lib/exam/itemAnalysis";

interface ViolationEntry {
  at: string;
  reason: string;
}

interface AttemptRow {
  id: string;
  participant_name: string;
  classroom_id: string;
  classroom_name: string;
  score: number | null;
  max_score: number;
  score10: number;
  duration_seconds: number | null;
  violation_count: number;
  violation_log?: ViolationEntry[];
  essay_count?: number;
  needs_grading?: boolean;
  graded_at?: string | null;
  submitted_at: string;
}

interface ExamMeta {
  id: string;
  code: string;
  title: string;
  subject: string;
  status: string;
  access_mode: string;
  total_questions: number;
  created_at: string;
  owner_name: string;
  classroom_ids: string[];
}

interface ActivityLogRow {
  id: string;
  actor_name: string;
  action: string;
  detail: Record<string, unknown>;
  created_at: string;
}

const ACTION_LABELS: Record<string, string> = {
  submit_attempt: "Nộp bài thi",
  grade_attempt: "Chấm / cập nhật điểm",
  delete_attempt: "Xóa lượt làm bài",
};

export default function ExamAttemptsPage() {
  const params = useParams<{ id: string }>();
  const [attempts, setAttempts] = useState<AttemptRow[]>([]);
  const [examMeta, setExamMeta] = useState<ExamMeta | null>(null);
  const [analytics, setAnalytics] = useState<ExamAnalyticsSummary | null>(null);
  const [assignedClassrooms, setAssignedClassrooms] = useState<
    { id: string; name: string; registered_count: number }[]
  >([]);
  const [questionAnalysisByClass, setQuestionAnalysisByClass] = useState<
    Record<string, QuestionItemAnalysisRow[]>
  >({});
  const [cognitiveMastery, setCognitiveMastery] = useState<CognitiveMasteryRow[]>([]);
  const [questionsPreview, setQuestionsPreview] = useState<QuestionPreviewDTO[]>([]);
  const [activityLogs, setActivityLogs] = useState<ActivityLogRow[]>([]);
  const [loadingActivity, setLoadingActivity] = useState(false);

  const [examTitle, setExamTitle] = useState("");
  const [examCode, setExamCode] = useState("");
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [tab, setTab] = useState<"list" | "statistics" | "leaderboard" | "activity">("list");
  const [classFilter, setClassFilter] = useState("all");
  const [onlyNeedsGrading, setOnlyNeedsGrading] = useState(false);
  const [onlyViolations, setOnlyViolations] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [violationModal, setViolationModal] = useState<AttemptRow | null>(null);
  const [qrOpen, setQrOpen] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState("");
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const reloadData = () => {
    setLoading(true);
    fetch(`/api/exams/${params.id}/attempts`, { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => {
        setAttempts(d.attempts || []);
        setExamTitle(d.exam_title || "");
        setExamCode(d.exam_code || "");
        setExamMeta(d.exam_meta || null);
        setAnalytics(d.analytics || null);
        setAssignedClassrooms(d.assigned_classrooms || []);
        setQuestionAnalysisByClass(d.question_analysis_by_class || { all: d.question_analysis || [] });
        setCognitiveMastery(d.cognitive_mastery || []);
        setQuestionsPreview(d.questions_preview || []);
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    reloadData();
    // Allow deep-link ?tab=statistics
    try {
      const t = new URLSearchParams(window.location.search).get("tab");
      if (t === "statistics" || t === "leaderboard" || t === "activity") {
        setTab(t);
      }
    } catch {}
  }, [params.id]);

  useEffect(() => {
    if (tab !== "activity") return;
    setLoadingActivity(true);
    fetch(`/api/exams/${params.id}/activity`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : { logs: [] }))
      .then((d) => setActivityLogs(d.logs || []))
      .finally(() => setLoadingActivity(false));
  }, [tab, params.id]);

  const openQr = async () => {
    if (!examCode) return;
    setQrOpen(true);
    if (!qrDataUrl) {
      const url = `${window.location.origin}/exam/${examCode}`;
      const dataUrl = await QRCode.toDataURL(url, { width: 300, margin: 2 });
      setQrDataUrl(dataUrl);
    }
  };

  const needsGradingCount = useMemo(
    () => attempts.filter((a) => a.needs_grading).length,
    [attempts]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    let base = q
      ? attempts.filter((a) => a.participant_name.toLowerCase().includes(q))
      : attempts;
    if (classFilter !== "all") {
      base = base.filter((a) => a.classroom_id === classFilter);
    }
    if (onlyNeedsGrading) {
      base = base.filter((a) => a.needs_grading);
    }
    if (onlyViolations) {
      base = base.filter((a) => (a.violation_count || 0) > 0);
    }
    if (tab === "leaderboard") {
      return [...base].sort((a, b) => {
        const diff = Number(b.score ?? 0) - Number(a.score ?? 0);
        if (diff !== 0) return diff;
        return new Date(a.submitted_at || 0).getTime() - new Date(b.submitted_at || 0).getTime();
      });
    }
    return base;
  }, [attempts, query, classFilter, tab, onlyNeedsGrading, onlyViolations]);

  const handleDeleteAttempt = async (attempt: AttemptRow) => {
    const ok = window.confirm(
      `Xóa bài làm của "${attempt.participant_name}" để cho thí sinh thi lại?`
    );
    if (!ok) return;
    setDeletingId(attempt.id);
    try {
      const res = await fetch(`/api/attempts/${attempt.id}`, { method: "DELETE" });
      if (res.ok) {
        reloadData();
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
      ["STT", "ThiSinh", "Lop", "Diem", "DiemToiDa", "ThoiGianGiay", "ThoatManHinh", "NopLuc"].join(","),
      ...filtered.map((a, idx) =>
        [
          idx + 1,
          `"${(a.participant_name || "").replace(/"/g, '""')}"`,
          `"${(a.classroom_name || "").replace(/"/g, '""')}"`,
          a.score ?? 0,
          a.max_score,
          a.duration_seconds ?? "",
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

  const ratioLabel =
    analytics && analytics.total_registered > 0
      ? `(${attempts.length}/${analytics.total_registered})`
      : `(${attempts.length})`;

  return (
    <AppShell backHref="/exams" backLabel="Đề thi của tôi">
      <div className="max-w-[1440px] mx-auto px-3.5 sm:px-6 py-5 sm:py-6 flex flex-col lg:flex-row gap-5 items-start">
        {/* Collapsible Left Complementary Sidebar mirroring Azota /exam-results-list */}
        {sidebarOpen && (
          <aside className="w-full lg:w-[272px] shrink-0 rounded-2xl bg-azota-card border border-azota-border p-4 space-y-4 shadow-card lg:sticky lg:top-[76px]">
            <div className="flex items-start justify-between gap-2">
              <div className="space-y-1 min-w-0">
                <span
                  className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold ${
                    examMeta?.status === "published"
                      ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                      : "bg-amber-500/15 text-amber-700 dark:text-amber-300"
                  }`}
                >
                  {examMeta?.status === "published" ? "Đã xuất bản" : "Chưa xuất bản"}
                </span>
                <h2 className="text-sm font-bold text-azota-text leading-snug line-clamp-2">
                  {examTitle || "Đề thi"}
                </h2>
                <p className="text-[11px] text-azota-muted">
                  Mã: <span className="font-mono text-azota-purple font-semibold">{examCode}</span> ·{" "}
                  {attempts.length} lượt làm
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSidebarOpen(false)}
                title="Thu gọn menu đề"
                aria-label="Thu gọn menu đề"
                className="w-8 h-8 rounded-lg text-azota-muted hover:text-azota-text hover:bg-azota-pill inline-flex items-center justify-center shrink-0"
              >
                <PanelLeftClose className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={copyShareLink}
                disabled={!examCode}
                className="h-9 px-2.5 rounded-xl bg-azota-purple hover:bg-azota-purpleHover text-xs font-semibold text-white inline-flex items-center justify-center gap-1.5 disabled:opacity-50"
              >
                {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copied ? "Đã copy" : "Copy link"}</span>
              </button>
              <button
                type="button"
                onClick={() => void openQr()}
                disabled={!examCode}
                className="h-9 px-2.5 rounded-xl bg-azota-surfaceSubtle hover:bg-azota-cardHover border border-azota-border text-xs font-semibold text-azota-text inline-flex items-center justify-center gap-1.5 disabled:opacity-50"
              >
                <QrCode className="w-3.5 h-3.5" />
                <span>Mã QR</span>
              </button>
            </div>

            <nav aria-label="Menu đề thi" className="space-y-1 pt-2 border-t border-azota-borderSubtle text-xs font-medium">
              {(
                [
                  { id: "list", label: `Danh sách đã thi ${ratioLabel}`, icon: Users },
                  { id: "statistics", label: "Thống kê (6 vùng)", icon: BarChart3 },
                  { id: "leaderboard", label: "Bảng xếp hạng", icon: Trophy },
                  { id: "activity", label: "Nhật ký hoạt động", icon: Activity },
                ] as const
              ).map((item) => {
                const Icon = item.icon;
                const active = tab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setTab(item.id)}
                    className={`w-full h-9 px-3 rounded-xl flex items-center gap-2.5 text-left transition ${
                      active
                        ? "bg-azota-purple/15 text-azota-purple font-semibold"
                        : "text-azota-text hover:bg-azota-surfaceSubtle"
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}

              <div className="my-2 border-t border-azota-borderSubtle" />

              <Link
                href={`/exams/${params.id}/settings`}
                className="w-full h-9 px-3 rounded-xl flex items-center gap-2.5 text-azota-text hover:bg-azota-surfaceSubtle"
              >
                <Settings2 className="w-4 h-4 text-azota-muted shrink-0" />
                <span>Cài đặt đề thi</span>
              </Link>
              <Link
                href={`/exams/${params.id}/edit`}
                className="w-full h-9 px-3 rounded-xl flex items-center gap-2.5 text-azota-text hover:bg-azota-surfaceSubtle"
              >
                <Edit3 className="w-4 h-4 text-azota-muted shrink-0" />
                <span>Chỉnh sửa nội dung</span>
              </Link>
              <Link
                href={`/exams/${params.id}/print`}
                className="w-full h-9 px-3 rounded-xl flex items-center gap-2.5 text-azota-text hover:bg-azota-surfaceSubtle"
              >
                <Printer className="w-4 h-4 text-azota-muted shrink-0" />
                <span>In đề &amp; Phiếu OMR</span>
              </Link>
            </nav>

            <div className="pt-3 border-t border-azota-borderSubtle space-y-1.5 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-bold text-azota-text">Giao cho</span>
                <Link
                  href={`/exams/${params.id}/settings#sec-general`}
                  className="text-azota-purple hover:underline text-[11px] font-medium"
                >
                  Sửa
                </Link>
              </div>
              {assignedClassrooms.length > 0 ? (
                <div className="flex flex-wrap gap-1.5">
                  {assignedClassrooms.map((c) => (
                    <span
                      key={c.id}
                      className="px-2 py-0.5 rounded-lg bg-azota-surfaceSubtle border border-azota-borderSubtle text-[11px] text-azota-text"
                    >
                      {c.name} ({c.registered_count})
                    </span>
                  ))}
                </div>
              ) : (
                <div className="text-[11px] text-azota-muted">Tất cả mọi người</div>
              )}
            </div>
          </aside>
        )}

        {/* Main Content Area */}
        <div className="flex-1 min-w-0 space-y-5">
          {/* Header + Export Actions */}
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-start gap-2.5 min-w-0">
              {!sidebarOpen && (
                <button
                  type="button"
                  onClick={() => setSidebarOpen(true)}
                  title="Mở menu đề"
                  aria-label="Mở menu đề"
                  className="h-9 w-9 rounded-xl bg-azota-card border border-azota-border inline-flex items-center justify-center text-azota-text shrink-0"
                >
                  <PanelLeftOpen className="w-4 h-4" />
                </button>
              )}
              <div>
                <h1 className="text-xl font-bold text-azota-text">
                  {tab === "statistics"
                    ? "Thống kê đề thi"
                    : tab === "leaderboard"
                      ? `Bảng xếp hạng ${ratioLabel}`
                      : tab === "activity"
                        ? "Nhật ký hoạt động"
                        : `Danh sách đã thi ${ratioLabel}`}
                </h1>
                {examTitle && (
                  <p className="text-xs text-azota-muted mt-0.5 truncate max-w-xl">
                    {examTitle} - Mã đề{" "}
                    <span className="font-mono text-azota-purple">{examCode}</span>
                  </p>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <a
                href={`/api/exams/${params.id}/export-xlsx`}
                className="h-9 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-xs font-semibold text-white inline-flex items-center gap-1.5 shadow-sm"
                style={{ color: "#ffffff" }}
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                <span>Xuất Excel (.xlsx)</span>
              </a>
              <button
                type="button"
                onClick={exportCsv}
                disabled={filtered.length === 0}
                className="h-9 px-3.5 rounded-xl bg-azota-card hover:bg-azota-cardHover border border-azota-border text-xs font-medium text-azota-text inline-flex items-center gap-1.5 disabled:opacity-40"
              >
                <Download className="w-3.5 h-3.5" />
                <span>CSV</span>
              </button>
            </div>
          </div>

          {/* Mobile / Quick Tab Strip */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex overflow-x-auto no-scrollbar max-w-full rounded-xl bg-azota-card border border-azota-border p-1">
              {(
                [
                  { id: "list", label: "Bài làm", icon: Users },
                  { id: "statistics", label: "Thống kê", icon: BarChart3 },
                  { id: "leaderboard", label: "Xếp hạng", icon: Trophy },
                  { id: "activity", label: "Nhật ký", icon: Activity },
                ] as const
              ).map((t) => {
                const Icon = t.icon;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setTab(t.id)}
                    className={`h-8 inline-flex items-center gap-1.5 px-3.5 rounded-lg text-xs font-semibold transition whitespace-nowrap shrink-0 ${
                      tab === t.id
                        ? "bg-azota-purple text-white shadow-sm"
                        : "text-azota-muted hover:text-azota-text"
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{t.label}</span>
                  </button>
                );
              })}
            </div>

            {(tab === "list" || tab === "leaderboard") && (
              <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
                {assignedClassrooms.length > 0 && (
                  <select
                    aria-label="Lọc theo lớp"
                    value={classFilter}
                    onChange={(e) => setClassFilter(e.target.value)}
                    className="h-9 px-3 rounded-xl bg-azota-card border border-azota-border text-xs text-azota-text"
                  >
                    <option value="all">Tất cả lớp</option>
                    {assignedClassrooms.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                    <option value="free">Thí sinh tự do</option>
                  </select>
                )}
                {needsGradingCount > 0 && (
                  <button
                    type="button"
                    onClick={() => setOnlyNeedsGrading((v) => !v)}
                    className={`h-9 px-3 rounded-xl border text-xs font-semibold transition ${
                      onlyNeedsGrading
                        ? "bg-amber-500/20 border-amber-400/60 text-amber-700 dark:text-amber-300"
                        : "bg-azota-card border-azota-border text-azota-muted hover:text-azota-text"
                    }`}
                  >
                    Chờ chấm TL ({needsGradingCount})
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setOnlyViolations((v) => !v)}
                  className={`h-9 px-3 rounded-xl border text-xs font-semibold transition ${
                    onlyViolations
                      ? "bg-rose-500/20 border-rose-400/60 text-rose-700 dark:text-rose-300"
                      : "bg-azota-card border-azota-border text-azota-muted hover:text-azota-text"
                  }`}
                >
                  Có vi phạm
                </button>
                <div className="relative flex-1 sm:w-56">
                  <Search className="w-4 h-4 text-azota-muted absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    aria-label="Tìm theo tên thí sinh"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Tìm tên thí sinh..."
                    className="w-full h-9 rounded-xl bg-azota-card border border-azota-border pl-9 pr-3 text-xs text-azota-text placeholder:text-azota-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-azota-purple/60"
                  />
                </div>
              </div>
            )}
          </div>

          {loading ? (
            <div className="text-sm text-azota-muted text-center py-12">Đang tải dữ liệu...</div>
          ) : tab === "statistics" && analytics ? (
            <ExamAnalyticsView
              examCode={examCode}
              analytics={analytics}
              attempts={attempts}
              assignedClassrooms={assignedClassrooms}
              questionAnalysisByClass={questionAnalysisByClass}
              cognitiveMastery={cognitiveMastery}
              questionsPreview={questionsPreview}
            />
          ) : tab === "activity" ? (
            <div className="rounded-2xl bg-azota-card border border-azota-border overflow-hidden shadow-card">
              <div className="px-5 py-3 border-b border-azota-borderSubtle bg-azota-surfaceSubtle text-xs font-bold text-azota-text">
                Lịch sử thao tác trên đề thi
              </div>
              {loadingActivity ? (
                <div className="p-8 text-center text-xs text-azota-muted">Đang tải nhật ký...</div>
              ) : activityLogs.length === 0 ? (
                <div className="p-8 text-center text-xs text-azota-muted">
                  Chưa có hoạt động nào được ghi nhận.
                </div>
              ) : (
                <div className="divide-y divide-azota-borderSubtle">
                  {activityLogs.map((log) => (
                    <div key={log.id} className="px-5 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div className="space-y-0.5">
                        <span className="font-semibold text-azota-text">{log.actor_name}</span>
                        <span className="text-azota-muted"> - {ACTION_LABELS[log.action] || log.action}</span>
                        {log.detail?.score !== undefined && (
                          <span className="ml-2 px-2 py-0.5 rounded bg-azota-surfaceSubtle font-mono text-[11px] text-azota-purple">
                            Điểm: {String(log.detail.score)}
                            {log.detail.max_score !== undefined ? `/${String(log.detail.max_score)}` : ""}
                          </span>
                        )}
                        {log.detail?.participant_name !== undefined && log.action !== "submit_attempt" && (
                          <span className="ml-2 text-azota-muted">
                            ({String(log.detail.participant_name)})
                          </span>
                        )}
                      </div>
                      <span className="text-[11px] text-azota-muted">
                        {new Date(log.created_at).toLocaleString("vi-VN")}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : filtered.length === 0 ? (
            <div className="rounded-2xl bg-azota-card border border-azota-border p-10 text-center text-sm text-azota-muted space-y-2">
              <p>
                {attempts.length === 0
                  ? "Chưa có lượt làm bài nào. Bấm Copy link gửi cho học sinh thi."
                  : "Không tìm thấy thí sinh nào khớp bộ lọc."}
              </p>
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
                        <div className="min-w-0">
                          <span className="text-sm font-semibold text-azota-text block truncate">
                            {a.participant_name}
                          </span>
                          <span className="text-[11px] text-azota-muted">{a.classroom_name}</span>
                        </div>
                      </div>
                      <span className="text-sm font-bold text-amber-700 dark:text-amber-300 shrink-0">
                        {a.score ?? 0}/{a.max_score}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 text-[11px]">
                      {a.needs_grading ? (
                        <span className="px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-700 dark:text-amber-300 font-semibold">
                          Chờ chấm TL
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-semibold">
                          Đã chấm
                        </span>
                      )}
                      <span className="text-azota-muted">{formatDurationShort(a.duration_seconds)}</span>
                      {a.violation_count > 0 && (
                        <button
                          type="button"
                          onClick={() => setViolationModal(a)}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-700 dark:text-amber-300"
                        >
                          <AlertTriangle className="w-3 h-3" /> {a.violation_count} lần
                        </button>
                      )}
                    </div>
                    <div className="pt-1 flex items-center justify-between gap-2">
                      <span className="text-[11px] text-azota-muted">
                        {a.submitted_at ? new Date(a.submitted_at).toLocaleString("vi-VN") : "-"}
                      </span>
                      <div className="flex items-center gap-2">
                        <Link
                          href={`/exam/${examCode}/result/${a.id}?grade=1`}
                          className="h-9 px-3 rounded-lg bg-azota-purple/15 text-azota-purple text-xs font-semibold inline-flex items-center gap-1"
                        >
                          {a.needs_grading ? "Chấm bài" : "Xem"} <ExternalLink className="w-3 h-3" />
                        </Link>
                        <button
                          type="button"
                          disabled={deletingId === a.id}
                          onClick={() => void handleDeleteAttempt(a)}
                          aria-label="Xóa lượt làm bài"
                          className="h-9 w-9 rounded-lg border border-azota-border text-azota-muted hover:text-rose-500 inline-flex items-center justify-center disabled:opacity-40"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              {/* Desktop Table (>= md) */}
              <div className="hidden md:block rounded-2xl bg-azota-card border border-azota-border overflow-x-auto shadow-card">
                <table className="w-full text-sm min-w-[760px]">
                  <thead className="bg-azota-tableHead text-xs uppercase text-azota-muted">
                    <tr>
                      <th className="text-center px-3 py-3 w-14">
                        {tab === "leaderboard" ? "Hạng" : "STT"}
                      </th>
                      <th className="text-left px-4 py-3">Thí sinh</th>
                      <th className="text-left px-3 py-3">Lớp</th>
                      <th className="text-center px-3 py-3">Điểm</th>
                      <th className="text-center px-3 py-3">Thời gian</th>
                      <th className="text-center px-3 py-3">Trạng thái</th>
                      <th className="text-center px-3 py-3">Thoát MH</th>
                      <th className="text-left px-4 py-3">Nộp lúc</th>
                      <th className="text-right px-4 py-3">Thao tác</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-azota-borderSubtle">
                    {filtered.map((a, idx) => {
                      const rankBadge =
                        tab === "leaderboard" && idx === 0
                          ? "bg-amber-400/20 text-amber-700 dark:text-amber-300 border-amber-400/40"
                          : tab === "leaderboard" && idx === 1
                            ? "bg-slate-400/20 text-azota-text border-slate-400/40"
                            : tab === "leaderboard" && idx === 2
                              ? "bg-orange-400/20 text-orange-700 dark:text-orange-300 border-orange-400/40"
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
                          <td className="px-3 py-3 text-xs text-azota-muted">{a.classroom_name}</td>
                          <td className="px-3 py-3 text-center font-bold text-amber-700 dark:text-amber-300">
                            {a.score ?? 0} / {a.max_score}
                          </td>
                          <td className="px-3 py-3 text-center text-xs text-azota-muted">
                            {formatDurationShort(a.duration_seconds)}
                          </td>
                          <td className="px-3 py-3 text-center">
                            {a.needs_grading ? (
                              <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-700 dark:text-amber-300 text-[11px] font-semibold">
                                Chờ chấm TL
                              </span>
                            ) : (
                              <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-[11px] font-semibold">
                                Đã chấm
                              </span>
                            )}
                          </td>
                          <td className="px-3 py-3 text-center">
                            {a.violation_count > 0 ? (
                              <button
                                type="button"
                                onClick={() => setViolationModal(a)}
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-500/20 hover:bg-amber-500/30 text-amber-700 dark:text-amber-300 text-xs transition"
                              >
                                <AlertTriangle className="w-3 h-3" /> {a.violation_count} lần
                              </button>
                            ) : (
                              <span className="text-xs text-emerald-700 dark:text-emerald-300">0</span>
                            )}
                          </td>
                          <td className="px-4 py-3 text-xs text-azota-muted">
                            {a.submitted_at ? new Date(a.submitted_at).toLocaleString("vi-VN") : "-"}
                          </td>
                          <td className="px-4 py-3 text-right">
                            <div className="inline-flex items-center gap-2">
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
                                aria-label="Xóa lượt làm bài"
                                className="w-8 h-8 rounded-lg text-azota-muted hover:text-rose-500 hover:bg-rose-500/10 inline-flex items-center justify-center disabled:opacity-40"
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
        </div>
      </div>

      {/* Violation Log Modal */}
      {violationModal && (
        <div role="presentation"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-sm p-4"
          onClick={() => setViolationModal(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl bg-azota-card border border-azota-border p-5 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-azota-text">
                  Nhật ký thoát màn hình ({violationModal.violation_count} lần)
                </h3>
                <p className="text-xs text-azota-muted">{violationModal.participant_name}</p>
              </div>
              <button
                type="button"
                aria-label="Đóng"
                onClick={() => setViolationModal(null)}
                className="w-9 h-9 rounded-lg text-azota-muted hover:text-azota-text hover:bg-azota-pill inline-flex items-center justify-center"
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

      {/* QR Modal */}
      {qrOpen && (
        <div role="presentation"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-sm p-4"
          onClick={() => setQrOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xs rounded-2xl bg-azota-card border border-azota-border p-6 shadow-2xl space-y-4 text-center"
          >
            <h3 className="text-sm font-bold text-azota-text">QR chia sẻ đề thi</h3>
            {qrDataUrl && (
              <img
                src={qrDataUrl}
                alt={`QR đề ${examCode}`}
                className="w-56 h-56 mx-auto rounded-xl bg-white p-2 border border-azota-border"
              />
            )}
            <p className="text-xs text-azota-muted font-mono">{examCode}</p>
            <button
              type="button"
              onClick={() => setQrOpen(false)}
              className="w-full h-9 rounded-xl bg-azota-purple text-xs font-semibold text-white"
            >
              Đóng
            </button>
          </div>
        </div>
      )}
    </AppShell>
  );
}
