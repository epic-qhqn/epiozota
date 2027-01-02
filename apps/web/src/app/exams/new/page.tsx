"use client";

import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  FileSpreadsheet,
  FileText,
  Info,
  Loader2,
  PenTool,
  ScanText,
  Bot,
  Table2,
  UploadCloud,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import React, { useEffect, useState } from "react";
import { AppShell } from "@/components/layout/AppShell";
import { DSL_TEMPLATES } from "@/lib/exam/dsl";
import type { GroupDTO, MediaAsset, PrecheckIssue, RichTable } from "@/lib/types";

interface ParsedExamSection {
  id: string;
  title: string;
  exam_code: string | null;
  groups: GroupDTO[];
  question_count: number;
  answered_count: number;
  dsl_text?: string;
  tables_manifest?: Record<string, RichTable>;
}

interface ParseResult {
  filename: string;
  file_hash: string;
  file_type: "docx" | "pdf" | "xlsx";
  detected_answer_mode: string;
  has_het_marker: boolean;
  has_answer_section: boolean;
  skipped_preamble_blocks: number;
  total_tables: number;
  table_stats: Record<string, number>;
  media: MediaAsset[];
  ole_summary: Record<string, number>;
  exams: ParsedExamSection[];
  precheck_issues: PrecheckIssue[];
  guidance: string[];
  total_questions: number;
  total_answered: number;
  overall_confidence: number;
}

export default function NewExamPage() {
  const router = useRouter();
  const [dragging, setDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<ParseResult | null>(null);
  const [uploadToken, setUploadToken] = useState<string>("");
  const [sourceFileUrl, setSourceFileUrl] = useState<string | null>(null);
  const [selectedIdx, setSelectedIdx] = useState<number>(0);
  const [saving, setSaving] = useState(false);
  const [aiStatus, setAiStatus] = useState<{ configured: boolean; text_model: string | null } | null>(null);
  const [showSamples, setShowSamples] = useState(false);

  useEffect(() => {
    fetch("/api/ai/status", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) =>
        setAiStatus({
          configured: Boolean(d.configured && d.is_valid),
          text_model: d.text_model || null,
        })
      )
      .catch(() => {});
  }, []);

  const buildMediaManifest = (media: MediaAsset[], token: string) => {
    const map: Record<string, string> = {};
    for (const m of media || []) {
      if (token && m.filename) {
        map[m.image_id] = `/api/media/${token}/${m.filename}`;
      }
    }
    return map;
  };

  const handleFile = async (file: File) => {
    setError("");
    setResult(null);
    setSourceFileUrl(null);
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch("/api/exams/parse", { method: "POST", body: fd });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Không thể đọc file.");
        return;
      }
      setUploadToken(data.upload_token || "");
      setSourceFileUrl(data.source_file_url || null);
      setResult(data.result);
      setSelectedIdx(0);
    } catch {
      setError("Lỗi kết nối khi gửi file.");
    } finally {
      setUploading(false);
    }
  };

  const handleImport = async (picked: ParsedExamSection) => {
    if (!result) return;
    setSaving(true);
    setError("");
    try {
      const mediaManifest = buildMediaManifest(result.media, uploadToken);
      const res = await fetch("/api/exams", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: picked.exam_code ? `${picked.title} (Mã đề ${picked.exam_code})` : picked.title,
          subject: "Tổng hợp",
          duration_min: 50,
          status: "draft",
          access_mode: "link",
          source_filename: result.filename,
          source_file_url: sourceFileUrl,
          dsl_text: picked.dsl_text || "",
          media_manifest: mediaManifest,
          tables_manifest: picked.tables_manifest || {},
          precheck: {
            detected_answer_mode: result.detected_answer_mode,
            has_het_marker: result.has_het_marker,
            has_answer_section: result.has_answer_section,
            skipped_preamble_blocks: result.skipped_preamble_blocks,
            table_stats: result.table_stats,
            ole_summary: result.ole_summary,
            issues: result.precheck_issues,
            guidance: result.guidance,
            media: result.media,
            overall_confidence: result.overall_confidence,
          },
          groups: picked.groups,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Không thể lưu đề.");
        return;
      }
      router.push(`/exams/${data.id}/edit`);
    } catch {
      setError("Lỗi khi lưu đề thi.");
    } finally {
      setSaving(false);
    }
  };

  const handleImportAll = async () => {
    if (!result) return;
    setSaving(true);
    setError("");
    try {
      const mediaManifest = buildMediaManifest(result.media, uploadToken);
      for (const picked of result.exams) {
        await fetch("/api/exams", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title: picked.exam_code ? `${picked.title} (Mã đề ${picked.exam_code})` : picked.title,
            subject: "Tổng hợp",
            duration_min: 50,
            status: "draft",
            access_mode: "link",
            source_filename: result.filename,
            source_file_url: sourceFileUrl,
            dsl_text: picked.dsl_text || "",
            media_manifest: mediaManifest,
            tables_manifest: picked.tables_manifest || {},
            precheck: {
              detected_answer_mode: result.detected_answer_mode,
              issues: result.precheck_issues,
              table_stats: result.table_stats,
              overall_confidence: result.overall_confidence,
            },
            groups: picked.groups,
          }),
        });
      }
      router.push("/exams");
    } finally {
      setSaving(false);
    }
  };

  const handleCreateVisual = async (sampleDsl?: string, label?: string) => {
    setSaving(true);
    setError("");
    try {
      const res = await fetch("/api/exams", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: label ? `Đề mẫu: ${label}` : "Đề thi mới",
          subject: "Tổng hợp",
          duration_min: 50,
          status: "draft",
          dsl_text: sampleDsl || DSL_TEMPLATES[5].content,
          groups: [],
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Vui lòng đăng nhập để tạo đề.");
        return;
      }
      router.push(`/exams/${data.id}/edit`);
    } finally {
      setSaving(false);
    }
  };

  const downloadSampleTxt = (tpl: (typeof DSL_TEMPLATES)[number]) => {
    const blob = new Blob([tpl.content], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `epiozota-${tpl.id}.txt`;
    a.click();
    URL.revokeObjectURL(url);
    setShowSamples(false);
  };

  return (
    <AppShell backHref="/exams" backLabel="Quay lại">
      <div className="max-w-6xl mx-auto px-3.5 sm:px-6 py-5 sm:py-7 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-xl font-bold text-azota-text">Tạo đề mới</h1>
          <Link
            href="/account?tab=ai"
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-xs transition ${
              aiStatus?.configured && aiStatus.text_model
                ? "bg-blue-500/10 border-blue-500/30 text-blue-700 dark:text-blue-300 hover:bg-blue-500/15"
                : "bg-azota-card border-azota-border text-azota-muted hover:text-azota-text hover:border-azota-purple/50"
            }`}
          >
            <Bot className="w-3.5 h-3.5" />
            <span>
              {aiStatus?.configured && aiStatus.text_model
                ? `Gemini AI: ${aiStatus.text_model}`
                : "Cài Gemini API Key"}
            </span>
          </Link>
        </div>

        {/* Exact Azota 70 / 30 2-column layout in Dark Mode */}
        <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_300px] gap-5 items-start">
          {/* Left 70%: Large Upload Dropzone */}
          <div className="space-y-5 min-w-0">
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragging(false);
                const f = e.dataTransfer.files?.[0];
                if (f) handleFile(f);
              }}
              className={`min-h-[430px] rounded-3xl border-2 border-dashed flex flex-col items-center justify-center p-10 text-center transition ${
                dragging
                  ? "border-azota-purple bg-azota-purple/10 shadow-glowPurple scale-[1.005]"
                  : "border-azota-border bg-azota-card"
              }`}
            >
              {uploading ? (
                <div className="flex flex-col items-center gap-3">
                  <Loader2 className="w-11 h-11 text-azota-blue animate-spin" />
                  <div className="text-sm font-semibold text-azota-text">
                    Đang bóc tách câu hỏi, bảng biểu, ảnh và công thức...
                  </div>
                  <div className="text-xs text-azota-muted">
                    Xử lý nội bộ bằng OOXML/PyMuPDF - 0 tốn quota AI.
                  </div>
                </div>
              ) : (
                <div className="flex flex-col items-center gap-3 max-w-lg">
                  <div className="w-16 h-16 rounded-2xl bg-azota-purple/15 border border-azota-purple/30 flex items-center justify-center text-purple-700 dark:text-purple-300">
                    <UploadCloud className="w-9 h-9" />
                  </div>
                  <div className="text-lg font-semibold text-azota-text">
                    Kéo thả file vào đây hoặc chọn từ máy
                  </div>
                  <div className="text-xs text-azota-muted leading-relaxed">
                    <span className="text-azota-text font-medium">.docx · .pdf · .xlsx</span> - Tự nhận diện
                    bảng đáp án 1×4 / 2×2, bảng Đúng/Sai 5×3, bảng dữ liệu, highlight vàng, gạch
                    chân, chữ đỏ, <code className="text-azota-text">HẾT</code> + bảng đáp án, ảnh
                    DrawingML &amp; VML, công thức Word OMML / LaTeX.
                  </div>
                  <div className="inline-flex items-center gap-1.5 text-xs text-emerald-700 dark:text-emerald-300 pt-1">
                    <Bot className="w-3.5 h-3.5" />
                    <span>Bất kỳ tài khoản nào cũng tạo được đề miễn phí</span>
                  </div>

                  <div className="flex flex-wrap items-center justify-center gap-3 pt-4">
                    <div className="relative">
                      <button
                        type="button"
                        onClick={() => setShowSamples((v) => !v)}
                        className="inline-flex items-center gap-1.5 h-10 px-4 rounded-xl bg-azota-canvas hover:bg-azota-pill border border-azota-border text-sm font-medium text-azota-text transition"
                      >
                        <FileText className="w-4 h-4 text-azota-muted" />
                        <span>File mẫu</span>
                        <ChevronDown className="w-4 h-4 text-azota-muted" />
                      </button>
                      {showSamples && (
                        <>
                          <div role="presentation" className="fixed inset-0 z-10" onClick={() => setShowSamples(false)} />
                          <div className="absolute left-0 mt-2 w-64 max-w-[calc(100vw-2rem)] rounded-2xl bg-azota-canvas border border-azota-border shadow-2xl p-1.5 z-20 text-left space-y-0.5">
                            {DSL_TEMPLATES.map((tpl) => (
                              <button
                                key={tpl.id}
                                onClick={() => handleCreateVisual(tpl.content, tpl.label)}
                                className="w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs text-azota-text hover:bg-azota-cardHover"
                              >
                                <span className="truncate">Mở {tpl.label}</span>
                                <span
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    downloadSampleTxt(tpl);
                                  }}
                                  className="text-purple-700 dark:text-purple-300 hover:underline ml-2 shrink-0"
                                >
                                  Tải .txt
                                </span>
                              </button>
                            ))}
                          </div>
                        </>
                      )}
                    </div>

                    <label className="inline-flex items-center gap-2 h-10 px-5 rounded-xl bg-azota-purple hover:bg-azota-purpleHover text-sm font-semibold text-white cursor-pointer shadow-glowPurple transition">
                      <UploadCloud className="w-4 h-4" />
                      <span>Chọn file</span>
                      <input
                        type="file"
                        accept=".docx,.pdf,.xlsx"
                        className="hidden"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (f) handleFile(f);
                          e.target.value = "";
                        }}
                      />
                    </label>
                  </div>
                </div>
              )}
            </div>

            {error && (
              <div className="rounded-2xl bg-rose-500/15 border border-rose-500/30 px-4 py-3 text-sm text-rose-700 dark:text-rose-200 flex flex-wrap items-center justify-between gap-3">
                <span>{error}</span>
                {error.toLowerCase().includes("đăng nhập") && (
                  <button
                    type="button"
                    onClick={() => window.dispatchEvent(new Event("epiozota:open-auth"))}
                    className="h-8 px-3.5 rounded-xl bg-azota-purple hover:bg-azota-purpleHover text-xs font-semibold text-white shrink-0"
                  >
                    Đăng nhập ngay
                  </button>
                )}
              </div>
            )}

            {/* Pre-check Report */}
            {result && (
              <div className="rounded-2xl bg-azota-card border border-azota-border p-4 sm:p-6 space-y-5 min-w-0 overflow-hidden">
                <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-azota-borderSubtle min-w-0">
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    <div className="w-10 h-10 rounded-xl bg-emerald-500/15 text-emerald-400 flex items-center justify-center shrink-0">
                      <FileText className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <div className="font-semibold text-azota-text truncate">{result.filename}</div>
                      <div className="text-xs text-azota-muted">
                        Tin cậy:{" "}
                        <strong className="text-emerald-700 dark:text-emerald-300">
                          {Math.round(result.overall_confidence * 100)}%
                        </strong>{" "}
                        · {result.total_questions} câu · {result.total_answered} có đáp án ·{" "}
                        {result.media.length} ảnh · {result.total_tables} bảng
                      </div>
                    </div>
                  </div>
                  <span className="px-2.5 py-1 rounded-lg bg-azota-pill border border-azota-border text-xs text-azota-text shrink-0">
                    Chế độ ĐA:{" "}
                    <strong className="text-azota-text">
                      {result.detected_answer_mode === "none" ? "Chưa có" : result.detected_answer_mode}
                    </strong>
                  </span>
                </div>

                {result.precheck_issues.length > 0 && (
                  <div className="space-y-2">
                    {result.precheck_issues.map((issue, idx) => (
                      <div
                        key={idx}
                        className={`rounded-xl border px-4 py-2.5 text-xs flex items-start gap-2.5 ${
                          issue.severity === "error"
                            ? "bg-rose-500/10 border-rose-500/30 text-rose-700 dark:text-rose-200"
                            : issue.severity === "warning"
                            ? "bg-amber-500/10 border-amber-500/30 text-amber-700 dark:text-amber-200"
                            : "bg-blue-500/10 border-blue-500/30 text-blue-700 dark:text-blue-200"
                        }`}
                      >
                        {issue.severity === "info" ? (
                          <Info className="w-4 h-4 shrink-0 mt-0.5" />
                        ) : (
                          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                        )}
                        <div>
                          <div className="font-medium">{issue.message}</div>
                          {issue.suggestion && <div className="opacity-85 mt-0.5">{issue.suggestion}</div>}
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {result.exams.length > 0 && (
                  <div className="space-y-2">
                    <div className="text-xs font-semibold text-azota-muted ">
                      {result.exams.length > 1
                        ? `Phát hiện ${result.exams.length} đề / mã đề:`
                        : "Nội dung đã nhận diện:"}
                    </div>
                    {result.exams.map((ex, idx) => (
                      <button
                        key={ex.id}
                        onClick={() => setSelectedIdx(idx)}
                        className={`w-full min-w-0 text-left rounded-xl border p-3.5 flex items-start justify-between gap-4 transition ${
                          selectedIdx === idx
                            ? "bg-azota-blue/15 border-azota-blue"
                            : "bg-azota-canvas border-azota-borderSubtle hover:border-azota-border"
                        }`}
                      >
                        <div className="flex items-start gap-2.5 min-w-0 flex-1">
                          <CheckCircle2
                            className={`w-4 h-4 shrink-0 mt-0.5 ${
                              selectedIdx === idx ? "text-blue-400" : "text-azota-muted"
                            }`}
                          />
                          <div className="min-w-0 flex-1">
                            <div className="text-sm font-medium text-azota-text truncate">
                              {ex.title}
                              {ex.exam_code && (
                                <span className="ml-2 px-1.5 py-0.5 rounded bg-azota-pill text-xs font-mono text-blue-700 dark:text-blue-300">
                                  Mã {ex.exam_code}
                                </span>
                              )}
                            </div>
                            <div className="flex flex-wrap gap-1.5 mt-1.5">
                              {ex.groups.slice(0, 6).map((g) => (
                                <span
                                  key={g.id}
                                  className="max-w-[210px] truncate px-2 py-0.5 rounded-md bg-azota-pill/80 border border-azota-borderSubtle text-[11px] text-azota-muted"
                                  title={`${g.title} (${g.questions.length})`}
                                >
                                  {g.title.slice(0, 28)} ({g.questions.length})
                                </span>
                              ))}
                              {ex.groups.length > 6 && (
                                <span className="px-2 py-0.5 rounded-md bg-azota-purple/15 border border-azota-purple/30 text-[11px] font-medium text-azota-purple">
                                  +{ex.groups.length - 6} phần khác
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                        <div className="text-right text-xs shrink-0">
                          <div className="font-semibold text-azota-text">{ex.question_count} câu</div>
                          <div className="text-azota-muted">{ex.answered_count} có ĐA</div>
                        </div>
                      </button>
                    ))}
                  </div>
                )}

                <div className="flex flex-wrap justify-end gap-3 pt-2 border-t border-azota-borderSubtle">
                  {result.exams.length > 1 && (
                    <button
                      onClick={handleImportAll}
                      disabled={saving}
                      className="h-10 px-4 rounded-lg bg-azota-pill hover:bg-azota-cardHover border border-azota-border text-sm font-medium text-azota-text disabled:opacity-60"
                    >
                      Tách thành {result.exams.length} đề riêng
                    </button>
                  )}
                  <button
                    onClick={() => result.exams[selectedIdx] && handleImport(result.exams[selectedIdx])}
                    disabled={saving || result.exams.length === 0}
                    className="inline-flex items-center gap-2 h-10 px-5 rounded-lg bg-azota-orange hover:bg-azota-orangeHover text-sm font-semibold text-white disabled:opacity-60 transition"
                  >
                    {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <><span>Mở trong Split-View Editor</span><ArrowRight className="w-4 h-4" /></>}
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Right 30%: Action Menu mirroring Azota create-new-document */}
          <aside className="min-w-0 rounded-2xl bg-azota-card border border-azota-border p-4 space-y-5">
            <div className="space-y-1.5">
              <div className="px-2 pb-1 text-[11px] font-bold  text-azota-muted">
                Tạo trực tuyến
              </div>
              <button
                onClick={() => handleCreateVisual(DSL_TEMPLATES[5].content, "Tổng hợp")}
                disabled={saving}
                className="w-full flex items-center gap-3 px-2.5 py-2.5 rounded-xl hover:bg-azota-cardHover text-left transition"
              >
                <span className="w-8 h-8 rounded-lg bg-blue-500/15 text-blue-400 flex items-center justify-center shrink-0">
                  <PenTool className="w-4 h-4" />
                </span>
                <div className="min-w-0">
                  <div className="text-sm font-medium text-azota-text flex items-center gap-1.5">
                    Soạn đề DSL
                    <span className="px-1.5 py-0.5 rounded bg-rose-500/20 text-rose-700 dark:text-rose-300 text-[10px] font-semibold">
                      Mới
                    </span>
                  </div>
                  <div className="text-[11px] text-azota-muted">Gõ code + xem preview live</div>
                </div>
              </button>

              <button
                onClick={() => handleCreateVisual(DSL_TEMPLATES[0].content, "Trắc nghiệm")}
                disabled={saving}
                className="w-full flex items-center gap-3 px-2.5 py-2.5 rounded-xl hover:bg-azota-cardHover text-left transition"
              >
                <span className="w-8 h-8 rounded-lg bg-amber-500/15 text-amber-400 flex items-center justify-center shrink-0">
                  <FileText className="w-4 h-4" />
                </span>
                <div className="text-sm font-medium text-azota-text">Tạo đề trống nhanh</div>
              </button>

              <label className="w-full flex items-center gap-3 px-2.5 py-2.5 rounded-xl hover:bg-azota-cardHover text-left transition cursor-pointer">
                <span className="w-8 h-8 rounded-lg bg-emerald-500/15 text-emerald-400 flex items-center justify-center shrink-0">
                  <FileSpreadsheet className="w-4 h-4" />
                </span>
                <div>
                  <div className="text-sm font-medium text-azota-text flex items-center gap-1.5">
                    Từ file Excel
                    <span className="px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 text-[10px] font-semibold">
                      .xlsx
                    </span>
                  </div>
                  <div className="text-[11px] text-azota-muted">Nhập bảng đáp án mẫu Azota</div>
                </div>
                <input
                  type="file"
                  accept=".xlsx"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handleFile(f);
                    e.target.value = "";
                  }}
                />
              </label>

              <Link
                href="/bank"
                className="flex items-center gap-3 px-2.5 py-2.5 rounded-xl hover:bg-azota-cardHover transition"
              >
                <span className="w-8 h-8 rounded-lg bg-purple-500/15 text-purple-400 flex items-center justify-center shrink-0">
                  <Table2 className="w-4 h-4" />
                </span>
                <div>
                  <div className="text-sm font-medium text-azota-text">Từ Ma trận đề</div>
                  <div className="text-[10px] text-azota-muted">Sinh đề từ Ngân hàng câu hỏi</div>
                </div>
              </Link>
            </div>

            <div className="border-t border-azota-borderSubtle pt-4 space-y-1.5">
              <div className="px-2 pb-1 text-[11px] font-bold  text-azota-muted">
                Công cụ hỗ trợ
              </div>
              <div className="flex items-center gap-3 px-2.5 py-2.5 rounded-xl opacity-75">
                <span className="w-8 h-8 rounded-lg bg-sky-500/15 text-sky-400 flex items-center justify-center shrink-0">
                  <ScanText className="w-4 h-4" />
                </span>
                <div>
                  <div className="text-sm font-medium text-azota-text">AI sửa câu lỗi</div>
                  <div className="text-[10px] text-azota-muted">Gọi từng câu trong Editor</div>
                </div>
              </div>
            </div>
          </aside>
        </div>
      </div>
    </AppShell>
  );
}
