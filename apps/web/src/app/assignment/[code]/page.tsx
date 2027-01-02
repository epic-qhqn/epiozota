"use client";

import {
  Calculator,
  CheckCircle2,
  Clock,
  ExternalLink,
  Loader2,
  Paperclip,
  Send,
  Trash2,
  UploadCloud,
} from "lucide-react";
import { useParams } from "next/navigation";
import React, { useEffect, useRef, useState } from "react";
import { AppShell } from "@/components/layout/AppShell";
import { FloatingCasioWidget } from "@/components/tools/FloatingCasioWidget";
import type {
  AssignmentAttachment,
  AssignmentDTO,
  AssignmentSubmissionDTO,
} from "@/lib/types";

function isImageMime(mime: string, name: string): boolean {
  return mime.startsWith("image/") || /\.(png|jpe?g|webp|gif)$/i.test(name);
}

export default function StudentAssignmentSubmitPage() {
  const params = useParams<{ code: string }>();
  const fileRef = useRef<HTMLInputElement>(null);

  const [assignment, setAssignment] = useState<AssignmentDTO | null>(null);
  const [mySub, setMySub] = useState<AssignmentSubmissionDTO | null>(null);
  const [studentName, setStudentName] = useState("");
  const [studentClass, setStudentClass] = useState("");
  const [contentText, setContentText] = useState("");
  const [attachments, setAttachments] = useState<AssignmentAttachment[]>([]);
  const [uploading, setUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [successMsg, setSuccessMsg] = useState("");
  const [showCalc, setShowCalc] = useState(false);

  useEffect(() => {
    fetch("/api/auth/me")
      .then((r) => r.json())
      .then((d) => {
        if (d.user?.display_name) setStudentName(d.user.display_name);
      })
      .catch(() => {});

    fetch(`/api/assignments/${encodeURIComponent(params.code)}`)
      .then(async (r) => {
        const d = await r.json();
        if (!r.ok) throw new Error(d.error || "Không tìm thấy bài tập.");
        setAssignment(d.assignment);
        if (d.my_submission) {
          setMySub(d.my_submission);
          setStudentName((prev) => prev || d.my_submission.student_name || "");
          setStudentClass(d.my_submission.student_class || "");
          setContentText(d.my_submission.content_text || "");
          setAttachments(d.my_submission.attachments || []);
        }
      })
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, [params.code]);

  const handleUpload = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setUploading(true);
    setError("");
    try {
      for (const file of Array.from(files)) {
        const fd = new FormData();
        fd.append("file", file);
        const res = await fetch("/api/assignments/upload", { method: "POST", body: fd });
        const data = await res.json();
        if (!res.ok) {
          setError(data.error || `Không tải được "${file.name}".`);
          continue;
        }
        if (data.attachment) setAttachments((prev) => [...prev, data.attachment]);
      }
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!assignment) return;
    setSubmitting(true);
    setError("");
    setSuccessMsg("");
    try {
      const res = await fetch(`/api/assignments/${assignment.id}/submissions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          student_name: studentName.trim() || undefined,
          student_class: studentClass.trim(),
          content_text: contentText,
          attachments,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Không nộp được bài.");
        return;
      }
      setMySub(data.submission);
      setSuccessMsg(
        data.resubmitted ? "Đã cập nhật bài nộp mới thành công." : "Đã nộp bài tập thành công."
      );
    } finally {
      setSubmitting(false);
    }
  };

  const canResubmit = !mySub || Boolean(assignment?.allow_resubmit);

  return (
    <AppShell backHref="/student/assigned" backLabel="Được giao">
      <div className="max-w-4xl mx-auto px-4 sm:px-3.5 sm:px-6 py-5 sm:py-7 space-y-5">
        {loading ? (
          <div className="text-center text-sm text-azota-muted py-12">Đang tải bài tập...</div>
        ) : !assignment ? (
          <div className="rounded-2xl bg-azota-card border border-azota-border p-10 text-center text-sm text-rose-400">
            {error || "Không tìm thấy bài tập."}
          </div>
        ) : (
          <>
            {/* Prompt card */}
            <section className="rounded-2xl bg-azota-card border border-azota-border p-6 space-y-4 shadow-card">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-2 text-[11px]">
                    <span className="px-2 py-0.5 rounded-full bg-azota-purple/15 text-azota-purple font-bold">
                      Bài tập
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-azota-pill text-azota-muted">
                      {assignment.subject || "Tổng hợp"}
                    </span>
                    {assignment.grade_level && (
                      <span className="px-2 py-0.5 rounded-full bg-azota-pill text-azota-muted">
                        {assignment.grade_level}
                      </span>
                    )}
                    {assignment.due_at && (
                      <span className="inline-flex items-center gap-1 text-amber-400 font-medium">
                        <Clock className="w-3.5 h-3.5" />
                        Hạn nộp: {new Date(assignment.due_at).toLocaleString("vi-VN")}
                      </span>
                    )}
                  </div>
                  <h1 className="text-xl font-bold text-azota-text">{assignment.title}</h1>
                  <p className="text-xs text-azota-muted">
                    Giáo viên giao: {assignment.owner_name || "Giáo viên"} · Mã:{" "}
                    <span className="font-mono">{assignment.code}</span>
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowCalc((v) => !v)}
                  className={`inline-flex items-center gap-1.5 h-9 px-3 rounded-xl border text-xs font-semibold shrink-0 transition ${
                    showCalc
                      ? "bg-azota-purple border-azota-purple"
                      : "bg-azota-pill hover:bg-azota-cardHover border-azota-border text-azota-text"
                  }`}
                  style={showCalc ? { color: "#ffffff" } : undefined}
                  title="Mở máy tính Casio online"
                >
                  <Calculator className="w-3.5 h-3.5" />
                  <span>Máy tính Casio</span>
                </button>
              </div>

              {assignment.description && (
                <div className="rounded-xl bg-azota-canvas border border-azota-borderSubtle p-4 text-sm text-azota-text whitespace-pre-wrap">
                  {assignment.description}
                </div>
              )}

              {assignment.attachments.length > 0 && (
                <div className="space-y-2">
                  <div className="text-xs font-bold text-azota-muted">Tài liệu đính kèm</div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {assignment.attachments.map((att) =>
                      isImageMime(att.mime_type, att.name) ? (
                        <a
                          key={att.id}
                          href={att.url}
                          target="_blank"
                          rel="noreferrer"
                          className="rounded-xl border border-azota-borderSubtle overflow-hidden bg-azota-canvas block"
                        >
                          <img
                            src={att.url}
                            alt={att.name}
                            className="w-full max-h-60 object-contain bg-black/10"
                          />
                          <div className="px-3 py-1.5 text-[11px] text-azota-text truncate">
                            {att.name}
                          </div>
                        </a>
                      ) : (
                        <a
                          key={att.id}
                          href={att.url}
                          target="_blank"
                          rel="noreferrer"
                          className="rounded-xl border border-azota-borderSubtle bg-azota-canvas px-3 py-2.5 flex items-center justify-between gap-2 text-xs text-azota-text hover:border-azota-purple"
                        >
                          <span className="inline-flex items-center gap-2 min-w-0">
                            <Paperclip className="w-3.5 h-3.5 shrink-0 text-azota-muted" />
                            <span className="truncate">{att.name}</span>
                          </span>
                          <ExternalLink className="w-3.5 h-3.5 shrink-0 text-azota-muted" />
                        </a>
                      )
                    )}
                  </div>
                </div>
              )}
            </section>

            {/* Submission status card */}
            {mySub && (
              <section className="rounded-2xl bg-emerald-500/10 border border-emerald-500/30 p-5 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="inline-flex items-center gap-2 text-sm font-bold text-emerald-400">
                    <CheckCircle2 className="w-4 h-4" />
                    <span>
                      {mySub.status === "graded"
                        ? "Bài làm đã được chấm"
                        : "Đã nộp bài - Chờ giáo viên chấm"}
                    </span>
                  </div>
                  {mySub.status === "graded" && mySub.score !== null && (
                    <span className="text-lg font-bold text-emerald-400">
                      {mySub.score} / {mySub.max_score}
                    </span>
                  )}
                </div>
                <div className="text-xs text-azota-muted">
                  Nộp lúc: {new Date(mySub.submitted_at).toLocaleString("vi-VN")}
                </div>
                {mySub.teacher_comment && (
                  <div className="rounded-xl bg-azota-card border border-azota-borderSubtle p-3 text-xs text-azota-text">
                    <strong className="text-azota-purple">Nhận xét của giáo viên: </strong>
                    {mySub.teacher_comment}
                  </div>
                )}
              </section>
            )}

            {/* Submit form */}
            {canResubmit && (
              <form
                onSubmit={(e) => void handleSubmit(e)}
                className="rounded-2xl bg-azota-card border border-azota-border p-6 space-y-4 shadow-card"
              >
                <h2 className="text-sm font-bold text-azota-text">
                  {mySub ? "Cập nhật / Nộp lại bài làm" : "Nộp bài làm"}
                </h2>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-xs font-medium text-azota-muted">Họ và tên</label>
                    <input
                      value={studentName}
                      onChange={(e) => setStudentName(e.target.value)}
                      placeholder="Nhập họ tên học sinh..."
                      className="w-full h-10 rounded-xl bg-azota-canvas border border-azota-border px-3 text-sm text-azota-text focus:outline-none focus:border-azota-purple"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-medium text-azota-muted">Lớp</label>
                    <input
                      value={studentClass}
                      onChange={(e) => setStudentClass(e.target.value)}
                      placeholder="VD: 12A1"
                      className="w-full h-10 rounded-xl bg-azota-canvas border border-azota-border px-3 text-sm text-azota-text focus:outline-none focus:border-azota-purple"
                    />
                  </div>
                </div>

                <div
                  onClick={() => fileRef.current?.click()}
                  className="rounded-xl border border-dashed border-azota-border bg-azota-canvas/60 hover:border-azota-purple cursor-pointer px-4 py-4 flex items-center gap-3 transition"
                >
                  <div className="w-9 h-9 rounded-xl bg-azota-purple/15 text-azota-purple flex items-center justify-center shrink-0">
                    {uploading ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <UploadCloud className="w-4 h-4" />
                    )}
                  </div>
                  <div className="text-xs">
                    <div className="font-semibold text-azota-text">
                      {uploading ? "Đang tải tệp..." : "Đính kèm ảnh chụp hoặc file bài làm"}
                    </div>
                    <div className="text-azota-muted">Hỗ trợ ảnh, PDF, Word, Excel (tối đa 15MB)</div>
                  </div>
                  <input
                    ref={fileRef}
                    type="file"
                    multiple
                    className="hidden"
                    onChange={(e) => void handleUpload(e.target.files)}
                  />
                </div>

                {attachments.length > 0 && (
                  <div className="space-y-2">
                    {attachments.map((att) => (
                      <div
                        key={att.id}
                        className="rounded-xl bg-azota-canvas border border-azota-borderSubtle px-3 py-2 flex items-center justify-between gap-2 text-xs"
                      >
                        <a
                          href={att.url}
                          target="_blank"
                          rel="noreferrer"
                          className="truncate text-azota-text hover:text-azota-purple inline-flex items-center gap-1.5"
                        >
                          <Paperclip className="w-3.5 h-3.5 shrink-0 text-azota-muted" />
                          <span className="truncate">{att.name}</span>
                        </a>
                        <button
                          type="button"
                          onClick={() =>
                            setAttachments((prev) => prev.filter((x) => x.id !== att.id))
                          }
                          className="p-1 text-azota-muted hover:text-rose-400"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                <textarea
                  rows={5}
                  value={contentText}
                  onChange={(e) => setContentText(e.target.value)}
                  placeholder="Nhập nội dung bài làm hoặc ghi chú gửi giáo viên..."
                  className="w-full rounded-xl bg-azota-canvas border border-azota-border px-3.5 py-3 text-sm text-azota-text placeholder:text-azota-muted focus:outline-none focus:border-azota-purple"
                />

                {error && (
                  <div className="rounded-lg bg-rose-500/15 border border-rose-500/30 px-3 py-2 text-xs text-rose-400">
                    {error}
                  </div>
                )}
                {successMsg && (
                  <div className="rounded-lg bg-emerald-500/15 border border-emerald-500/30 px-3 py-2 text-xs text-emerald-400">
                    {successMsg}
                  </div>
                )}

                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={submitting || uploading}
                    className="h-10 px-5 rounded-xl bg-azota-purple hover:bg-azota-purpleHover text-xs font-semibold text-white inline-flex items-center gap-1.5 disabled:opacity-50"
                    style={{ color: "#ffffff" }}
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>{submitting ? "Đang nộp..." : mySub ? "Nộp lại bài" : "Nộp bài"}</span>
                  </button>
                </div>
              </form>
            )}
          </>
        )}
      </div>
      {showCalc && <FloatingCasioWidget onClose={() => setShowCalc(false)} />}
    </AppShell>
  );
}
