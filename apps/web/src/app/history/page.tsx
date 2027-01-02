"use client";

import { ExternalLink, Search, Bot, TrendingUp } from "lucide-react";
import dynamic from "next/dynamic";
import Link from "next/link";
import React, { useEffect, useMemo, useState } from "react";
import { AppShell } from "@/components/layout/AppShell";

const TrendAreaChart = dynamic(
  () => import("@/components/charts/EpioCharts").then((m) => m.TrendAreaChart),
  { ssr: false }
);

interface HistoryItem {
  id: string;
  exam_code: string;
  exam_title: string;
  subject: string;
  score: number;
  max_score: number;
  submitted_at: string;
}

export default function HistoryPage() {
  const [attempts, setAttempts] = useState<HistoryItem[]>([]);
  const [aiUsage, setAiUsage] = useState({ calls: 0, total_tokens: 0 });
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [subjectFilter, setSubjectFilter] = useState("all");

  useEffect(() => {
    fetch("/api/history")
      .then((r) => r.json())
      .then((d) => {
        setAttempts(d.attempts || []);
        if (d.ai_usage) setAiUsage(d.ai_usage);
      })
      .finally(() => setLoading(false));
  }, []);

  const subjects = useMemo(() => {
    const set = new Set<string>();
    for (const a of attempts) if (a.subject) set.add(a.subject);
    return Array.from(set).sort();
  }, [attempts]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return attempts.filter((a) => {
      if (subjectFilter !== "all" && a.subject !== subjectFilter) return false;
      if (q && !a.exam_title.toLowerCase().includes(q) && !a.exam_code.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [attempts, query, subjectFilter]);

  const stats = useMemo(() => {
    if (filtered.length === 0) {
      return { count: 0, avg10: 0, best10: 0, topSubject: "-" };
    }
    const normScores = filtered.map((a) =>
      a.max_score > 0 ? Math.min(10, Math.max(0, (Number(a.score || 0) / a.max_score) * 10)) : 0
    );
    const avg10 = Math.round((normScores.reduce((s, v) => s + v, 0) / normScores.length) * 100) / 100;
    const best10 = Math.round(Math.max(...normScores) * 100) / 100;
    const freq = new Map<string, number>();
    for (const a of filtered) {
      const k = a.subject || "Tổng hợp";
      freq.set(k, (freq.get(k) || 0) + 1);
    }
    const topSubject = Array.from(freq.entries()).sort((a, b) => b[1] - a[1])[0]?.[0] || "-";
    return { count: filtered.length, avg10, best10, topSubject };
  }, [filtered]);

  const chartData = useMemo(() => {
    return [...filtered]
      .filter((a) => a.submitted_at)
      .sort((a, b) => new Date(a.submitted_at).getTime() - new Date(b.submitted_at).getTime())
      .slice(-20)
      .map((a) => {
        const score10 =
          a.max_score > 0 ? Math.min(10, Math.max(0, (Number(a.score || 0) / a.max_score) * 10)) : 0;
        const d = new Date(a.submitted_at);
        return {
          label: `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}`,
          avg10: Math.round(score10 * 100) / 100,
          subtitle: a.exam_title,
        };
      });
  }, [filtered]);

  return (
    <AppShell backHref="/" backLabel="Trang chủ">
      <div className="max-w-5xl mx-auto px-3.5 sm:px-6 py-5 sm:py-8 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-xl font-bold text-azota-text">Lịch sử làm bài</h1>
            <p className="text-sm text-azota-muted">
              Các lượt làm bài bạn đã nộp trên tài khoản hiện tại.
            </p>
          </div>
          <Link
            href="/account?tab=ai"
            className="inline-flex items-center gap-2 px-3 py-2 rounded-xl bg-azota-card hover:bg-azota-cardHover border border-azota-border text-xs text-azota-muted transition"
          >
            <Bot className="w-4 h-4 text-azota-purple" />
            <span>
              AI đã dùng: <strong className="text-azota-text">{aiUsage.calls}</strong> lượt (
              <strong className="text-azota-text">{aiUsage.total_tokens}</strong> token)
            </span>
          </Link>
        </div>

        {/* Personal KPIs */}
        {attempts.length > 0 && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="rounded-2xl bg-azota-card border border-azota-border p-4">
              <div className="text-[11px] text-azota-muted">Tổng lượt làm</div>
              <div className="text-2xl font-bold text-azota-text mt-0.5">{stats.count}</div>
            </div>
            <div className="rounded-2xl bg-azota-card border border-azota-border p-4">
              <div className="text-[11px] text-azota-muted">Điểm TB (hệ 10)</div>
              <div className="text-2xl font-bold text-azota-purple mt-0.5">{stats.avg10}</div>
            </div>
            <div className="rounded-2xl bg-azota-card border border-azota-border p-4">
              <div className="text-[11px] text-azota-muted">Cao nhất (hệ 10)</div>
              <div className="text-2xl font-bold text-emerald-400 mt-0.5">{stats.best10}</div>
            </div>
            <div className="rounded-2xl bg-azota-card border border-azota-border p-4">
              <div className="text-[11px] text-azota-muted">Môn thường làm</div>
              <div className="text-base font-bold text-azota-text mt-1.5 truncate">
                {stats.topSubject}
              </div>
            </div>
          </div>
        )}

        {/* Recharts Score Progress Chart (Light & Dark aware) */}
        {chartData.length >= 2 && (
          <section className="rounded-2xl bg-azota-card border border-azota-border p-5 space-y-3 shadow-card">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-azota-text flex items-center gap-2">
                <TrendingUp className="w-4 h-4 text-azota-purple" />
                <span>Biểu đồ tiến bộ ({chartData.length} bài gần nhất, quy đổi hệ 10)</span>
              </h2>
            </div>
            <TrendAreaChart data={chartData} height={220} valueLabel="Điểm bài thi" />
          </section>
        )}

        {/* Filter bar */}
        {attempts.length > 0 && (
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="w-4 h-4 text-azota-muted absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Tìm tên đề thi, mã đề..."
                className="w-full h-9 pl-9 pr-3 rounded-xl bg-azota-card border border-azota-border text-xs text-azota-text placeholder:text-azota-muted"
              />
            </div>
            {subjects.length > 1 && (
              <select
                value={subjectFilter}
                onChange={(e) => setSubjectFilter(e.target.value)}
                className="h-9 px-3 rounded-xl bg-azota-card border border-azota-border text-xs text-azota-text"
              >
                <option value="all">Tất cả môn học</option>
                {subjects.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            )}
          </div>
        )}

        {loading ? (
          <div className="text-center text-sm text-azota-muted py-12">Đang tải...</div>
        ) : filtered.length === 0 ? (
          <div className="rounded-xl bg-azota-card border border-azota-border p-10 text-center text-sm text-azota-muted">
            Chưa có lịch sử làm bài phù hợp.
          </div>
        ) : (
          <div className="space-y-3">
            {filtered.map((a) => (
              <Link
                key={a.id}
                href={`/exam/${a.exam_code}/result/${a.id}`}
                className="rounded-xl bg-azota-card hover:bg-azota-cardHover border border-azota-border p-4 flex items-center justify-between gap-4 transition"
              >
                <div className="min-w-0 space-y-1">
                  <div className="font-semibold text-azota-text truncate">{a.exam_title}</div>
                  <div className="text-xs text-azota-muted">
                    {a.subject} · {new Date(a.submitted_at).toLocaleString("vi-VN")}
                  </div>
                </div>
                <div className="flex items-center gap-4 shrink-0">
                  <div className="text-right">
                    <div className="font-bold text-azota-orange text-sm">
                      {a.score} / {a.max_score}
                    </div>
                  </div>
                  <ExternalLink className="w-4 h-4 text-azota-muted" />
                </div>
              </Link>
            ))}
          </div>
        )}
      </div>
    </AppShell>
  );
}
