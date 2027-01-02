"use client";

import {
  CheckCircle2,
  Clock,
  Presentation,
  Printer,
  Settings2,
  Shuffle,
  X,
} from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import React, { useEffect, useState } from "react";
import { AppShell } from "@/components/AppShell";
import type { ExamDTO } from "@/lib/types";

export default function ExamActionsHubPage() {
  const params = useParams<{ id: string }>();
  const [exam, setExam] = useState<ExamDTO | null>(null);
  const [bannerOpen, setBannerOpen] = useState(true);

  useEffect(() => {
    fetch(`/api/exams/${params.id}?edit=1`)
      .then((r) => r.json())
      .then((d) => setExam(d.exam || null))
      .catch(() => {});
  }, [params.id]);

  return (
    <AppShell backHref={`/exams/${params.id}/edit`} backLabel="Quay lại Editor">
      <div className="max-w-4xl mx-auto px-6 py-8 space-y-8">
        {bannerOpen && (
          <div className="rounded-xl bg-azota-card border border-emerald-500/30 p-4 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-emerald-500/15 text-emerald-400 flex items-center justify-center shrink-0">
                <CheckCircle2 className="w-5 h-5" />
              </div>
              <div>
                <div className="font-semibold text-azota-strong text-sm">Đã tạo đề</div>
                <div className="text-xs text-azota-muted">
                  {exam ? `${exam.title} · Mã đề ${exam.code} · ${exam.total_questions} câu` : "Chọn cách giao đề ở bên dưới."}
                </div>
              </div>
            </div>
            <button onClick={() => setBannerOpen(false)} className="text-azota-muted hover:text-azota-strong">
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* ONLINE */}
        <section className="space-y-3">
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-300">Online</h2>
          <p className="text-xs text-azota-muted">
            Copy link gửi cho bạn bè hoặc học sinh truy cập làm bài và nộp bài online. Hỗ trợ trắc nghiệm, Đúng/Sai, trả lời ngắn và tự luận.
          </p>
          <div className="rounded-2xl bg-azota-card border border-azota-border p-5 space-y-4">
            <div className="flex flex-wrap gap-3">
              <Link
                href={`/exams/${params.id}/settings`}
                className="inline-flex items-center gap-2 h-11 px-5 rounded-xl bg-azota-canvas hover:bg-azota-pill border border-blue-500/50 text-sm font-semibold text-blue-300 transition"
              >
                <Settings2 className="w-4 h-4" />
                <span>Cài đặt làm bài online</span>
              </Link>
              <Link
                href={`/exams/${params.id}/edit`}
                className="inline-flex items-center gap-2 h-11 px-5 rounded-xl bg-azota-canvas hover:bg-azota-pill border border-azota-border text-sm font-medium text-slate-200 transition"
              >
                <Clock className="w-4 h-4 text-azota-muted" />
                <span>Chỉnh sửa nội dung DSL</span>
              </Link>
            </div>
            <p className="text-xs text-azota-muted">
              Thiết lập thời gian làm bài, mật khẩu, giám sát thoát màn hình, đảo câu hỏi/đáp án, thang điểm Đúng/Sai %, chế độ Kiểm tra / Luyện tập và xuất bản link/QR.
            </p>
          </div>
        </section>

        {/* OFFLINE (Planned) */}
        <section className="space-y-3 opacity-75">
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-300">Offline (Sắp ra mắt)</h2>
          <div className="rounded-2xl bg-azota-card border border-azota-borderSubtle p-5 flex flex-wrap gap-3">
            <span className="inline-flex items-center gap-2 h-10 px-4 rounded-xl bg-azota-canvas border border-azota-borderSubtle text-sm text-azota-muted">
              <Printer className="w-4 h-4" /> In đề - Phiếu trả lời riêng
            </span>
            <span className="inline-flex items-center gap-2 h-10 px-4 rounded-xl bg-azota-canvas border border-azota-borderSubtle text-sm text-azota-muted">
              <Shuffle className="w-4 h-4" /> Trộn đề và tải xuống DOCX
            </span>
          </div>
        </section>

        {/* POWERPOINT (Planned) */}
        <section className="space-y-3 opacity-70">
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-300">Chèn vào PowerPoint (Sắp ra mắt)</h2>
          <div className="rounded-2xl bg-azota-card border border-azota-borderSubtle p-5 text-xs text-azota-muted flex items-center gap-3">
            <Presentation className="w-5 h-5 shrink-0" />
            <span>Tính năng trình chiếu tương tác từng câu trên slide sẽ được phát triển ở giai đoạn tiếp theo.</span>
          </div>
        </section>
      </div>
    </AppShell>
  );
}
