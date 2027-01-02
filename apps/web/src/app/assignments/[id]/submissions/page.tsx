"use client";

import {
  Bot,
  Check,
  Copy,
  Download,
  ExternalLink,
  Loader2,
  Paperclip,
  Save,
  Settings2,
  Trash2,
} from "lucide-react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useParams } from "next/navigation";
import React, { useEffect, useMemo, useState } from "react";
import { AppShell } from "@/components/layout/AppShell";
import type { RubricRecord } from "@/lib/ai/rubricTypes";
import type { AssignmentSubmissionDTO } from "@/lib/types";

const AiRubricPanel = dynamic(
  () => import("@/components/ai/AiRubricPanel").then((m) => m.AiRubricPanel),
  { ssr: false }
);
const RubricBuilderModal = dynamic(
  () => import("@/components/ai/RubricBuilderModal").then((m) => m.RubricBuilderModal),
  { ssr: false }
);

interface AssignmentMeta {
  id: string;
  code: string;
  title: string;
  subject: string;
  grade_level: string;
  due_at: string | null;
}

function isImageMime(mime: string, name: string): boolean {
  return mime.startsWith("image/") || /\.(png|jpe?g|webp|gif)$/i.test(name);
}

export default function AssignmentSubmissionsPage() {
  const params = useParams<{ id: string }>();
  const [assignment, setAssignment] = useState<AssignmentMeta | null>(null);
  const [subs, setSubs] = useState<AssignmentSubmissionDTO[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [filter, setFilter] = useState<"all" | "submitted" | "graded">("all");
  const [scoreInput, setScoreInput] = useState("");
  const [commentInput, setCommentInput] = useState("");
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState("");
  const [copied, setCopied] = useState(false);
  const [loading, setLoading] = useState(true);
  const [rubric, setRubric] = useState<RubricRecord | null>(null);
  const [showRubricModal, setShowRubricModal] = useState(false);
  const [batchProgress, setBatchProgress] = useState<string | null>(null);

  useEffect(() => {
    fetch(`/api/assignments/${params.id}/submissions`)
      .then((r) => r.json())
      .then((d) => {
        setAssignment(d.assignment || null);
        const list = (d.submissions || []) as AssignmentSubmissionDTO[];
        setSubs(list);
        if (list.length > 0) {
          setSelectedId(list[0].id);
          setScoreInput(list[0].score !== null ? String(list[0].score) : "");
          setCommentInput(list[0].teacher_comment || "");
        }
      })
      .finally(() => setLoading(false));

    fetch(`/api/rubrics?target_type=assignment&target_id=${encodeURIComponent(params.id)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d) setRubric(d.rubric || null);
      })
      .catch(() => {});
  }, [params.id]);

  const handleBatchAiDraft = async () => {
    if (!rubric || rubric.criteria.length === 0) {
      setShowRubricModal(true);
      return;
    }
    const ungraded = subs.filter((s) => s.status !== "graded");
    if (ungraded.length === 0) {
      setToast("Tất cả bài nộp đều đã chấm.");
      return;
    }
    let okCount = 0;
    let errMsg = "";
    for (let i = 0; i < ungraded.length; i++) {
      setBatchProgress(`Đang phân tích ${i + 1}/${ungraded.length}...`);
      try {
        const res = await fetch("/api/ai/grade-rubric", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            target_type: "assignment_submission",
            assignment_id: params.id,
            submission_id: ungraded[i].id,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          errMsg = data.error || "Dừng do lỗi AI.";
          break;
        }
        okCount += 1;
      } catch {
        errMsg = "Lỗi kết nối khi chạy hàng loạt.";
        break;
      }
    }
    setBatchProgress(null);
    if (errMsg) {
      setToast(`Đã tạo nháp ${okCount}/${ungraded.length} bài. ${errMsg}`);
    } else {
      setToast(`Đã tạo gợi ý nháp AI cho ${okCount} bài chưa chấm. Hãy kiểm duyệt từng bài trước khi lưu điểm.`);
    }
  };

  const filtered = useMemo(() => {
    if (filter === "all") return subs;
    return subs.filter((s) => s.status === filter);
  }, [subs, filter]);

  const selected = subs.find((s) => s.id === selectedId) || null;

  const selectSubmission = (s: AssignmentSubmissionDTO) => {
    setSelectedId(s.id);
    setScoreInput(s.score !== null ? String(s.score) : "");
    setCommentInput(s.teacher_comment || "");
    setToast("");
  };

  const handleSaveGrade = async () => {
    if (!selected) return;
    const scoreVal = Number(scoreInput);
    if (!Number.isFinite(scoreVal) || scoreVal < 0 || scoreVal > 10) {
      setToast("Vui lòng nhập điểm từ 0 đến 10.");
      return;
    }
    setSaving(true);
    setToast("");
    try {
      const res = await fetch(
        `/api/assignments/${params.id}/submissions/${selected.id}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            score: scoreVal,
            max_score: 10,
            teacher_comment: commentInput,
          }),
        }
      );
      const data = await res.json();
      if (!res.ok) {
        setToast(data.error || "Không lưu được điểm.");
        return;
      }
      setSubs((prev) =>
        prev.map((x) =>
          x.id === selected.id
            ? {
                ...x,
                score: data.submission.score,
                teacher_comment: data.submission.teacher_comment,
                status: "graded",
                graded_at: data.submission.graded_at,
              }
            : x
        )
      );
      setToast("Đã lưu điểm và nhận xét.");
      setTimeout(() => setToast(""), 2500);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (s: AssignmentSubmissionDTO) => {
    const ok = window.confirm(`Xóa bài nộp của "${s.student_name}"?`);
    if (!ok) return;
    const res = await fetch(`/api/assignments/${params.id}/submissions/${s.id}`, {
      method: "DELETE",
    });
    if (res.ok) {
      setSubs((prev) => {
        const next = prev.filter((x) => x.id !== s.id);
        if (selectedId === s.id) {
          setSelectedId(next[0]?.id || null);
          setScoreInput(next[0]?.score !== null && next[0]?.score !== undefined ? String(next[0].score) : "");
          setCommentInput(next[0]?.teacher_comment || "");
        }
        return next;
      });
    }
  };

  const copyLink = () => {
    if (!assignment) return;
    navigator.clipboard.writeText(`${window.location.origin}/assignment/${assignment.code}`);
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  };

  const exportCsv = () => {
    if (!subs.length) return;
    const rows = [
      ["STT", "HocSinh", "Lop", "Diem", "TrangThai", "NopLuc", "NhanXet"].join(","),
      ...subs.map((s, idx) =>
        [
          idx + 1,
          `"${(s.student_name || "").replace(/"/g, '""')}"`,
          `"${(s.student_class || "").replace(/"/g, '""')}"`,
          s.score ?? "",
          s.status === "graded" ? "DaCham" : "ChoCham",
          `"${new Date(s.submitted_at).toLocaleString("vi-VN")}"`,
          `"${(s.teacher_comment || "").replace(/"/g, '""')}"`,
        ].join(",")
      ),
    ];
    const blob = new Blob(["\uFEFF" + rows.join("\n")], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `bai-nop-${assignment?.code || "epiozota"}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <AppShell backHref="/assignments" backLabel="Bài tập">
      <div className="max-w-6xl mx-auto px-4 sm:px-3.5 sm:px-6 py-5 sm:py-7 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold text-azota-text">
              {assignment?.title || "Danh sách bài nộp"}
            </h1>
            <p className="text-xs text-azota-muted mt-1">
              {subs.length} bài nộp · {subs.filter((s) => s.status === "graded").length} đã chấm
              {assignment?.code && (
                <>
                  {" · "}Mã: <span className="font-mono text-azota-purple">{assignment.code}</span>
                </>
              )}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowRubricModal(true)}
              className="h-9 px-3 rounded-xl bg-azota-card border border-azota-border text-xs font-medium text-azota-text inline-flex items-center gap-1.5"
            >
              <Settings2 className="w-3.5 h-3.5 text-blue-700 dark:text-blue-300" />
              <span>{rubric ? `Ba-rem (${rubric.criteria.length} ý)` : "Ba-rem chấm điểm"}</span>
            </button>
            <button
              type="button"
              disabled={Boolean(batchProgress) || subs.filter((s) => s.status !== "graded").length === 0}
              onClick={() => void handleBatchAiDraft()}
              className="h-9 px-3 rounded-xl bg-azota-blue hover:bg-azota-blueHover text-xs font-semibold text-white inline-flex items-center gap-1.5 disabled:opacity-45"
            >
              {batchProgress ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Bot className="w-3.5 h-3.5" />}
              <span>{batchProgress || "AI gợi ý hàng loạt (chưa chấm)"}</span>
            </button>
            {assignment && (
              <>
                <button
                  type="button"
                  onClick={copyLink}
                  className="h-9 px-3 rounded-xl bg-azota-card border border-azota-border text-xs font-medium text-azota-text inline-flex items-center gap-1.5"
                >
                  {copied ? (
                    <Check className="w-3.5 h-3.5 text-emerald-400" />
                  ) : (
                    <Copy className="w-3.5 h-3.5 text-azota-muted" />
                  )}
                  <span>{copied ? "Đã copy link" : "Copy link nộp bài"}</span>
                </button>
                <Link
                  href={`/assignments/${assignment.id}/edit`}
                  className="h-9 px-3 rounded-xl bg-azota-card border border-azota-border text-xs font-medium text-azota-text inline-flex items-center"
                >
                  Sửa đề
                </Link>
              </>
            )}
            <button
              type="button"
              disabled={!subs.length}
              onClick={exportCsv}
              className="h-9 px-3.5 rounded-xl bg-azota-purple hover:bg-azota-purpleHover text-xs font-semibold text-white inline-flex items-center gap-1.5 disabled:opacity-40"
              style={{ color: "#ffffff" }}
            >
              <Download className="w-3.5 h-3.5" /> Xuất CSV
            </button>
          </div>
        </div>

        <div className="inline-flex rounded-xl bg-azota-card border border-azota-border p-1">
          {(
            [
              { id: "all", label: `Tất cả (${subs.length})` },
              {
                id: "submitted",
                label: `Chưa chấm (${subs.filter((s) => s.status !== "graded").length})`,
              },
              {
                id: "graded",
                label: `Đã chấm (${subs.filter((s) => s.status === "graded").length})`,
              },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setFilter(t.id)}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition ${
                filter === t.id
                  ? "bg-azota-purple text-white shadow-sm"
                  : "text-azota-muted hover:text-azota-text"
              }`}
              style={filter === t.id ? { color: "#ffffff" } : undefined}
            >
              {t.label}
            </button>
          ))}
        </div>

        {loading ? (
          <div className="text-center text-sm text-azota-muted py-12">Đang tải...</div>
        ) : subs.length === 0 ? (
          <div className="rounded-2xl bg-azota-card border border-azota-border p-12 text-center text-sm text-azota-muted">
            Chưa có học sinh nào nộp bài tập này. Hãy sao chép link nộp bài gửi cho lớp.
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-[320px_minmax(0,1fr)] gap-5 items-start">
            <div className="rounded-2xl bg-azota-card border border-azota-border overflow-hidden shadow-card">
              <div className="divide-y divide-azota-borderSubtle max-h-[640px] overflow-y-auto">
                {filtered.map((s) => {
                  const active = s.id === selected?.id;
                  return (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => selectSubmission(s)}
                      className={`w-full text-left px-4 py-3 transition flex items-center justify-between gap-2 ${
                        active ? "bg-azota-purple/15" : "hover:bg-azota-cardHover/60"
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-azota-text truncate">
                          {s.student_name}
                        </div>
                        <div className="text-[11px] text-azota-muted truncate">
                          {s.student_class ? `${s.student_class} · ` : ""}
                          {new Date(s.submitted_at).toLocaleString("vi-VN")}
                        </div>
                        {s.is_late && (
                          <span className="inline-block mt-1 px-1.5 py-0.5 rounded bg-rose-500/15 text-rose-400 text-[10px] font-semibold">
                            Nộp muộn
                          </span>
                        )}
                      </div>
                      <div className="shrink-0 text-right">
                        {s.status === "graded" && s.score !== null ? (
                          <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-400 text-xs font-bold">
                            {s.score}/10
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-400 text-[11px] font-semibold">
                            Chờ chấm
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {selected && (
              <div className="rounded-2xl bg-azota-card border border-azota-border p-5 space-y-5 shadow-card">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-azota-borderSubtle pb-3">
                  <div>
                    <h2 className="text-base font-bold text-azota-text">
                      {selected.student_name}
                    </h2>
                    <div className="text-xs text-azota-muted">
                      {selected.student_class ? `Lớp: ${selected.student_class} · ` : ""}
                      Nộp lúc: {new Date(selected.submitted_at).toLocaleString("vi-VN")}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleDelete(selected)}
                    className="h-8 px-3 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 text-xs font-medium inline-flex items-center gap-1"
                  >
                    <Trash2 className="w-3.5 h-3.5" /> Xóa bài nộp
                  </button>
                </div>

                {selected.content_text && (
                  <div className="space-y-1.5">
                    <div className="text-xs font-bold text-azota-muted">Nội dung trả lời</div>
                    <div className="rounded-xl bg-azota-canvas border border-azota-borderSubtle p-4 text-sm text-azota-text whitespace-pre-wrap">
                      {selected.content_text}
                    </div>
                  </div>
                )}

                {selected.attachments.length > 0 && (
                  <div className="space-y-2">
                    <div className="text-xs font-bold text-azota-muted">
                      Tệp đính kèm ({selected.attachments.length})
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {selected.attachments.map((att) =>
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
                              className="w-full max-h-64 object-contain bg-black/20"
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

                <div className="pt-3 border-t border-azota-borderSubtle space-y-3">
                  <AiRubricPanel
                    rubricTargetType="assignment"
                    rubricTargetId={params.id}
                    draftTargetType="assignment_submission"
                    draftTargetId={selected.id}
                    assignmentId={params.id}
                    submissionId={selected.id}
                    maxPoints={rubric?.max_points || 10}
                    subject={assignment?.subject}
                    hasHandwrittenImages={selected.attachments.some((att) =>
                      isImageMime(att.mime_type, att.name)
                    )}
                    externalRubric={rubric}
                    onRubricChange={setRubric}
                    onApplySuggestion={(score, comment) => {
                      setScoreInput(String(score));
                      setCommentInput(comment);
                    }}
                  />
                  <div className="flex flex-wrap items-center gap-3">
                    <label className="text-xs font-bold text-azota-text inline-flex items-center gap-2">
                      <span>Điểm (thang 10):</span>
                      <input
                        type="number"
                        step={0.25}
                        min={0}
                        max={10}
                        value={scoreInput}
                        onChange={(e) => setScoreInput(e.target.value)}
                        placeholder="VD: 8.5"
                        className="w-24 h-9 rounded-xl bg-azota-canvas border border-azota-border px-3 text-sm text-azota-text focus:outline-none focus:border-azota-purple"
                      />
                    </label>
                  </div>
                  <textarea
                    rows={3}
                    value={commentInput}
                    onChange={(e) => setCommentInput(e.target.value)}
                    placeholder="Nhập nhận xét hoặc lời phê cho học sinh..."
                    className="w-full rounded-xl bg-azota-canvas border border-azota-border px-3 py-2 text-xs text-azota-text placeholder:text-azota-muted focus:outline-none focus:border-azota-purple"
                  />
                  {toast && (
                    <div className="rounded-lg bg-emerald-500/15 border border-emerald-500/30 px-3 py-2 text-xs text-emerald-400">
                      {toast}
                    </div>
                  )}
                  <div className="flex justify-end">
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => void handleSaveGrade()}
                      className="h-9 px-4 rounded-xl bg-azota-purple hover:bg-azota-purpleHover text-xs font-semibold text-white inline-flex items-center gap-1.5 disabled:opacity-50"
                      style={{ color: "#ffffff" }}
                    >
                      <Save className="w-3.5 h-3.5" />
                      <span>{saving ? "Đang lưu..." : "Lưu điểm chấm"}</span>
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {showRubricModal && (
        <RubricBuilderModal
          targetType="assignment"
          targetId={params.id}
          maxPoints={rubric?.max_points || 10}
          subject={assignment?.subject}
          initialRubric={rubric}
          onSaved={(saved) => setRubric(saved)}
          onClose={() => setShowRubricModal(false)}
        />
      )}
    </AppShell>
  );
}
