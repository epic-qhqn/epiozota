"use client";

import {
  CalendarClock,
  ChevronRight,
  Clock,
  FileText,
  HelpCircle,
  Lock,
  Monitor,
  QrCode,
  Trophy,
  Users,
} from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import React, { useEffect, useState } from "react";
import { AppShell } from "@/components/layout/AppShell";
import type { ExamDTO } from "@/lib/types";

interface LeaderboardEntry {
  rank: number;
  attempt_id: string;
  participant_name: string;
  score: number;
  max_score: number;
  duration_seconds: number | null;
}

function formatDurationShort(sec: number | null): string {
  if (sec === null || !Number.isFinite(sec) || sec < 0) return "-";
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return m > 0 ? `${m}p ${s}s` : `${s}s`;
}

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
  const [isOwner, setIsOwner] = useState(false);
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [error, setError] = useState("");
  const [showQr, setShowQr] = useState(false);

  useEffect(() => {
    fetch(`/api/exams/${params.code}`)
      .then(async (r) => {
        const d = await r.json();
        if (!r.ok) throw new Error(d.error || "Không tìm thấy đề thi.");
        setExam(d.exam);
        setIsOwner(Boolean(d.is_owner));
        if (d.exam && (!d.exam.config.hide_leaderboard || d.is_owner)) {
          fetch(`/api/exams/${d.exam.code}/leaderboard`)
            .then(async (lr) => {
              if (!lr.ok) return;
              const ld = await lr.json();
              setLeaderboard(Array.isArray(ld.leaderboard) ? ld.leaderboard.slice(0, 10) : []);
            })
            .catch(() => {});
        }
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

  const nowMs = Date.now();
  const isNotOpenYet = Boolean(
    exam && !isOwner && exam.config.open_at && new Date(exam.config.open_at).getTime() > nowMs
  );
  const isClosed = Boolean(
    exam && !isOwner && exam.config.close_at && new Date(exam.config.close_at).getTime() < nowMs
  );
  const usedAttempts = exam?.my_attempt_count ?? 0;
  const maxAttempts = exam?.config.max_attempts ?? 0;
  const isExhausted = Boolean(exam && !isOwner && maxAttempts > 0 && usedAttempts >= maxAttempts);
  const lockedReason = isNotOpenYet
    ? "Chưa đến giờ mở đề"
    : isClosed
    ? "Đề thi đã đóng"
    : isExhausted
    ? `Bạn đã hết ${maxAttempts} lượt làm bài`
    : null;

  return (
    <AppShell backHref="/" backLabel="Quay lại">
      <div className="min-h-[calc(100vh-60px)] flex flex-col items-center justify-center px-4 py-12 gap-5">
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
                <div className="flex flex-wrap items-center justify-center gap-1.5">
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
                      exam.config.mode === "practice"
                        ? "bg-emerald-500/15 text-emerald-500"
                        : "bg-blue-500/15 text-blue-500"
                    }`}
                  >
                    {exam.config.mode === "practice" ? "Luyện tập" : "Thi thật"}
                  </span>
                  {exam.config.lab_mode && (
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-500/15 text-amber-500 text-[11px] font-semibold">
                      <Monitor className="w-3 h-3" /> Phòng máy
                    </span>
                  )}
                </div>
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

                {maxAttempts > 0 && (
                  <div className="flex items-center justify-between gap-4">
                    <span className="inline-flex items-center gap-2.5 text-azota-muted">
                      <Lock className="w-4 h-4 text-azota-muted" />
                      Lượt làm bài của bạn
                    </span>
                    <span
                      className={`font-semibold ${
                        isExhausted ? "text-rose-500" : "text-azota-text"
                      }`}
                    >
                      {usedAttempts}/{maxAttempts} lượt
                    </span>
                  </div>
                )}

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

              {exam.config.lab_mode && (
                <div className="rounded-lg bg-amber-500/10 border border-amber-500/25 p-3 text-xs text-amber-600 dark:text-amber-300">
                  Chế độ phòng máy: hệ thống sẽ tự động đăng xuất tài khoản ngay sau khi bạn nộp bài.
                </div>
              )}

              {exam.config.pre_exam_notice && (
                <div className="rounded-lg bg-azota-canvas border border-azota-borderSubtle p-3 text-xs text-azota-text whitespace-pre-wrap">
                  {exam.config.pre_exam_notice}
                </div>
              )}

              {lockedReason ? (
                <button
                  type="button"
                  disabled
                  className="w-full h-11 rounded-lg bg-azota-pill border border-azota-border text-azota-muted font-semibold text-sm flex items-center justify-center gap-1.5 cursor-not-allowed"
                >
                  <Lock className="w-4 h-4" />
                  <span>{lockedReason}</span>
                </button>
              ) : (
                <Link
                  href={`/exam/${exam.code}/take`}
                  className="w-full h-11 rounded-lg bg-azota-orange hover:bg-azota-orangeHover font-semibold text-sm flex items-center justify-center gap-1.5 transition shadow-sm"
                  style={{ color: "#ffffff" }}
                >
                  <span style={{ color: "#ffffff" }}>Bắt đầu thi</span>
                  <ChevronRight className="w-4 h-4" style={{ color: "#ffffff" }} />
                </Link>
              )}
            </div>

            {leaderboard.length > 0 && (
              <div className="w-full rounded-2xl bg-azota-card border border-azota-borderSubtle p-5 shadow-sm space-y-3">
                <div className="flex items-center gap-2 text-sm font-bold text-azota-text">
                  <Trophy className="w-4 h-4 text-amber-500" />
                  <span>Bảng xếp hạng (Top 10)</span>
                </div>
                <div className="divide-y divide-azota-borderSubtle text-xs">
                  {leaderboard.map((item) => (
                    <div
                      key={item.attempt_id}
                      className="py-2 flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          className={`w-6 h-6 rounded-full flex items-center justify-center font-bold shrink-0 ${
                            item.rank === 1
                              ? "bg-amber-400/25 text-amber-500"
                              : item.rank === 2
                              ? "bg-slate-400/25 text-azota-muted"
                              : item.rank === 3
                              ? "bg-orange-400/25 text-orange-400"
                              : "bg-azota-canvas text-azota-muted"
                          }`}
                        >
                          {item.rank}
                        </span>
                        <span className="font-medium text-azota-text truncate">
                          {item.participant_name}
                        </span>
                      </div>
                      <div className="flex items-center gap-3 shrink-0">
                        <span className="text-azota-muted">
                          {formatDurationShort(item.duration_seconds)}
                        </span>
                        <span className="font-bold text-azota-text">
                          {item.score}/{item.max_score}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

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
        <div role="presentation"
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
