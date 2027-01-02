"use client";

import { AlertTriangle, ExternalLink } from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import React, { useEffect, useState } from "react";
import { AppShell } from "@/components/AppShell";

interface AttemptRow {
  id: string;
  participant_name: string;
  score: number | null;
  max_score: number;
  violation_count: number;
  submitted_at: string;
}

export default function ExamAttemptsPage() {
  const params = useParams<{ id: string }>();
  const [attempts, setAttempts] = useState<AttemptRow[]>([]);
  const [examTitle, setExamTitle] = useState("");
  const [examCode, setExamCode] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch(`/api/exams/${params.id}/attempts`)
      .then((r) => r.json())
      .then((d) => {
        setAttempts(d.attempts || []);
        setExamTitle(d.exam_title || "");
        setExamCode(d.exam_code || "");
      })
      .finally(() => setLoading(false));
  }, [params.id]);

  return (
    <AppShell backHref="/exams" backLabel="Đề thi của tôi">
      <div className="max-w-5xl mx-auto px-6 py-8 space-y-6">
        <div>
          <h1 className="text-xl font-bold text-azota-strong">Danh sách đã thi</h1>
          {examTitle && (
            <p className="text-sm text-azota-muted mt-1">
              {examTitle} · Mã đề <span className="font-mono text-blue-300">{examCode}</span>
            </p>
          )}
        </div>

        {loading ? (
          <div className="text-sm text-azota-muted text-center py-12">Đang tải...</div>
        ) : attempts.length === 0 ? (
          <div className="rounded-xl bg-azota-card border border-azota-border p-10 text-center text-sm text-azota-muted">
            Chưa có lượt làm bài nào.
          </div>
        ) : (
          <div className="rounded-2xl bg-azota-card border border-azota-border overflow-hidden">
            <table className="w-full text-sm">
              <thead className="bg-azota-rail text-xs uppercase text-azota-muted">
                <tr>
                  <th className="text-left px-4 py-3">Thí sinh</th>
                  <th className="text-center px-3 py-3">Điểm</th>
                  <th className="text-center px-3 py-3">Thoát màn hình</th>
                  <th className="text-left px-4 py-3">Nộp lúc</th>
                  <th className="text-right px-4 py-3">Chi tiết</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-azota-borderSubtle">
                {attempts.map((a) => (
                  <tr key={a.id} className="hover:bg-azota-cardHover/50">
                    <td className="px-4 py-3 font-medium text-azota-strong">{a.participant_name}</td>
                    <td className="px-3 py-3 text-center font-bold text-azota-orange">
                      {a.score ?? 0} / {a.max_score}
                    </td>
                    <td className="px-3 py-3 text-center">
                      {a.violation_count > 0 ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 text-xs">
                          <AlertTriangle className="w-3 h-3" /> {a.violation_count} lần
                        </span>
                      ) : (
                        <span className="text-xs text-emerald-400">0</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-xs text-azota-muted">
                      {a.submitted_at ? new Date(a.submitted_at).toLocaleString("vi-VN") : "—"}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Link
                        href={`/exam/${examCode}/result/${a.id}`}
                        className="inline-flex items-center gap-1 text-xs text-blue-400 hover:underline"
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
      </div>
    </AppShell>
  );
}
