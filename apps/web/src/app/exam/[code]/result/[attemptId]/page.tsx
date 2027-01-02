"use client";

import { AlertTriangle, ArrowLeft, CheckCircle2, EyeOff, HelpCircle, Lock, XCircle } from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import React, { useEffect, useState } from "react";
import { AppShell } from "@/components/AppShell";

interface GradeDetail {
  question_id: string;
  type: string;
  earned: number | null;
  max_points: number;
  is_correct: boolean | null;
  correct_sub_count?: number;
  total_sub_count?: number;
  user_answer?: unknown;
  expected?: unknown;
  explanation_text?: string;
  answer_hidden_for_retry?: boolean;
}

interface AttemptData {
  id: string;
  exam_code: string;
  exam_title: string;
  participant_name: string;
  score: number | null;
  max_score: number;
  can_show_score: boolean;
  can_show_answers: boolean;
  violation_count: number;
  submitted_at: string;
  details: GradeDetail[];
  is_owner: boolean;
}

export default function ResultPage() {
  const params = useParams<{ code: string; attemptId: string }>();
  const [attempt, setAttempt] = useState<AttemptData | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    fetch(`/api/attempts/${params.attemptId}`)
      .then(async (r) => {
        const d = await r.json();
        if (!r.ok) throw new Error(d.error || "Không tải được kết quả.");
        setAttempt(d.attempt);
      })
      .catch((e) => setError(e.message));
  }, [params.attemptId]);

  const ratio =
    attempt && attempt.score !== null && attempt.max_score > 0
      ? Math.round((attempt.score / attempt.max_score) * 100)
      : 0;

  return (
    <AppShell backHref={`/exam/${params.code}`} backLabel="Trang đề thi">
      <div className="max-w-3xl mx-auto px-6 py-10 space-y-6">
        {error ? (
          <div className="rounded-xl bg-azota-card border border-azota-border p-8 text-center text-rose-300 text-sm">
            {error}
          </div>
        ) : !attempt ? (
          <div className="text-center text-azota-muted text-sm py-12">Đang tải kết quả...</div>
        ) : (
          <>
            <div className="rounded-2xl bg-azota-card border border-azota-border p-8 text-center space-y-4">
              <div className="text-xs uppercase tracking-wider text-azota-muted">
                Kết quả bài làm
              </div>
              <h1 className="text-xl font-bold text-azota-strong">{attempt.exam_title}</h1>
              <div className="text-sm text-slate-300">
                Thí sinh: <strong className="text-azota-strong">{attempt.participant_name}</strong>
              </div>

              {attempt.can_show_score && attempt.score !== null ? (
                <>
                  <div className="inline-flex items-baseline gap-1 px-6 py-4 rounded-2xl bg-azota-canvas border border-azota-border">
                    <span className="text-4xl font-bold text-azota-orange">{attempt.score}</span>
                    <span className="text-lg text-azota-muted">/ {attempt.max_score}</span>
                  </div>
                  <div className="text-xs text-azota-muted">
                    Đạt {ratio}% · Nộp lúc {new Date(attempt.submitted_at).toLocaleString("vi-VN")}
                  </div>
                </>
              ) : (
                <div className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-azota-canvas border border-azota-border text-sm text-slate-300">
                  <Lock className="w-4 h-4 text-amber-300" />
                  <span>Bài đã nộp thành công. Chủ đề hiện chưa mở xem điểm.</span>
                </div>
              )}

              {attempt.violation_count > 0 && (
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-500/15 text-amber-300 text-xs">
                  <AlertTriangle className="w-3.5 h-3.5" />
                  Ghi nhận rời màn hình: {attempt.violation_count} lần
                </div>
              )}

              <div className="flex flex-wrap justify-center gap-3 pt-2">
                <Link
                  href={`/exam/${attempt.exam_code}/take`}
                  className="h-10 px-5 rounded-lg bg-azota-orange hover:bg-azota-orangeHover text-sm font-semibold text-white inline-flex items-center"
                >
                  Làm lại
                </Link>
                <Link
                  href="/history"
                  className="h-10 px-5 rounded-lg bg-azota-pill hover:bg-azota-cardHover border border-azota-border text-sm font-medium text-azota-strong inline-flex items-center gap-1.5"
                >
                  <ArrowLeft className="w-4 h-4" /> Lịch sử làm bài
                </Link>
              </div>
            </div>

            {attempt.can_show_answers ? (
              <div className="rounded-2xl bg-azota-card border border-azota-border p-6 space-y-3">
                <h2 className="text-sm font-semibold text-azota-strong">Chi tiết từng câu</h2>
                <div className="divide-y divide-azota-borderSubtle">
                  {attempt.details.map((d, i) => (
                    <div key={d.question_id} className="py-3 space-y-1">
                      <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
                        <div className="flex items-center gap-2.5">
                          {d.is_correct === true ? (
                            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                          ) : d.is_correct === false ? (
                            <XCircle className="w-4 h-4 text-rose-400 shrink-0" />
                          ) : (
                            <HelpCircle className="w-4 h-4 text-amber-300 shrink-0" />
                          )}
                          <span className="font-medium text-azota-strong">Câu {i + 1}</span>
                          <span className="text-xs text-azota-muted uppercase">
                            {d.type === "true_false"
                              ? `Đ/S (${d.correct_sub_count ?? 0}/${d.total_sub_count ?? 4} ý)`
                              : d.type === "short_answer"
                              ? "Trả lời ngắn"
                              : d.type === "essay"
                              ? "Tự luận"
                              : "MCQ"}
                          </span>
                        </div>
                        <div className="text-xs text-slate-300 flex flex-wrap items-center gap-3">
                          {d.answer_hidden_for_retry ? (
                            <span className="inline-flex items-center gap-1 text-amber-300">
                              <EyeOff className="w-3.5 h-3.5" /> Đã ẩn đáp án đúng để tự làm lại
                            </span>
                          ) : (
                            d.expected !== null &&
                            d.expected !== undefined &&
                            typeof d.expected !== "object" && (
                              <span>
                                ĐA đúng: <strong className="text-emerald-300">{String(d.expected)}</strong>
                              </span>
                            )
                          )}
                          {d.earned !== null && (
                            <span className="font-semibold text-blue-300">
                              +{d.earned}/{d.max_points}đ
                            </span>
                          )}
                        </div>
                      </div>
                      {d.explanation_text && (
                        <div className="pl-6 text-xs text-blue-200/90">
                          <strong>Lời giải:</strong> {d.explanation_text}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <div className="rounded-xl bg-azota-card border border-azota-border p-5 text-center text-xs text-azota-muted">
                Đáp án và lời giải chi tiết hiện đang được ẩn theo cấu hình của đề thi.
              </div>
            )}
          </>
        )}
      </div>
    </AppShell>
  );
}
