"use client";

import {
  FileText,
  Loader2,
  Paperclip,
  RotateCcw,
  Save,
  Search,
  Send,
  Trash2,
  UploadCloud,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import React, { useEffect, useMemo, useRef, useState } from "react";
import type { AssignmentAttachment, AssignmentDTO } from "@/lib/types";

interface ClassroomOption {
  id: string;
  name: string;
  grade: string;
  student_count?: number;
}

const GRADES = [
  "",
  "Lớp 1",
  "Lớp 2",
  "Lớp 3",
  "Lớp 4",
  "Lớp 5",
  "Lớp 6",
  "Lớp 7",
  "Lớp 8",
  "Lớp 9",
  "Lớp 10",
  "Lớp 11",
  "Lớp 12",
  "Đại học / Khác",
];

const SUBJECTS = [
  "Tổng hợp",
  "Toán học",
  "Vật lí",
  "Hóa học",
  "Sinh học",
  "Ngữ văn",
  "Tiếng Anh",
  "Lịch sử",
  "Địa lí",
  "Tin học",
  "GDCD / GDKTPL",
  "Công nghệ",
];

function toLocalInput(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const off = d.getTimezoneOffset() * 60000;
  return new Date(d.getTime() - off).toISOString().slice(0, 16);
}

function formatSize(bytes: number): string {
  if (!bytes) return "";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function AssignmentForm({ initial }: { initial?: AssignmentDTO }) {
  const router = useRouter();
  const fileRef = useRef<HTMLInputElement>(null);

  const [title, setTitle] = useState(initial?.title || "");
  const [gradeLevel, setGradeLevel] = useState(initial?.grade_level || "");
  const [subject, setSubject] = useState(initial?.subject || "Tổng hợp");
  const [description, setDescription] = useState(initial?.description || "");
  const [attachments, setAttachments] = useState<AssignmentAttachment[]>(
    initial?.attachments || []
  );
  const [classroomIds, setClassroomIds] = useState<string[]>(initial?.classroom_ids || []);
  const [openAt, setOpenAt] = useState(toLocalInput(initial?.open_at));
  const [dueAt, setDueAt] = useState(toLocalInput(initial?.due_at));
  const [showResult, setShowResult] = useState(initial?.show_result ?? true);
  const [requireLogin, setRequireLogin] = useState(initial?.require_login ?? false);
  const [allowResubmit, setAllowResubmit] = useState(initial?.allow_resubmit ?? true);

  const [classrooms, setClassrooms] = useState<ClassroomOption[]>([]);
  const [classQuery, setClassQuery] = useState("");
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    fetch("/api/classes")
      .then((r) => r.json())
      .then((d) => setClassrooms(d.classrooms || d.classes || []))
      .catch(() => {});
  }, []);

  const filteredClasses = useMemo(() => {
    const q = classQuery.trim().toLowerCase();
    if (!q) return classrooms;
    return classrooms.filter((c) => `${c.name} ${c.grade}`.toLowerCase().includes(q));
  }, [classrooms, classQuery]);

  const toggleClass = (id: string) => {
    setClassroomIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleUploadFiles = async (files: FileList | null) => {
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
          setError(data.error || `Không tải được tệp "${file.name}".`);
          continue;
        }
        if (data.attachment) {
          setAttachments((prev) => [...prev, data.attachment]);
        }
      }
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const handleSave = async (status: "draft" | "published") => {
    if (!title.trim()) {
      setError("Vui lòng nhập tên bài tập.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      const payload = {
        title: title.trim(),
        grade_level: gradeLevel,
        subject,
        description,
        attachments,
        classroom_ids: classroomIds,
        open_at: openAt ? new Date(openAt).toISOString() : null,
        due_at: dueAt ? new Date(dueAt).toISOString() : null,
        show_result: showResult,
        require_login: requireLogin,
        allow_resubmit: allowResubmit,
        status,
      };
      const url = initial ? `/api/assignments/${initial.id}` : "/api/assignments";
      const method = initial ? "PATCH" : "POST";
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Không lưu được bài tập.");
        return;
      }
      router.push("/assignments");
      router.refresh();
    } catch {
      setError("Lỗi kết nối máy chủ.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-3.5 sm:px-6 py-5 sm:py-7 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-azota-text">
            {initial ? "Chỉnh sửa bài tập" : "Tạo bài tập mới"}
          </h1>
          <p className="text-xs text-azota-muted mt-0.5">
            {initial
              ? `Mã bài tập: ${initial.code}`
              : "Giao bài tập tự luận, đính kèm tệp hoặc ảnh chụp cho học sinh nộp trực tuyến."}
          </p>
        </div>
      </div>

      {error && (
        <div className="rounded-xl bg-rose-500/15 border border-rose-500/30 px-4 py-2.5 text-xs text-rose-400">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_320px] gap-5 items-start">
        {/* Left Column (~68%): Info, Content, Assign to Classes */}
        <div className="space-y-5">
          {/* Card 1: Thông tin bài tập */}
          <section className="rounded-2xl bg-azota-card border border-azota-border p-5 space-y-4 shadow-card">
            <h2 className="text-sm font-bold text-azota-text">Thông tin bài tập</h2>
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-azota-text">
                Tên <span className="text-rose-400">*</span>
              </label>
              <input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Nhập tên bài tập..."
                className="w-full h-10 rounded-xl bg-azota-canvas border border-azota-border px-3 text-sm text-azota-text placeholder:text-azota-muted focus:outline-none focus:border-azota-purple"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-azota-text">Khối học</label>
                <select
                  value={gradeLevel}
                  onChange={(e) => setGradeLevel(e.target.value)}
                  className="w-full h-10 rounded-xl bg-azota-canvas border border-azota-border px-3 text-sm text-azota-text focus:outline-none focus:border-azota-purple"
                >
                  <option value="">---Chọn khối---</option>
                  {GRADES.filter(Boolean).map((g) => (
                    <option key={g} value={g}>
                      {g}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-azota-text">Môn học</label>
                <select
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  className="w-full h-10 rounded-xl bg-azota-canvas border border-azota-border px-3 text-sm text-azota-text focus:outline-none focus:border-azota-purple"
                >
                  {SUBJECTS.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </section>

          {/* Card 2: Nội dung */}
          <section className="rounded-2xl bg-azota-card border border-azota-border p-5 space-y-4 shadow-card">
            <h2 className="text-sm font-bold text-azota-text">Nội dung</h2>

            <div
              onClick={() => fileRef.current?.click()}
              className="rounded-xl border border-dashed border-azota-border bg-azota-canvas/60 hover:bg-azota-canvas hover:border-azota-purple cursor-pointer px-4 py-5 flex items-center gap-3.5 transition"
            >
              <div className="w-10 h-10 rounded-xl bg-azota-purple/15 text-azota-purple flex items-center justify-center shrink-0">
                {uploading ? (
                  <Loader2 className="w-5 h-5 animate-spin" />
                ) : (
                  <UploadCloud className="w-5 h-5" />
                )}
              </div>
              <div className="min-w-0">
                <div className="text-sm font-semibold text-azota-text">
                  {uploading ? "Đang tải tệp lên..." : "Thêm file bài tập"}
                </div>
                <div className="text-xs text-azota-muted">
                  Chụp ảnh bài tập hoặc chọn file ảnh, pdf, word, excel, audio và video (tối đa 15MB)
                </div>
              </div>
              <input
                ref={fileRef}
                type="file"
                multiple
                className="hidden"
                onChange={(e) => void handleUploadFiles(e.target.files)}
              />
            </div>

            {attachments.length > 0 && (
              <div className="space-y-2">
                {attachments.map((att) => (
                  <div
                    key={att.id}
                    className="rounded-xl bg-azota-canvas border border-azota-borderSubtle px-3 py-2 flex items-center justify-between gap-3"
                  >
                    <a
                      href={att.url}
                      target="_blank"
                      rel="noreferrer"
                      className="flex items-center gap-2 min-w-0 text-xs text-azota-text hover:text-azota-purple"
                    >
                      <Paperclip className="w-3.5 h-3.5 shrink-0 text-azota-muted" />
                      <span className="truncate font-medium">{att.name}</span>
                      {att.size > 0 && (
                        <span className="text-[11px] text-azota-muted shrink-0">
                          ({formatSize(att.size)})
                        </span>
                      )}
                    </a>
                    <button
                      type="button"
                      onClick={() =>
                        setAttachments((prev) => prev.filter((x) => x.id !== att.id))
                      }
                      className="p-1 rounded-lg text-azota-muted hover:text-rose-400 hover:bg-rose-500/10"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            <textarea
              rows={7}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Nhập đề bài, yêu cầu nộp bài hoặc hướng dẫn chi tiết cho học sinh..."
              className="w-full rounded-xl bg-azota-canvas border border-azota-border px-3.5 py-3 text-sm text-azota-text placeholder:text-azota-muted focus:outline-none focus:border-azota-purple resize-y"
            />
          </section>

          {/* Card 3: Giao cho lớp */}
          <section className="rounded-2xl bg-azota-card border border-azota-border p-5 space-y-4 shadow-card">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-azota-text">Giao cho lớp</h2>
              <span className="text-xs text-azota-muted">Đã chọn {classroomIds.length} lớp</span>
            </div>

            {classrooms.length === 0 ? (
              <div className="rounded-xl bg-azota-canvas border border-azota-borderSubtle p-4 text-xs text-azota-muted">
                Thầy/Cô chưa tạo lớp. Vui lòng click{" "}
                <Link href="/classes" className="text-azota-purple font-semibold hover:underline">
                  vào đây
                </Link>{" "}
                để tạo lớp.
              </div>
            ) : (
              <div className="space-y-3">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-azota-muted absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    value={classQuery}
                    onChange={(e) => setClassQuery(e.target.value)}
                    placeholder="Tìm kiếm lớp..."
                    className="w-full h-9 pl-9 pr-3 rounded-xl bg-azota-canvas border border-azota-border text-xs text-azota-text placeholder:text-azota-muted focus:outline-none focus:border-azota-purple"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-60 overflow-y-auto pr-1">
                  {filteredClasses.map((c) => {
                    const checked = classroomIds.includes(c.id);
                    return (
                      <label
                        key={c.id}
                        className={`flex items-center gap-2.5 rounded-xl border px-3 py-2.5 cursor-pointer transition text-xs ${
                          checked
                            ? "border-azota-purple bg-azota-purple/10 text-azota-text"
                            : "border-azota-borderSubtle bg-azota-canvas text-azota-text hover:border-azota-border"
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleClass(c.id)}
                          className="accent-purple-600"
                        />
                        <div className="min-w-0">
                          <div className="font-semibold truncate">{c.name}</div>
                          {c.grade && (
                            <div className="text-[11px] text-azota-muted">{c.grade}</div>
                          )}
                        </div>
                      </label>
                    );
                  })}
                </div>
              </div>
            )}
          </section>
        </div>

        {/* Right Sticky Column (~32%): Schedule, Options, Summary, Actions */}
        <div className="space-y-4 lg:sticky lg:top-[80px]">
          <section className="rounded-2xl bg-azota-card border border-azota-border p-5 space-y-4 shadow-card">
            <h2 className="text-sm font-bold text-azota-text">Thời gian nộp bài</h2>
            <div className="space-y-3">
              <div className="space-y-1">
                <label className="text-xs font-medium text-azota-muted">Từ</label>
                <input
                  type="datetime-local"
                  value={openAt}
                  onChange={(e) => setOpenAt(e.target.value)}
                  className="w-full h-9 rounded-xl bg-azota-canvas border border-azota-border px-3 text-xs text-azota-text focus:outline-none focus:border-azota-purple"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-azota-muted">Đến</label>
                <input
                  type="datetime-local"
                  value={dueAt}
                  onChange={(e) => setDueAt(e.target.value)}
                  className="w-full h-9 rounded-xl bg-azota-canvas border border-azota-border px-3 text-xs text-azota-text focus:outline-none focus:border-azota-purple"
                />
              </div>
              <div className="flex items-center justify-between gap-2 text-[11px] text-azota-muted">
                <span>Bỏ trống nếu không giới hạn thời gian</span>
                <button
                  type="button"
                  onClick={() => {
                    setOpenAt("");
                    setDueAt("");
                  }}
                  className="inline-flex items-center gap-1 text-azota-purple font-semibold hover:underline shrink-0"
                >
                  <RotateCcw className="w-3 h-3" /> Đặt lại
                </button>
              </div>
            </div>

            <div className="pt-3 border-t border-azota-borderSubtle space-y-3">
              <h3 className="text-sm font-bold text-azota-text">Tuỳ chọn</h3>

              {[
                {
                  label: "Cho xem kết quả",
                  value: showResult,
                  set: setShowResult,
                },
                {
                  label: "Đăng nhập để nộp bài",
                  value: requireLogin,
                  set: setRequireLogin,
                },
                {
                  label: "Cho phép nộp lại",
                  value: allowResubmit,
                  set: setAllowResubmit,
                },
              ].map((opt) => (
                <div key={opt.label} className="flex items-center justify-between gap-2 text-xs">
                  <span className="text-azota-text">{opt.label}</span>
                  <div className="inline-flex rounded-lg bg-azota-canvas border border-azota-borderSubtle p-0.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => opt.set(false)}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition ${
                        !opt.value
                          ? "bg-azota-card text-azota-text shadow-sm"
                          : "text-azota-muted hover:text-azota-text"
                      }`}
                    >
                      Không
                    </button>
                    <button
                      type="button"
                      onClick={() => opt.set(true)}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition ${
                        opt.value
                          ? "bg-azota-purple text-white shadow-sm"
                          : "text-azota-muted hover:text-azota-text"
                      }`}
                      style={opt.value ? { color: "#ffffff" } : undefined}
                    >
                      Có
                    </button>
                  </div>
                </div>
              ))}
            </div>

            <div className="pt-3 border-t border-azota-borderSubtle space-y-3">
              <div className="flex items-center gap-2 text-xs text-azota-muted">
                <FileText className="w-3.5 h-3.5" />
                <span>
                  Đã chọn {classroomIds.length} lớp · {attachments.length} tệp
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  disabled={saving || uploading}
                  onClick={() => void handleSave("draft")}
                  className="h-10 rounded-xl bg-azota-pill hover:bg-azota-cardHover border border-azota-border text-xs font-semibold text-azota-text inline-flex items-center justify-center gap-1.5 disabled:opacity-50"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>Lưu nháp</span>
                </button>
                <button
                  type="button"
                  disabled={saving || uploading}
                  onClick={() => void handleSave("published")}
                  className="h-10 rounded-xl bg-azota-purple hover:bg-azota-purpleHover text-xs font-semibold text-white inline-flex items-center justify-center gap-1.5 shadow-glowPurple disabled:opacity-50"
                  style={{ color: "#ffffff" }}
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>{saving ? "Đang lưu..." : "Xuất bản"}</span>
                </button>
              </div>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
