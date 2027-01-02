"use client";

import { ArrowRight, ClipboardList, FilePlus2, History, QrCode, Users } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import React, { useEffect, useState } from "react";
import { AppShell } from "@/components/AppShell";

interface ExamSummary {
  id: string;
  code: string;
  title: string;
  subject: string;
  duration_min: number;
  status: string;
  total_questions: number;
  attempt_count: number;
  owner_name?: string;
}

export default function HomePage() {
  const router = useRouter();
  const [code, setCode] = useState("");
  const [publicExams, setPublicExams] = useState<ExamSummary[]>([]);

  useEffect(() => {
    fetch("/api/exams?scope=public")
      .then((r) => r.json())
      .then((d) => setPublicExams(d.exams || []))
      .catch(() => {});
  }, []);

  const handleJoin = (e: React.FormEvent) => {
    e.preventDefault();
    if (!code.trim()) return;
    router.push(`/exam/${encodeURIComponent(code.trim())}`);
  };

  return (
    <AppShell>
      <div className="max-w-5xl mx-auto px-6 py-10 space-y-8">
        {/* Hero / Quick Actions */}
        <section className="rounded-2xl bg-azota-card border border-azota-border p-7 md:p-9 flex flex-col md:flex-row gap-8 items-start md:items-center justify-between">
          <div className="space-y-3 max-w-xl">
            <h1 className="text-2xl md:text-3xl font-bold text-azota-strong leading-tight">
              Tạo đề thi từ Word / PDF miễn phí cho mọi tài khoản
            </h1>
            <p className="text-sm text-azota-muted leading-relaxed">
              Bóc tách tự động đề trắc nghiệm, Đúng/Sai, trả lời ngắn, bảng biểu, hình vẽ và công thức.
              Kiểm tra kỹ trước khi xuất bản, chia sẻ nhanh qua mã đề &amp; QR.
            </p>
            <div className="flex flex-wrap gap-3 pt-2">
              <Link
                href="/exams/new"
                className="inline-flex items-center gap-2 h-10 px-5 rounded-lg bg-azota-orange hover:bg-azota-orangeHover text-sm font-semibold text-white transition"
              >
                <FilePlus2 className="w-4 h-4" />
                <span>Tạo đề từ file</span>
              </Link>
              <Link
                href="/exams"
                className="inline-flex items-center gap-2 h-10 px-4 rounded-lg bg-azota-pill hover:bg-azota-cardHover border border-azota-border text-sm font-medium text-azota-strong transition"
              >
                <ClipboardList className="w-4 h-4 text-azota-muted" />
                <span>Đề thi của tôi</span>
              </Link>
            </div>
          </div>

          <form
            onSubmit={handleJoin}
            className="w-full md:w-[300px] shrink-0 rounded-xl bg-azota-canvas border border-azota-border p-4 space-y-3"
          >
            <div className="flex items-center gap-2 text-sm font-medium text-azota-strong">
              <QrCode className="w-4 h-4 text-blue-400" />
              <span>Vào thi bằng mã đề</span>
            </div>
            <input
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="VD: 0j8b3o"
              className="w-full h-10 rounded-lg bg-azota-card border border-azota-border px-3 text-sm text-azota-strong placeholder:text-azota-muted focus:outline-none focus:border-azota-blue"
            />
            <button
              type="submit"
              className="w-full h-10 rounded-lg bg-azota-blue hover:bg-azota-blueHover text-sm font-medium text-white inline-flex items-center justify-center gap-1.5 transition"
            >
              <span>Mở đề thi</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>
        </section>

        {/* Published exams */}
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-azota-strong">Đề thi đã xuất bản gần đây</h2>
            <Link
              href="/history"
              className="inline-flex items-center gap-1.5 text-xs text-azota-muted hover:text-azota-strong"
            >
              <History className="w-3.5 h-3.5" />
              Lịch sử làm bài
            </Link>
          </div>

          {publicExams.length === 0 ? (
            <div className="rounded-xl bg-azota-card border border-azota-borderSubtle p-8 text-center text-sm text-azota-muted">
              Chưa có đề thi nào được xuất bản. Hãy{" "}
              <Link href="/exams/new" className="text-azota-orange hover:underline font-medium">
                tải lên file đề đầu tiên
              </Link>{" "}
              để bắt đầu!
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {publicExams.map((ex) => (
                <Link
                  key={ex.id}
                  href={`/exam/${ex.code}`}
                  className="rounded-xl bg-azota-card hover:bg-azota-cardHover border border-azota-border p-5 transition flex flex-col gap-3"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="font-semibold text-azota-strong line-clamp-2">{ex.title}</div>
                    <span className="shrink-0 px-2 py-0.5 rounded bg-azota-blue/20 text-blue-300 text-xs font-mono">
                      {ex.code}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-azota-muted">
                    <span>{ex.total_questions} câu</span>
                    <span>{ex.duration_min} phút</span>
                    <span>{ex.subject}</span>
                    <span className="inline-flex items-center gap-1">
                      <Users className="w-3.5 h-3.5" />
                      {ex.attempt_count} lượt
                    </span>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </section>
      </div>
    </AppShell>
  );
}
