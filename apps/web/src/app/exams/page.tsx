"use client";

import {
  Check,
  Copy,
  Edit3,
  ExternalLink,
  FilePlus2,
  QrCode,
  Trash2,
} from "lucide-react";
import Link from "next/link";
import React, { useEffect, useState } from "react";
import { AppShell } from "@/components/AppShell";

interface MyExam {
  id: string;
  code: string;
  title: string;
  subject: string;
  duration_min: number;
  status: "draft" | "published";
  access_mode: string;
  total_questions: number;
  attempt_count: number;
  updated_at: string;
}

export default function MyExamsPage() {
  const [exams, setExams] = useState<MyExam[]>([]);
  const [loading, setLoading] = useState(true);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [qrExam, setQrExam] = useState<MyExam | null>(null);

  const load = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/exams?scope=mine");
      const data = await res.json();
      setExams(data.exams || []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const copyShare = (ex: MyExam) => {
    const url = `${window.location.origin}/exam/${ex.code}`;
    navigator.clipboard.writeText(url);
    setCopiedId(ex.id);
    setTimeout(() => setCopiedId(null), 1800);
  };

  const handleDelete = async (ex: MyExam) => {
    if (!confirm(`Xóa đề "${ex.title}"?`)) return;
    const res = await fetch(`/api/exams/${ex.id}`, { method: "DELETE" });
    if (res.ok) {
      setExams((prev) => prev.filter((item) => item.id !== ex.id));
    }
  };

  return (
    <AppShell backHref="/" backLabel="Trang chủ">
      <div className="max-w-5xl mx-auto px-6 py-8 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-xl font-bold text-azota-strong">Đề thi của tôi</h1>
            <p className="text-sm text-azota-muted">
              Quản lý bản nháp, chỉnh sửa đáp án và chia sẻ link/QR cho bạn bè.
            </p>
          </div>
          <Link
            href="/exams/new"
            className="inline-flex items-center gap-2 h-10 px-4 rounded-lg bg-azota-orange hover:bg-azota-orangeHover text-sm font-semibold text-white transition"
          >
            <FilePlus2 className="w-4 h-4" />
            <span>Tạo đề mới</span>
          </Link>
        </div>

        {loading ? (
          <div className="text-sm text-azota-muted py-12 text-center">Đang tải danh sách...</div>
        ) : exams.length === 0 ? (
          <div className="rounded-xl bg-azota-card border border-azota-border p-10 text-center space-y-3">
            <p className="text-sm text-azota-muted">
              Bạn chưa có đề thi nào (hoặc chưa đăng nhập).
            </p>
            <Link
              href="/exams/new"
              className="inline-flex items-center gap-2 h-9 px-4 rounded-lg bg-azota-blue hover:bg-azota-blueHover text-sm font-medium text-white"
            >
              <FilePlus2 className="w-4 h-4" /> Tải file đề lên ngay
            </Link>
          </div>
        ) : (
          <div className="space-y-3">
            {exams.map((ex) => (
              <div
                key={ex.id}
                className="rounded-xl bg-azota-card border border-azota-border p-5 flex flex-col md:flex-row md:items-center justify-between gap-4"
              >
                <div className="min-w-0 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-azota-strong truncate max-w-lg">{ex.title}</span>
                    <span
                      className={`px-2 py-0.5 rounded text-[0.6875rem] font-medium ${
                        ex.status === "published"
                          ? "bg-emerald-500/20 text-emerald-300"
                          : "bg-amber-500/20 text-amber-300"
                      }`}
                    >
                      {ex.status === "published" ? "Đã xuất bản" : "Nháp"}
                    </span>
                    <span className="px-2 py-0.5 rounded bg-azota-pill text-blue-300 text-xs font-mono">
                      {ex.code}
                    </span>
                  </div>
                  <div className="text-xs text-azota-muted flex flex-wrap gap-x-4 gap-y-1">
                    <span>{ex.total_questions} câu</span>
                    <span>{ex.duration_min} phút</span>
                    <span>{ex.subject}</span>
                    <span>{ex.attempt_count} lượt làm</span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <Link
                    href={`/exams/${ex.id}/edit`}
                    className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg bg-azota-pill hover:bg-azota-cardHover border border-azota-border text-xs font-medium text-azota-strong"
                  >
                    <Edit3 className="w-3.5 h-3.5" /> Sửa đề
                  </Link>
                  <Link
                    href={`/exams/${ex.id}/settings`}
                    className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg bg-azota-pill hover:bg-azota-cardHover border border-azota-border text-xs font-medium text-slate-200"
                  >
                    Cấu hình
                  </Link>
                  <Link
                    href={`/exams/${ex.id}/attempts`}
                    className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg bg-azota-pill hover:bg-azota-cardHover border border-azota-border text-xs font-medium text-slate-200"
                  >
                    Đã thi ({ex.attempt_count})
                  </Link>
                  <button
                    onClick={() => copyShare(ex)}
                    className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg bg-azota-pill hover:bg-azota-cardHover border border-azota-border text-xs font-medium text-azota-strong"
                  >
                    {copiedId === ex.id ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-400" /> Đã copy
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" /> Link
                      </>
                    )}
                  </button>
                  <button
                    onClick={() => setQrExam(ex)}
                    className="inline-flex items-center justify-center w-9 h-9 rounded-lg bg-azota-pill hover:bg-azota-cardHover border border-azota-border text-blue-300"
                    title="Hiện mã QR"
                  >
                    <QrCode className="w-4 h-4" />
                  </button>
                  <Link
                    href={`/exam/${ex.code}`}
                    className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg bg-azota-blue hover:bg-azota-blueHover text-xs font-medium text-white"
                  >
                    <ExternalLink className="w-3.5 h-3.5" /> Mở
                  </Link>
                  <button
                    onClick={() => handleDelete(ex)}
                    className="inline-flex items-center justify-center w-9 h-9 rounded-lg hover:bg-rose-500/20 text-azota-muted hover:text-rose-300"
                    title="Xóa đề"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {qrExam && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
          onClick={() => setQrExam(null)}
        >
          <div
            className="bg-azota-card border border-azota-border rounded-2xl p-6 max-w-xs w-full text-center space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="font-semibold text-azota-strong text-sm line-clamp-2">{qrExam.title}</h3>
            <div className="bg-white rounded-xl p-3 inline-block">
              <img src={`/api/exams/${qrExam.code}/qr`} alt="QR" className="w-44 h-44" />
            </div>
            <div className="text-xs text-azota-muted font-mono">
              Mã đề: <span className="text-azota-strong">{qrExam.code}</span>
            </div>
            <button
              onClick={() => setQrExam(null)}
              className="w-full h-9 rounded-lg bg-azota-pill hover:bg-azota-cardHover text-xs font-medium text-azota-strong"
            >
              Đóng
            </button>
          </div>
        </div>
      )}
    </AppShell>
  );
}
