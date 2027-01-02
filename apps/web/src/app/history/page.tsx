"use client";

import { ExternalLink, Sparkles } from "lucide-react";
import Link from "next/link";
import React, { useEffect, useState } from "react";
import { AppShell } from "@/components/AppShell";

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

  useEffect(() => {
    fetch("/api/history")
      .then((r) => r.json())
      .then((d) => {
        setAttempts(d.attempts || []);
        if (d.ai_usage) setAiUsage(d.ai_usage);
      })
      .finally(() => setLoading(false));
  }, []);

  return (
    <AppShell backHref="/" backLabel="Trang chủ">
      <div className="max-w-4xl mx-auto px-6 py-8 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-xl font-bold text-azota-strong">Lịch sử làm bài</h1>
            <p className="text-sm text-azota-muted">
              Các lượt làm bài bạn đã nộp trên tài khoản hiện tại.
            </p>
          </div>
          <div className="inline-flex items-center gap-2 px-3 py-2 rounded-xl bg-azota-card border border-azota-border text-xs text-slate-300">
            <Sparkles className="w-4 h-4 text-blue-400" />
            <span>
              AI đã dùng: <strong className="text-azota-strong">{aiUsage.calls}</strong> lượt (
              <strong className="text-azota-strong">{aiUsage.total_tokens}</strong> token)
            </span>
          </div>
        </div>

        {loading ? (
          <div className="text-center text-sm text-azota-muted py-12">Đang tải...</div>
        ) : attempts.length === 0 ? (
          <div className="rounded-xl bg-azota-card border border-azota-border p-10 text-center text-sm text-azota-muted">
            Chưa có lịch sử làm bài nào (hoặc bạn chưa đăng nhập).
          </div>
        ) : (
          <div className="space-y-3">
            {attempts.map((a) => (
              <Link
                key={a.id}
                href={`/exam/${a.exam_code}/result/${a.id}`}
                className="rounded-xl bg-azota-card hover:bg-azota-cardHover border border-azota-border p-4 flex items-center justify-between gap-4 transition"
              >
                <div className="min-w-0 space-y-1">
                  <div className="font-semibold text-azota-strong truncate">{a.exam_title}</div>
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
