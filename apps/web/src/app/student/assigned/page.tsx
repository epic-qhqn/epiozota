"use client";

import {
  ArchiveRestore,
  CheckCircle2,
  Clock,
  ExternalLink,
  Inbox,
  KeyRound,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Trash2,
  X,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import React, { useEffect, useMemo, useState } from "react";
import { AppShell } from "@/components/layout/AppShell";

interface ExamItem {
  id: string;
  code: string;
  title: string;
  subject: string;
  duration_min: number;
  total_questions: number;
  updated_at: string;
  owner_name: string | null;
}

interface AttemptItem {
  id: string;
  exam_id: string;
  exam_code: string;
  exam_title: string;
  subject: string;
  score: number | null;
  max_score: number | null;
  submitted_at: string | null;
  status: string;
}

type StatusTab = "all" | "today" | "overdue" | "pending" | "done";

interface UnifiedRow {
  id: string;
  code: string;
  title: string;
  subject: string;
  duration_min: number;
  total_questions: number;
  teacher_name: string;
  updated_at: string;
  status: "pending" | "done" | "overdue";
  score: number | null;
  max_score: number | null;
  latest_attempt_id: string | null;
}

const ARCHIVE_STORAGE_KEY = "epio_student_archived_exams";

function isSameDay(isoDate: string, target: Date): boolean {
  const d = new Date(isoDate);
  return (
    d.getFullYear() === target.getFullYear() &&
    d.getMonth() === target.getMonth() &&
    d.getDate() === target.getDate()
  );
}

export default function StudentAssignedPage() {
  const router = useRouter();
  const [tab, setTab] = useState<StatusTab>("all");
  const [showArchived, setShowArchived] = useState(false);
  const [showFilter, setShowFilter] = useState(false);
  const [query, setQuery] = useState("");
  const [subjectFilter, setSubjectFilter] = useState("Tất cả");
  const [code, setCode] = useState("");
  const [allExams, setAllExams] = useState<ExamItem[]>([]);
  const [submittedAttempts, setSubmittedAttempts] = useState<AttemptItem[]>([]);
  const [archivedIds, setArchivedIds] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(ARCHIVE_STORAGE_KEY) || "[]");
      if (Array.isArray(saved)) setArchivedIds(saved.filter((x) => typeof x === "string"));
    } catch {}

    const params = new URLSearchParams(window.location.search);
    const paramTab = params.get("tab");
    if (paramTab === "submitted" || paramTab === "done") {
      setTab("done");
    } else if (paramTab === "pending" || paramTab === "today" || paramTab === "overdue") {
      setTab(paramTab);
    }

    fetch("/api/student/dashboard")
      .then((r) => r.json())
      .then((d) => {
        setAllExams(d.all_exams || []);
        setSubmittedAttempts(d.submitted_attempts || []);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const persistArchived = (next: string[]) => {
    setArchivedIds(next);
    try {
      localStorage.setItem(ARCHIVE_STORAGE_KEY, JSON.stringify(next));
    } catch {}
  };

  const toggleArchive = (examId: string) => {
    if (archivedIds.includes(examId)) {
      persistArchived(archivedIds.filter((id) => id !== examId));
    } else {
      persistArchived([...archivedIds, examId]);
    }
  };

  const unifiedRows = useMemo<UnifiedRow[]>(() => {
    const attemptByExam = new Map<string, AttemptItem>();
    for (const a of submittedAttempts) {
      if (a.status !== "submitted") continue;
      if (!attemptByExam.has(a.exam_id)) {
        attemptByExam.set(a.exam_id, a);
      }
    }

    return allExams.map((e) => {
      const latest = attemptByExam.get(e.id);
      return {
        id: e.id,
        code: e.code,
        title: e.title,
        subject: e.subject || "Tổng hợp",
        duration_min: e.duration_min,
        total_questions: e.total_questions,
        teacher_name: e.owner_name || "Giáo viên",
        updated_at: e.updated_at,
        status: latest ? "done" : "pending",
        score: latest?.score ?? null,
        max_score: latest?.max_score ?? null,
        latest_attempt_id: latest?.id ?? null,
      };
    });
  }, [allExams, submittedAttempts]);

  const subjects = useMemo(() => {
    const set = new Set<string>(["Tất cả"]);
    for (const r of unifiedRows) {
      if (r.subject) set.add(r.subject);
    }
    return Array.from(set);
  }, [unifiedRows]);

  const archivedCount = useMemo(
    () => unifiedRows.filter((r) => archivedIds.includes(r.id)).length,
    [unifiedRows, archivedIds]
  );

  const visibleRows = useMemo(() => {
    const today = new Date();
    const q = query.trim().toLowerCase();

    return unifiedRows.filter((row) => {
      const isArchived = archivedIds.includes(row.id);
      if (showArchived ? !isArchived : isArchived) return false;

      if (!showArchived) {
        if (tab === "today" && !isSameDay(row.updated_at, today)) return false;
        if (tab === "overdue" && row.status !== "overdue") return false;
        if (tab === "pending" && row.status !== "pending") return false;
        if (tab === "done" && row.status !== "done") return false;
      }

      if (subjectFilter !== "Tất cả" && row.subject !== subjectFilter) return false;

      if (q) {
        const hay = `${row.title} ${row.subject} ${row.code} ${row.teacher_name}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [unifiedRows, archivedIds, showArchived, tab, subjectFilter, query]);

  const activeTotalCount = showArchived
    ? archivedCount
    : unifiedRows.filter((r) => !archivedIds.includes(r.id)).length;

  const hasActiveFilter = query.trim().length > 0 || subjectFilter !== "Tất cả";

  const handleJoinCode = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = code.trim();
    if (!clean) return;
    router.push(`/exam/${encodeURIComponent(clean)}`);
  };

  const tabs: { id: StatusTab; label: string }[] = [
    { id: "all", label: "Tất cả" },
    { id: "today", label: "Hôm nay" },
    { id: "overdue", label: "Quá hạn" },
    { id: "pending", label: "Cần làm" },
    { id: "done", label: "Đã xong" },
  ];

  return (
    <AppShell backHref="/" backLabel="Quay lại">
      <div className="max-w-5xl mx-auto px-6 py-7 space-y-5">
        {/* Heading matching Azota /student/assignments */}
        <div className="space-y-0.5">
          <h1 className="text-xl font-bold text-azota-text">
            {showArchived ? "Đã lưu trữ" : "Được giao"}
          </h1>
          <p className="text-xs text-azota-muted">{activeTotalCount} bài</p>
        </div>

        {/* Status tabs + filter + archive button */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          {showArchived ? (
            <button
              type="button"
              onClick={() => setShowArchived(false)}
              className="h-9 px-4 rounded-xl bg-azota-card border border-azota-border text-xs font-semibold text-azota-text hover:bg-azota-cardHover transition"
            >
              Quay lại danh sách bài được giao
            </button>
          ) : (
            <div
              role="tablist"
              aria-label="Trạng thái"
              className="inline-flex flex-wrap items-center gap-0.5 rounded-full bg-azota-card border border-azota-border p-1 shadow-card"
            >
              {tabs.map((t) => {
                const active = tab === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setTab(t.id)}
                    className={`h-8 px-4 rounded-full text-xs font-semibold transition ${
                      active
                        ? "bg-azota-purple shadow-sm"
                        : "text-azota-muted hover:text-azota-text"
                    }`}
                    style={active ? { color: "#ffffff" } : undefined}
                  >
                    {t.label}
                  </button>
                );
              })}
            </div>
          )}

          <div className="relative flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowFilter((v) => !v)}
              className={`h-9 px-3.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 transition shadow-card ${
                showFilter || hasActiveFilter
                  ? "bg-azota-purple border-azota-purple"
                  : "bg-azota-card border-azota-border text-azota-text hover:bg-azota-cardHover"
              }`}
              style={showFilter || hasActiveFilter ? { color: "#ffffff" } : undefined}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>Bộ lọc</span>
            </button>

            <button
              type="button"
              onClick={() => setShowArchived((v) => !v)}
              title={`Đã lưu trữ, ${archivedCount} bài`}
              aria-label={`Đã lưu trữ, ${archivedCount} bài`}
              className={`h-9 w-9 rounded-xl border flex items-center justify-center transition shadow-card relative ${
                showArchived
                  ? "bg-azota-purple border-azota-purple"
                  : "bg-azota-card border-azota-border text-azota-muted hover:text-azota-text hover:bg-azota-cardHover"
              }`}
              style={showArchived ? { color: "#ffffff" } : undefined}
            >
              <Trash2 className="w-4 h-4" />
              {archivedCount > 0 && !showArchived && (
                <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-azota-purple text-[10px] font-bold flex items-center justify-center" style={{ color: "#ffffff" }}>
                  {archivedCount}
                </span>
              )}
            </button>

            {showFilter && (
              <>
                <div className="fixed inset-0 z-30" onClick={() => setShowFilter(false)} />
                <div className="absolute right-0 top-11 z-40 w-80 rounded-2xl bg-azota-card border border-azota-border p-4 shadow-2xl space-y-4">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-azota-text">Bộ lọc & Nhập mã đề</span>
                    <button
                      type="button"
                      onClick={() => setShowFilter(false)}
                      className="p-1 rounded-lg text-azota-muted hover:text-azota-text hover:bg-azota-pill"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-[11px] font-semibold text-azota-muted">Tìm kiếm</label>
                    <div className="relative">
                      <Search className="w-3.5 h-3.5 text-azota-muted absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        value={query}
                        onChange={(e) => setQuery(e.target.value)}
                        placeholder="Tên bài, giáo viên, mã đề..."
                        className="w-full h-9 pl-8 pr-3 rounded-xl bg-azota-canvas border border-azota-border text-xs text-azota-text placeholder:text-azota-muted focus:outline-none focus:border-azota-purple"
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-[11px] font-semibold text-azota-muted">Môn học</label>
                    <select
                      value={subjectFilter}
                      onChange={(e) => setSubjectFilter(e.target.value)}
                      className="w-full h-9 px-3 rounded-xl bg-azota-canvas border border-azota-border text-xs text-azota-text focus:outline-none focus:border-azota-purple"
                    >
                      {subjects.map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </select>
                  </div>

                  <form
                    onSubmit={(e) => {
                      setShowFilter(false);
                      handleJoinCode(e);
                    }}
                    className="pt-3 border-t border-azota-borderSubtle space-y-2"
                  >
                    <label className="text-[11px] font-semibold text-azota-muted inline-flex items-center gap-1">
                      <KeyRound className="w-3 h-3" />
                      Nhập mã đề thi nhanh
                    </label>
                    <div className="flex items-center gap-2">
                      <input
                        value={code}
                        onChange={(e) => setCode(e.target.value)}
                        placeholder="VD: ab12cd"
                        className="flex-1 min-w-0 h-9 px-3 rounded-xl bg-azota-canvas border border-azota-border text-xs text-azota-text placeholder:text-azota-muted focus:outline-none focus:border-azota-purple"
                      />
                      <button
                        type="submit"
                        className="h-9 px-3 rounded-xl bg-azota-purple hover:bg-azota-purpleHover text-xs font-semibold shrink-0"
                        style={{ color: "#ffffff" }}
                      >
                        Mở đề
                      </button>
                    </div>
                  </form>

                  {hasActiveFilter && (
                    <button
                      type="button"
                      onClick={() => {
                        setQuery("");
                        setSubjectFilter("Tất cả");
                      }}
                      className="w-full h-8 rounded-lg bg-azota-pill hover:bg-azota-cardHover text-[11px] font-semibold text-azota-text"
                    >
                      Xóa bộ lọc
                    </button>
                  )}
                </div>
              </>
            )}
          </div>
        </div>

        {/* Clean 4-column table matching Azota /student/assignments */}
        <section className="rounded-2xl bg-azota-card border border-azota-border overflow-hidden shadow-card">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[640px]">
              <thead>
                <tr className="border-b border-azota-borderSubtle text-[12px] font-semibold text-azota-muted">
                  <th className="py-3.5 px-5 w-[44%]">Bài</th>
                  <th className="py-3.5 px-4 w-[20%]">Giáo viên</th>
                  <th className="py-3.5 px-4 w-[16%]">Trạng thái</th>
                  <th className="py-3.5 px-4 w-[10%]">Điểm</th>
                  <th className="py-3.5 px-4 w-[10%] text-right" aria-label="Thao tác" />
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan={5} className="py-16 text-center text-sm text-azota-muted">
                      Đang tải danh sách bài...
                    </td>
                  </tr>
                ) : visibleRows.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-16 px-6 text-center">
                      <div className="flex flex-col items-center justify-center gap-3">
                        <div
                          className="w-12 h-12 rounded-2xl flex items-center justify-center"
                          style={{
                            backgroundColor: "rgb(var(--az-purple) / 0.12)",
                            color: "rgb(var(--az-purple))",
                          }}
                        >
                          <Inbox className="w-6 h-6" strokeWidth={1.8} />
                        </div>
                        <div className="space-y-1">
                          <div className="text-sm font-bold text-azota-text">
                            {showArchived
                              ? "Chưa có bài nào được lưu trữ"
                              : "Chưa có đề thi, bài tập nào"}
                          </div>
                          <p className="text-xs text-azota-muted">
                            {showArchived
                              ? "Các bài bạn tạm lưu trữ sẽ xuất hiện ở đây."
                              : "Bài mới giáo viên giao sẽ hiện ở đây."}
                          </p>
                        </div>
                      </div>
                    </td>
                  </tr>
                ) : (
                  visibleRows.map((row) => (
                    <tr
                      key={row.id}
                      className="border-b last:border-b-0 border-azota-borderSubtle hover:bg-azota-cardHover/60 transition"
                    >
                      <td className="py-3.5 px-5">
                        <div className="space-y-0.5 min-w-0">
                          <Link
                            href={`/exam/${encodeURIComponent(row.code)}`}
                            className="text-sm font-semibold text-azota-text hover:text-azota-purple transition block truncate"
                          >
                            {row.title}
                          </Link>
                          <div className="text-[11px] text-azota-muted flex flex-wrap items-center gap-x-2.5 gap-y-0.5">
                            <span>{row.subject}</span>
                            <span>·</span>
                            <span>{row.total_questions} câu</span>
                            <span>·</span>
                            <span className="inline-flex items-center gap-0.5">
                              <Clock className="w-3 h-3" />
                              {row.duration_min}p
                            </span>
                            <span>·</span>
                            <span className="font-mono">Mã: {row.code}</span>
                          </div>
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-xs text-azota-text">{row.teacher_name}</td>
                      <td className="py-3.5 px-4">
                        {row.status === "done" ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-[11px] font-semibold text-emerald-500">
                            <CheckCircle2 className="w-3 h-3" />
                            Đã xong
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-500/15 border border-amber-500/30 text-[11px] font-semibold text-amber-500">
                            Cần làm
                          </span>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-xs font-bold text-azota-orange">
                        {row.status === "done" && row.score !== null
                          ? `${row.score} / ${row.max_score ?? 10}`
                          : "-"}
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="flex items-center justify-end gap-1.5">
                          {row.status === "done" && row.latest_attempt_id ? (
                            <>
                              <Link
                                href={`/exam/${encodeURIComponent(row.code)}/result/${encodeURIComponent(row.latest_attempt_id)}`}
                                title="Xem kết quả"
                                className="h-7 px-2.5 rounded-lg bg-azota-pill hover:bg-azota-canvas border border-azota-border text-[11px] font-semibold text-azota-text inline-flex items-center gap-1"
                              >
                                <ExternalLink className="w-3 h-3" />
                                <span>Xem</span>
                              </Link>
                              <Link
                                href={`/exam/${encodeURIComponent(row.code)}`}
                                title="Làm lại"
                                className="h-7 w-7 rounded-lg bg-azota-purple hover:bg-azota-purpleHover flex items-center justify-center"
                                style={{ color: "#ffffff" }}
                              >
                                <RotateCcw className="w-3 h-3" />
                              </Link>
                            </>
                          ) : (
                            <Link
                              href={`/exam/${encodeURIComponent(row.code)}`}
                              className="h-7 px-3 rounded-lg bg-azota-purple hover:bg-azota-purpleHover text-[11px] font-semibold inline-flex items-center shrink-0"
                              style={{ color: "#ffffff" }}
                            >
                              Làm bài
                            </Link>
                          )}
                          <button
                            type="button"
                            onClick={() => toggleArchive(row.id)}
                            title={showArchived ? "Khôi phục" : "Lưu trữ"}
                            className="h-7 w-7 rounded-lg text-azota-muted hover:text-azota-text hover:bg-azota-pill flex items-center justify-center transition"
                          >
                            {showArchived ? (
                              <ArchiveRestore className="w-3.5 h-3.5" />
                            ) : (
                              <Trash2 className="w-3.5 h-3.5" />
                            )}
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </AppShell>
  );
}
