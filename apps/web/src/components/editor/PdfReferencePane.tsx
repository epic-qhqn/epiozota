"use client";

import { ExternalLink, FileText, Loader2, Trash2, UploadCloud } from "lucide-react";
import React, { useRef, useState } from "react";

interface PdfReferencePaneProps {
  pdfUrl: string | null;
  filename?: string | null;
  uploading: boolean;
  onUploadPdf: (file: File) => void;
  onRemovePdf: () => void;
}

export function PdfReferencePane({
  pdfUrl,
  filename,
  uploading,
  onUploadPdf,
  onRemovePdf,
}: PdfReferencePaneProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [pageInput, setPageInput] = useState("1");
  const [activePage, setActivePage] = useState(1);
  const [fitMode, setFitMode] = useState<"FitH" | "Fit">("FitH");

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (f) onUploadPdf(f);
    e.target.value = "";
  };

  const hiddenInput = (
    <input
      ref={inputRef}
      type="file"
      accept=".pdf,application/pdf"
      className="hidden"
      onChange={handleFileChange}
    />
  );

  if (!pdfUrl) {
    return (
      <section className="flex flex-col items-center justify-center p-6 bg-azota-canvas border-b lg:border-b-0 lg:border-r border-azota-borderSubtle min-h-0 overflow-y-auto">
        {hiddenInput}
        <div className="max-w-md w-full rounded-2xl border-2 border-dashed border-azota-border bg-azota-card p-8 text-center space-y-4">
          <div className="mx-auto w-12 h-12 rounded-2xl bg-blue-500/15 border border-blue-500/30 flex items-center justify-center text-blue-700 dark:text-blue-300">
            <FileText className="w-6 h-6" />
          </div>
          <div className="space-y-1">
            <h3 className="text-sm font-semibold text-azota-text">Chưa đính kèm PDF gốc</h3>
            <p className="text-xs text-azota-muted leading-relaxed">
              Tải lên file .pdf (tối đa 25MB) để đối chiếu song song trong lúc soạn thảo DSL hoặc chỉnh thẻ câu hỏi.
            </p>
          </div>
          <button
            type="button"
            disabled={uploading}
            onClick={() => inputRef.current?.click()}
            className="h-9 px-4 rounded-xl bg-azota-blue hover:bg-azota-blueHover text-xs font-semibold text-white inline-flex items-center gap-2 disabled:opacity-60"
          >
            {uploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <UploadCloud className="w-4 h-4" />}
            <span>{uploading ? "Đang tải PDF..." : "Đính kèm file PDF"}</span>
          </button>
        </div>
      </section>
    );
  }

  const iframeSrc = `${pdfUrl}#page=${activePage}&view=${fitMode}`;

  return (
    <section className="flex flex-col min-h-0 bg-azota-canvas border-b lg:border-b-0 lg:border-r border-azota-borderSubtle">
      {hiddenInput}
      <div className="bg-azota-surfaceSubtle border-b border-azota-borderSubtle px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <FileText className="w-4 h-4 text-rose-400 shrink-0" />
          <span
            className="text-azota-text font-medium truncate max-w-[180px]"
            title={filename || "Tài liệu PDF gốc"}
          >
            {filename || "Tài liệu PDF gốc"}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const parsed = parseInt(pageInput, 10);
              if (Number.isFinite(parsed) && parsed >= 1) {
                setActivePage(parsed);
              }
            }}
            className="inline-flex items-center gap-1"
          >
            <span className="text-azota-muted">Trang</span>
            <input
              type="number"
              min={1}
              value={pageInput}
              onChange={(e) => setPageInput(e.target.value)}
              className="w-12 h-7 rounded-lg bg-azota-canvas border border-azota-border px-1.5 text-center text-xs text-azota-text"
            />
            <button
              type="submit"
              className="h-7 px-2 rounded-lg bg-azota-card hover:bg-azota-cardHover border border-azota-border text-azota-text font-medium"
            >
              Đi
            </button>
          </form>

          <button
            type="button"
            onClick={() => setFitMode((m) => (m === "FitH" ? "Fit" : "FitH"))}
            className="h-7 px-2 rounded-lg bg-azota-card hover:bg-azota-cardHover border border-azota-border text-azota-text"
          >
            {fitMode === "FitH" ? "Vừa chiều ngang" : "Vừa trang"}
          </button>

          <a
            href={pdfUrl}
            target="_blank"
            rel="noreferrer"
            className="h-7 px-2 rounded-lg bg-azota-card hover:bg-azota-cardHover border border-azota-border text-azota-text inline-flex items-center gap-1"
            title="Mở PDF ở tab mới"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Mở tab mới</span>
          </a>

          <button
            type="button"
            disabled={uploading}
            onClick={() => inputRef.current?.click()}
            className="h-7 px-2 rounded-lg bg-azota-card hover:bg-azota-cardHover border border-azota-border text-azota-text inline-flex items-center gap-1 disabled:opacity-60"
          >
            {uploading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <UploadCloud className="w-3.5 h-3.5" />}
            <span>Thay PDF</span>
          </button>

          <button
            type="button"
            onClick={onRemovePdf}
            className="h-7 px-2 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/30 text-rose-700 dark:text-rose-300 inline-flex items-center gap-1"
            title="Gỡ liên kết PDF gốc"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Gỡ</span>
          </button>
        </div>
      </div>

      <iframe
        key={`${pdfUrl}-${activePage}-${fitMode}`}
        src={iframeSrc}
        title="PDF gốc"
        className="w-full flex-1 bg-white border-0"
      />
    </section>
  );
}
