"use client";

import {
  CalendarClock,
  ChevronRight,
  Clock,
  FileText,
  HelpCircle,
  Lock,
  QrCode,
  Users,
} from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import React, { useEffect, useState } from "react";
import { AppShell } from "@/components/layout/AppShell";
import type { ExamDTO } from "@/lib/types";

function getExamTypeLabel(exam: ExamDTO): string {
  const types = new Set(exam.groups.flatMap((g) => g.questions.map((q) => q.type)));
  if (types.size === 1) {
    if (types.has("mcq")) return "Trắc nghiệm";
    if (types.has("true_false")) return "Đúng / Sai";
    if (types.has("short_answer")) return "Trả lời ngắn";
    if (types.has("essay")) return "Tự luận";
  }
  return "Trắc nghiệm hỗn hợp";
}

export default function PreExamPage() {
  const params = useParams<{ code: string }>();
  const [exam, setExam] = useState<ExamDTO | null>(null);
  const [error, setError] = useState("");
  const [showQr, setShowQr] = useState(false);

  useEffect(() => {
    fetch(`/api/exams/${params.code}`)
      .then(async (r) => {
        const d = await r.json();
        if (!r.ok) throw new Error(d.error || "Không tìm thấy đề thi.");
        setExam(d.exam);
      })
      .catch((e) => setError(e.message));
  }, [params.code]);

  const timeWindowLabel = (e: ExamDTO) => {
    if (!e.config.open_at && !e.config.close_at) return "Không thời hạn";
    const fmt = (iso: string) =>
      new Date(iso).toLocaleString("vi-VN", { dateStyle: "short", timeStyle: "short" });
    if (e.config.open_at && e.config.close_at) return `${fmt(e.config.open_at)} -> ${fmt(e.config.close_at)}`;
    if (e.config.open_at) return `Mở từ ${fmt(e.config.open_at)}`;
    return `Đóng lúc ${fmt(e.config.close_at!)}`;
  };

  return (
    <AppShell backHref="/" backLabel="Quay lại">
      <div className="min-h-[calc(100vh-60px)] flex flex-col items-center justify-center px-4 py-12">
        {error ? (
          <div className="rounded-2xl bg-azota-card border border-azota-border p-8 text-center text-sm text-rose-500 max-w-md w-full shadow-sm">
            {error}
          </div>
        ) : !exam ? (
          <div className="text-sm text-azota-muted">Đang tải thông tin đề thi...</div>
        ) : (
          <div className="w-full max-w-[480px] flex flex-col items-center gap-5">
            <div className="w-full rounded-2xl bg-azota-card border border-azota-borderSubtle p-7 shadow-md space-y-6">
              <div className="text-center space-y-2.5">
                <h1 className="text-[18px] font-bold text-azota-text leading-snug tracking-tight">
                  {exam.title}
                </h1>
                {exam.config.header_note && (
                  <p className="text-xs text-azota-muted italic">{exam.config.header_note}</p>
                )}
                <div className="inline-flex items-center gap-2 text-xs text-azota-muted">
                  <span>
                    Mã đề thi: <strong className="font-mono text-azota-text">{exam.code}</strong>
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowQr(true)}
                    className="text-blue-500 hover:text-blue-600 transition"
                    title="Hiện mã QR chia sẻ"
                  >
                    <QrCode className="w-4 h-4" />
                  </button>
                  {exam.config.has_password && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-500/15 text-amber-600 dark:text-amber-300 text-[10px] font-medium">
                      <Lock className="w-3 h-3" /> Có mật khẩu
                    </span>
                  )}
                </div>
              </div>

              <div className="space-y-3.5 text-sm">
                <div className="flex items-center justify-between gap-4">
                  <span className="inline-flex items-center gap-2.5 text-azota-muted">
                    <Clock className="w-4 h-4 text-azota-muted" />
                    Thời gian làm bài
                  </span>
                  <span className="font-semibold text-azota-text">
                    {exam.duration_min === 0 ? "Không giới hạn" : `${exam.duration_min} phút`}
                  </span>
                </div>

                <div className="flex items-center justify-between gap-4">
                  <span className="inline-flex items-center gap-2.5 text-azota-muted shrink-0">
                    <CalendarClock className="w-4 h-4 text-azota-muted" />
                    Thời gian vào thi
                  </span>
                  <span className="font-semibold text-azota-text text-right text-xs">
                    {timeWindowLabel(exam)}
                  </span>
                </div>

                <div className="flex items-center justify-between gap-4">
                  <span className="inline-flex items-center gap-2.5 text-azota-muted">
                    <HelpCircle className="w-4 h-4 text-azota-muted" />
                    Số lượng câu hỏi
                  </span>
                  <span className="font-semibold text-azota-text">{exam.total_questions}</span>
                </div>

                <div className="flex items-center justify-between gap-4">
                  <span className="inline-flex items-center gap-2.5 text-azota-muted">
                    <FileText className="w-4 h-4 text-azota-muted" />
                    Loại đề
                  </span>
                  <span className="font-semibold text-azota-text">{getExamTypeLabel(exam)}</span>
                </div>

                {!exam.config.hide_attempt_count && exam.attempt_count !== undefined && (
                  <div className="flex items-center justify-between gap-4">
                    <span className="inline-flex items-center gap-2.5 text-azota-muted">
                      <Users className="w-4 h-4 text-azota-muted" />
                      Tổng lượt đã làm của đề
                    </span>
                    <span className="font-semibold text-azota-text">{exam.attempt_count} lượt</span>
                  </div>
                )}
              </div>

              {exam.config.pre_exam_notice && (
                <div className="rounded-lg bg-azota-canvas border border-azota-borderSubtle p-3 text-xs text-azota-text whitespace-pre-wrap">
                  {exam.config.pre_exam_notice}
                </div>
              )}

              <Link
                href={`/exam/${exam.code}/take`}
                className="w-full h-11 rounded-lg bg-azota-orange hover:bg-azota-orangeHover font-semibold text-sm flex items-center justify-center gap-1.5 transition shadow-sm"
                style={{ color: "#ffffff" }}
              >
                <span style={{ color: "#ffffff" }}>Bắt đầu thi</span>
                <ChevronRight className="w-4 h-4" style={{ color: "#ffffff" }} />
              </Link>
            </div>

            <Link
              href={`/history?exam=${exam.code}`}
              className="h-10 px-5 rounded-lg bg-azota-card hover:bg-azota-cardHover border border-azota-border text-sm font-medium text-azota-text inline-flex items-center justify-center transition shadow-sm"
            >
              Xem lịch sử làm bài
            </Link>
          </div>
        )}
      </div>

      {showQr && exam && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
          onClick={() => setShowQr(false)}
        >
          <div
            className="bg-azota-card border border-azota-border rounded-2xl p-6 max-w-xs w-full text-center space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="font-semibold text-azota-text text-sm">{exam.title}</h3>
            <div className="bg-white rounded-xl p-3 inline-block">
              <img src={`/api/exams/${exam.code}/qr`} alt="QR" className="w-44 h-44" />
            </div>
            <div className="text-xs text-azota-muted font-mono">
              Mã đề: <span className="text-azota-text font-bold">{exam.code}</span>
            </div>
            <button
              type="button"
              onClick={() => setShowQr(false)}
              className="w-full h-9 rounded-lg bg-azota-pill hover:bg-azota-cardHover border border-azota-border text-xs font-medium text-azota-text"
            >
              Đóng
            </button>
          </div>
        </div>
      )}
    </AppShell>
  );
}
