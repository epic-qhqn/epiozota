"use client";

import { Check, ClipboardList, Code2, Copy, FolderOpen, Link2, Sparkles } from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import React, { useEffect, useState } from "react";
import { AppShell } from "@/components/AppShell";
import type { ExamDTO } from "@/lib/types";

export default function ExamPublishedPage() {
  const params = useParams<{ id: string }>();
  const [exam, setExam] = useState<ExamDTO | null>(null);
  const [origin, setOrigin] = useState("http://localhost:3000");
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedEmbed, setCopiedEmbed] = useState(false);

  useEffect(() => {
    setOrigin(window.location.origin);
    fetch(`/api/exams/${params.id}?edit=1`)
      .then((r) => r.json())
      .then((d) => setExam(d.exam || null))
      .catch(() => {});
  }, [params.id]);

  const shareUrl = exam ? `${origin}/exam/${exam.code}` : "";
  const iframeCode = exam
    ? `<iframe width="100%" height="900" src="${shareUrl}" title="${exam.title}" frameborder="0" allowfullscreen></iframe>`
    : "";

  const copyText = (text: string, which: "link" | "embed") => {
    navigator.clipboard.writeText(text);
    if (which === "link") {
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 1800);
    } else {
      setCopiedEmbed(true);
      setTimeout(() => setCopiedEmbed(false), 1800);
    }
  };

  return (
    <AppShell backHref={`/exams/${params.id}/settings`} backLabel="Quay lại">
      <div className="min-h-[calc(100vh-60px)] flex flex-col items-center justify-center px-4 py-12">
        <div className="w-full max-w-xl space-y-5">
          <div className="text-center space-y-2">
            <div className="inline-flex items-center gap-2 text-emerald-400 font-bold text-xl">
              <Sparkles className="w-5 h-5" />
              <span>Xuất bản thành công</span>
            </div>
            <p className="text-xs text-azota-muted">
              Copy link hoặc quét mã QR bên dưới để gửi cho bạn bè làm bài.
            </p>
          </div>

          {exam && (
            <>
              <div className="rounded-2xl bg-azota-card border border-azota-border p-6 space-y-4">
                <div className="font-semibold text-azota-strong text-sm uppercase">{exam.title}</div>
                <div className="flex flex-wrap sm:flex-nowrap items-center gap-2.5">
                  <div className="flex-1 min-w-0 h-11 rounded-xl bg-azota-canvas border border-azota-border px-3 flex items-center gap-2 text-xs text-slate-200">
                    <Link2 className="w-4 h-4 text-azota-muted shrink-0" />
                    <span className="truncate font-mono">{shareUrl}</span>
                  </div>
                  <button
                    onClick={() => copyText(shareUrl, "link")}
                    className="h-11 px-4 rounded-xl bg-azota-pill hover:bg-azota-cardHover border border-azota-border text-xs font-semibold text-azota-strong inline-flex items-center gap-1.5 shrink-0"
                  >
                    {copiedLink ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
                    <span>{copiedLink ? "Đã chép" : "Sao chép"}</span>
                  </button>
                </div>

                <div className="flex items-center gap-4 pt-2 border-t border-azota-borderSubtle">
                  <div className="bg-white rounded-xl p-2 shrink-0">
                    <img src={`/api/exams/${exam.code}/qr`} alt="QR Code" className="w-24 h-24" />
                  </div>
                  <div className="text-xs text-azota-muted space-y-1">
                    <div>
                      Mã đề thi: <strong className="font-mono text-azota-strong text-sm">{exam.code}</strong>
                    </div>
                    <div>Chế độ: {exam.config.mode === "practice" ? "Luyện tập" : "Kiểm tra"}</div>
                    <div>Thời gian: {exam.duration_min === 0 ? "Không giới hạn" : `${exam.duration_min} phút`}</div>
                    <Link
                      href={`/exam/${exam.code}`}
                      className="inline-block text-blue-400 hover:underline pt-1"
                    >
                      Mở trang làm bài →
                    </Link>
                  </div>
                </div>
              </div>

              <div className="rounded-2xl bg-azota-card border border-azota-border p-6 space-y-3">
                <div>
                  <div className="text-sm font-semibold text-azota-strong">Nhúng vào website khác?</div>
                  <div className="text-xs text-azota-muted">
                    Sử dụng mã iframe bên dưới để nhúng đề thi vào trang web của bạn.
                  </div>
                </div>
                <pre className="rounded-xl bg-azota-canvas border border-azota-borderSubtle p-3 text-[0.6875rem] text-slate-300 font-mono whitespace-pre-wrap break-all">
                  {iframeCode}
                </pre>
                <div className="flex justify-end">
                  <button
                    onClick={() => copyText(iframeCode, "embed")}
                    className="h-9 px-3.5 rounded-lg bg-azota-pill hover:bg-azota-cardHover border border-azota-border text-xs font-medium text-azota-strong inline-flex items-center gap-1.5"
                  >
                    {copiedEmbed ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Code2 className="w-3.5 h-3.5" />}
                    <span>{copiedEmbed ? "Đã chép mã" : "Sao chép mã nhúng"}</span>
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap justify-center gap-6 pt-2 text-xs text-slate-300">
                <Link
                  href={`/exams/${exam.id}/attempts`}
                  className="inline-flex items-center gap-1.5 hover:text-azota-strong"
                >
                  <ClipboardList className="w-4 h-4 text-azota-muted" />
                  Quản lý danh sách đã thi
                </Link>
                <Link href="/exams" className="inline-flex items-center gap-1.5 hover:text-azota-strong">
                  <FolderOpen className="w-4 h-4 text-azota-muted" />
                  Về trang quản lý file
                </Link>
              </div>
            </>
          )}
        </div>
      </div>
    </AppShell>
  );
}
