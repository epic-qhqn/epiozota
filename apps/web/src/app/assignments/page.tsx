"use client";

import {
  Check,
  ClipboardCheck,
  Clock,
  Copy,
  Edit3,
  FileText,
  Plus,
  Search,
  Trash2,
} from "lucide-react";
import Link from "next/link";
import React, { useEffect, useMemo, useState } from "react";
import { AppShell } from "@/components/layout/AppShell";
import type { AssignmentDTO } from "@/lib/types";

export default function AssignmentsPage() {
  const [items, setItems] = useState<AssignmentDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "published" | "draft">("all");
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/assignments?scope=mine")
      .then((r) => r.json())
      .then((d) => setItems(d.assignments || []))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter((a) => {
      if (statusFilter !== "all" && a.status !== statusFilter) return false;
      if (q) {
        const hay = `${a.title} ${a.subject} ${a.grade_level} ${a.code}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [items, query, statusFilter]);

  const copyLink = (a: AssignmentDTO) => {
    navigator.clipboard.writeText(`${window.location.origin}/assignment/${a.code}`);
    setCopiedId(a.id);
    setTimeout(() => setCopiedId(null), 1600);
  };

  const handleDelete = async (a: AssignmentDTO) => {
    const ok = window.confirm(`Xóa bài tập "${a.title}" và toàn bộ bài nộp liên quan?`);
    if (!ok) return;
    setDeletingId(a.id);
    try {
      const res = await fetch(`/api/assignments/${a.id}`, { method: "DELETE" });
      if (res.ok) {
        setItems((prev) => prev.filter((x) => x.id !== a.id));
      }
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <AppShell backHref="/" backLabel="Quay lại">
      <div className="max-w-6xl mx-auto px-4 sm:px-3.5 sm:px-6 py-5 sm:py-7 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold text-azota-text">Bài tập</h1>
            <p className="text-xs text-azota-muted mt-0.5">
              {items.length} bài tập đã tạo
            </p>
          </div>
          <Link
            href="/assignments/new"
            className="h-10 px-4 rounded-xl bg-azota-purple hover:bg-azota-purpleHover text-xs font-semibold text-white inline-flex items-center gap-1.5 shadow-glowPurple"
            style={{ color: "#ffffff" }}
          >
            <Plus className="w-4 h-4" /> Tạo bài tập
          </Link>
        </div>

        {items.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex rounded-xl bg-azota-card border border-azota-border p-1">
              {(
                [
                  { id: "all", label: "Tất cả" },
                  { id: "published", label: "Đã xuất bản" },
                  { id: "draft", label: "Nháp" },
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setStatusFilter(t.id)}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition ${
                    statusFilter === t.id
                      ? "bg-azota-purple text-white shadow-sm"
                      : "text-azota-muted hover:text-azota-text"
                  }`}
                  style={statusFilter === t.id ? { color: "#ffffff" } : undefined}
                >
                  {t.label}
                </button>
              ))}
            </div>
            <div className="relative w-full sm:w-72">
              <Search className="w-4 h-4 text-azota-muted absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Tìm tên bài tập, môn học, mã..."
                className="w-full h-9 rounded-xl bg-azota-card border border-azota-border pl-9 pr-3 text-xs text-azota-text placeholder:text-azota-muted focus:outline-none focus:border-azota-purple"
              />
            </div>
          </div>
        )}

        {loading ? (
          <div className="text-center text-sm text-azota-muted py-12">Đang tải...</div>
        ) : items.length === 0 ? (
          <div className="rounded-2xl bg-azota-card border border-azota-border p-14 text-center space-y-4 shadow-card">
            <div className="w-16 h-16 rounded-full bg-azota-purple/15 border border-dashed border-azota-purple/40 text-azota-purple flex items-center justify-center mx-auto">
              <FileText className="w-9 h-9" />
            </div>
            <div className="space-y-1">
              <div className="text-base font-semibold text-azota-text">Chưa có bài tập nào</div>
              <p className="text-xs text-azota-muted">
                Tạo bài tập rồi giao cho lớp để học sinh nộp bài.
              </p>
            </div>
            <div className="flex flex-wrap justify-center gap-3 pt-1">
              <Link
                href="/assignments/new"
                className="h-10 px-5 rounded-xl bg-azota-purple hover:bg-azota-purpleHover text-sm font-semibold text-white inline-flex items-center gap-1.5 shadow-glowPurple"
                style={{ color: "#ffffff" }}
              >
                <Plus className="w-4 h-4" /> Tạo bài tập
              </Link>
              <Link
                href="/exams/new"
                className="h-10 px-5 rounded-xl bg-azota-pill hover:bg-azota-cardHover border border-azota-border text-sm font-medium text-azota-text inline-flex items-center"
              >
                Tạo đề thi từ file
              </Link>
            </div>
          </div>
        ) : filtered.length === 0 ? (
          <div className="rounded-2xl bg-azota-card border border-azota-border p-10 text-center text-sm text-azota-muted">
            Không tìm thấy bài tập nào khớp bộ lọc.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filtered.map((a) => (
              <div
                key={a.id}
                className="rounded-2xl bg-azota-card border border-azota-border p-5 flex flex-col justify-between gap-4 shadow-card hover:border-azota-purple/50 transition"
              >
                <div className="space-y-2.5 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        a.status === "published"
                          ? "bg-emerald-500/15 text-emerald-400"
                          : "bg-amber-500/15 text-amber-400"
                      }`}
                    >
                      {a.status === "published" ? "Đã xuất bản" : "Nháp"}
                    </span>
                    <span className="text-[11px] font-mono text-azota-muted">{a.code}</span>
                  </div>

                  <div className="text-sm font-bold text-azota-text line-clamp-2">{a.title}</div>

                  <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-azota-muted">
                    <span className="px-2 py-0.5 rounded-md bg-azota-pill border border-azota-borderSubtle">
                      {a.subject || "Tổng hợp"}
                    </span>
                    {a.grade_level && (
                      <span className="px-2 py-0.5 rounded-md bg-azota-pill border border-azota-borderSubtle">
                        {a.grade_level}
                      </span>
                    )}
                    {a.classroom_names && a.classroom_names.length > 0 && (
                      <span className="px-2 py-0.5 rounded-md bg-azota-purple/10 text-azota-purple font-medium">
                        {a.classroom_names.length} lớp
                      </span>
                    )}
                  </div>

                  <div className="text-[11px] text-azota-muted flex flex-wrap items-center gap-3 pt-1">
                    <span className="inline-flex items-center gap-1">
                      <ClipboardCheck className="w-3.5 h-3.5 text-azota-purple" />
                      {a.submission_count || 0} đã nộp ({a.graded_count || 0} đã chấm)
                    </span>
                    {a.due_at && (
                      <span className="inline-flex items-center gap-1">
                        <Clock className="w-3.5 h-3.5" />
                        Hạn: {new Date(a.due_at).toLocaleDateString("vi-VN")}
                      </span>
                    )}
                  </div>
                </div>

                <div className="pt-3 border-t border-azota-borderSubtle flex flex-wrap items-center justify-between gap-2">
                  <Link
                    href={`/assignments/${a.id}/submissions`}
                    className="h-8 px-3 rounded-lg bg-azota-purple hover:bg-azota-purpleHover text-xs font-semibold text-white inline-flex items-center gap-1"
                    style={{ color: "#ffffff" }}
                  >
                    <ClipboardCheck className="w-3.5 h-3.5" /> Chấm bài
                  </Link>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => copyLink(a)}
                      title="Sao chép link giao bài"
                      className="h-8 w-8 rounded-lg bg-azota-pill hover:bg-azota-cardHover border border-azota-borderSubtle flex items-center justify-center text-azota-muted hover:text-azota-text"
                    >
                      {copiedId === a.id ? (
                        <Check className="w-3.5 h-3.5 text-emerald-400" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                    </button>
                    <Link
                      href={`/assignments/${a.id}/edit`}
                      title="Sửa bài tập"
                      className="h-8 w-8 rounded-lg bg-azota-pill hover:bg-azota-cardHover border border-azota-borderSubtle flex items-center justify-center text-azota-muted hover:text-azota-text"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </Link>
                    <button
                      type="button"
                      disabled={deletingId === a.id}
                      onClick={() => void handleDelete(a)}
                      title="Xóa bài tập"
                      className="h-8 w-8 rounded-lg bg-azota-pill hover:bg-rose-500/15 border border-azota-borderSubtle flex items-center justify-center text-azota-muted hover:text-rose-400 disabled:opacity-40"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </AppShell>
  );
}
