"use client";

import {
  BarChart3,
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
import React, { useEffect, useMemo, useState } from "react";
import { AppShell } from "@/components/layout/AppShell";
import type { ExamDTO } from "@/lib/types";

export default function ExamActionsHubPage() {
  const params = useParams<{ id: string }>();
  const [exam, setExam] = useState<ExamDTO | null>(null);
  const [bannerOpen, setBannerOpen] = useState(true);
  const [showAnalyze, setShowAnalyze] = useState(false);

  useEffect(() => {
    fetch(`/api/exams/${params.id}?edit=1`)
      .then((r) => r.json())
      .then((d) => setExam(d.exam || null))
      .catch(() => {});
  }, [params.id]);

  const stats = useMemo(() => {
    const qs = exam ? exam.groups.flatMap((g) => g.questions || []) : [];
    const byType = { mcq: 0, true_false: 0, short_answer: 0, essay: 0 };
    const byLevel: Record<string, number> = { NB: 0, TH: 0, VD: 0, VDC: 0, OTHER: 0 };
    let answered = 0;
    for (const q of qs) {
      if (q.type in byType) byType[q.type as keyof typeof byType] += 1;
      const lvl = (q.cognitive_level || "").toUpperCase();
      if (lvl in byLevel) byLevel[lvl] += 1;
      else byLevel.OTHER += 1;
      const hasAns =
        q.options.some((o) => o.is_correct) ||
        q.sub_items.some((s) => s.answer !== null && s.answer !== undefined) ||
        q.accepted_answers.length > 0 ||
        q.type === "essay";
      if (hasAns) answered += 1;
    }
    return { total: qs.length, answered, byType, byLevel };
  }, [exam]);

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
                <div className="font-semibold text-azota-text text-sm">Đã tạo đề</div>
                <div className="text-xs text-azota-muted">
                  {exam ? `${exam.title} · Mã đề ${exam.code} · ${exam.total_questions} câu` : "Chọn cách giao đề ở bên dưới."}
                </div>
              </div>
            </div>
            <button onClick={() => setBannerOpen(false)} className="text-azota-muted hover:text-azota-text">
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* ONLINE */}
        <section className="space-y-3">
          <h2 className="text-xs font-bold  text-azota-muted">Online</h2>
          <p className="text-xs text-azota-muted">
            Copy link gửi cho bạn bè hoặc học sinh truy cập làm bài và nộp bài online. Hỗ trợ trắc nghiệm, Đúng/Sai, trả lời ngắn và tự luận.
          </p>
          <div className="rounded-2xl bg-azota-card border border-azota-border p-5 space-y-4">
            <div className="flex flex-wrap gap-3">
              <Link
                href={`/exams/${params.id}/settings`}
                className="inline-flex items-center gap-2 h-11 px-5 rounded-xl bg-azota-canvas hover:bg-azota-pill border border-blue-500/50 text-sm font-semibold text-blue-700 dark:text-blue-300 transition"
              >
                <Settings2 className="w-4 h-4" />
                <span>Cài đặt làm bài online</span>
              </Link>
              <button
                type="button"
                onClick={() => setShowAnalyze(true)}
                className="inline-flex items-center gap-2 h-11 px-5 rounded-xl bg-azota-canvas hover:bg-azota-pill border border-purple-500/40 text-sm font-medium text-purple-700 dark:text-purple-200 transition"
              >
                <BarChart3 className="w-4 h-4 text-purple-700 dark:text-purple-300" />
                <span>Phân tích cấu trúc đề thi</span>
              </button>
              <Link
                href={`/exams/${params.id}/edit`}
                className="inline-flex items-center gap-2 h-11 px-5 rounded-xl bg-azota-canvas hover:bg-azota-pill border border-azota-border text-sm font-medium text-azota-text transition"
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

        {/* OFFLINE */}
        <section className="space-y-3">
          <h2 className="text-xs font-bold  text-azota-muted">Offline</h2>
          <p className="text-xs text-azota-muted">
            In đề cho học sinh làm trên giấy kèm phiếu tô OMR tùy chỉnh, hoặc trộn nhiều mã đề và tải về bảng đáp án CSV.
          </p>
          <div className="rounded-2xl bg-azota-card border border-azota-border p-5 flex flex-wrap gap-3">
            <Link
              href={`/exams/${params.id}/print`}
              className="inline-flex items-center gap-2 h-11 px-5 rounded-xl bg-azota-canvas hover:bg-azota-pill border border-purple-500/40 text-sm font-semibold text-purple-700 dark:text-purple-200 transition"
            >
              <Printer className="w-4 h-4" /> In đề - Có phiếu trả lời riêng
            </Link>
            <Link
              href={`/exams/${params.id}/shuffle`}
              className="inline-flex items-center gap-2 h-11 px-5 rounded-xl bg-azota-canvas hover:bg-azota-pill border border-azota-border text-sm font-medium text-azota-text transition"
            >
              <Shuffle className="w-4 h-4 text-emerald-700 dark:text-emerald-300" /> Trộn đề và tải xuống
            </Link>
          </div>
        </section>

        {/* POWERPOINT (Planned) */}
        <section className="space-y-3 opacity-70">
          <h2 className="text-xs font-bold  text-azota-muted">Chèn vào PowerPoint (Sắp ra mắt)</h2>
          <div className="rounded-2xl bg-azota-card border border-azota-borderSubtle p-5 text-xs text-azota-muted flex items-center gap-3">
            <Presentation className="w-5 h-5 shrink-0" />
            <span>Tính năng trình chiếu tương tác từng câu trên slide sẽ được phát triển ở giai đoạn tiếp theo.</span>
          </div>
        </section>

        {/* Footer links matching Azota actions hub */}
        <div className="pt-2 flex flex-wrap items-center justify-center gap-6 text-xs text-azota-muted">
          <Link href={`/exams/${params.id}/attempts`} className="hover:text-azota-text transition">
            Quản lý danh sách đã thi
          </Link>
          <Link href="/exams" className="hover:text-azota-text transition">
            Về trang quản lý file
          </Link>
        </div>
      </div>

      {showAnalyze && (
        <div role="presentation"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4"
          onClick={() => setShowAnalyze(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg rounded-3xl bg-azota-card border border-azota-border p-6 space-y-5 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-azota-text">Phân tích cấu trúc đề thi</h3>
                <p className="text-xs text-azota-muted mt-0.5">{exam?.title}</p>
              </div>
              <button
                type="button"
                onClick={() => setShowAnalyze(false)}
                className="p-1.5 rounded-xl text-azota-muted hover:text-azota-text"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3 text-center">
              <div className="rounded-2xl bg-azota-canvas border border-azota-border p-3.5">
                <div className="text-2xl font-bold text-azota-text">{stats.total}</div>
                <div className="text-[11px] text-azota-muted">Tổng số câu</div>
              </div>
              <div className="rounded-2xl bg-azota-canvas border border-emerald-500/30 p-3.5">
                <div className="text-2xl font-bold text-emerald-700 dark:text-emerald-300">
                  {stats.answered}/{stats.total}
                </div>
                <div className="text-[11px] text-azota-muted">Đã có đáp án</div>
              </div>
            </div>

            <div className="space-y-2 text-xs">
              <div className="font-semibold text-azota-text">Phân loại câu hỏi</div>
              <div className="grid grid-cols-2 gap-2">
                <div className="rounded-xl bg-azota-canvas border border-azota-borderSubtle px-3 py-2 flex justify-between">
                  <span className="text-azota-muted">Trắc nghiệm 1 ĐA</span>
                  <strong className="text-blue-700 dark:text-blue-300">{stats.byType.mcq}</strong>
                </div>
                <div className="rounded-xl bg-azota-canvas border border-azota-borderSubtle px-3 py-2 flex justify-between">
                  <span className="text-azota-muted">Đúng / Sai</span>
                  <strong className="text-purple-700 dark:text-purple-300">{stats.byType.true_false}</strong>
                </div>
                <div className="rounded-xl bg-azota-canvas border border-azota-borderSubtle px-3 py-2 flex justify-between">
                  <span className="text-azota-muted">Trả lời ngắn</span>
                  <strong className="text-emerald-700 dark:text-emerald-300">{stats.byType.short_answer}</strong>
                </div>
                <div className="rounded-xl bg-azota-canvas border border-azota-borderSubtle px-3 py-2 flex justify-between">
                  <span className="text-azota-muted">Tự luận</span>
                  <strong className="text-amber-700 dark:text-amber-300">{stats.byType.essay}</strong>
                </div>
              </div>
            </div>

            <div className="space-y-2 text-xs">
              <div className="font-semibold text-azota-text">Mức độ nhận thức</div>
              <div className="grid grid-cols-5 gap-1.5 text-center">
                {[
                  { k: "NB", l: "NB" },
                  { k: "TH", l: "TH" },
                  { k: "VD", l: "VD" },
                  { k: "VDC", l: "VDC" },
                  { k: "OTHER", l: "Khác" },
                ].map((it) => (
                  <div
                    key={it.k}
                    className="rounded-xl bg-azota-canvas border border-azota-borderSubtle py-2"
                  >
                    <div className="text-sm font-bold text-azota-text">{stats.byLevel[it.k]}</div>
                    <div className="text-[10px] text-azota-muted">{it.l}</div>
                  </div>
                ))}
              </div>
            </div>

            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setShowAnalyze(false)}
                className="h-9 px-5 rounded-xl bg-azota-purple hover:bg-azota-purpleHover text-xs font-semibold text-white"
              >
                Đóng
              </button>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}
