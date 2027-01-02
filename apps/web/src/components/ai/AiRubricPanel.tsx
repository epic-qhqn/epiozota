"use client";

import { Bot, CheckCircle2, ClipboardCheck, Loader2, Settings2 } from "lucide-react";
import Link from "next/link";
import React, { useEffect, useState } from "react";
import {
  computeRubricScoreFromItems,
  type AiGradingDraft,
  type AiRubricItemResult,
  type DraftTargetType,
  type RubricGradeStatus,
  type RubricRecord,
  type RubricTargetType,
} from "@/lib/ai/rubricTypes";
import { RubricBuilderModal } from "./RubricBuilderModal";

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export function AiRubricPanel({
  rubricTargetType,
  rubricTargetId,
  draftTargetType,
  draftTargetId,
  attemptId,
  questionId,
  assignmentId,
  submissionId,
  maxPoints,
  questionStem,
  subject,
  hasHandwrittenImages,
  externalRubric,
  onRubricChange,
  onApplySuggestion,
}: {
  rubricTargetType: RubricTargetType;
  rubricTargetId: string;
  draftTargetType: DraftTargetType;
  draftTargetId: string;
  attemptId?: string;
  questionId?: string;
  assignmentId?: string;
  submissionId?: string;
  maxPoints: number;
  questionStem?: string;
  subject?: string;
  hasHandwrittenImages?: boolean;
  externalRubric?: RubricRecord | null;
  onRubricChange?: (r: RubricRecord | null) => void;
  onApplySuggestion: (score: number, comment: string) => void;
}) {
  const [rubric, setRubric] = useState<RubricRecord | null>(externalRubric ?? null);
  const [draft, setDraft] = useState<AiGradingDraft | null>(null);
  const [items, setItems] = useState<AiRubricItemResult[]>([]);
  const [comment, setComment] = useState("");
  const [running, setRunning] = useState(false);
  const [showBuilder, setShowBuilder] = useState(false);
  const [error, setError] = useState("");
  const [needKey, setNeedKey] = useState(false);
  const [metaBadge, setMetaBadge] = useState("");

  useEffect(() => {
    if (externalRubric !== undefined) {
      setRubric(externalRubric);
      return;
    }
    fetch(
      `/api/rubrics?target_type=${encodeURIComponent(rubricTargetType)}&target_id=${encodeURIComponent(rubricTargetId)}`
    )
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d) setRubric(d.rubric || null);
      })
      .catch(() => {});
  }, [rubricTargetType, rubricTargetId, externalRubric]);

  useEffect(() => {
    fetch(
      `/api/ai/grade-rubric?target_type=${encodeURIComponent(draftTargetType)}&target_id=${encodeURIComponent(draftTargetId)}`,
      { cache: "no-store" }
    )
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.draft) {
          setDraft(d.draft);
          setItems(Array.isArray(d.draft.items) ? d.draft.items : []);
          setComment(d.draft.overall_comment || "");
        } else {
          setDraft(null);
          setItems([]);
          setComment("");
        }
      })
      .catch(() => {});
  }, [draftTargetType, draftTargetId]);

  const liveScore = useMemoSafeScore(items, rubric?.max_points || maxPoints);

  const runAi = async (force = false) => {
    if (!rubric || rubric.criteria.length === 0) {
      setShowBuilder(true);
      return;
    }
    setRunning(true);
    setError("");
    setNeedKey(false);
    setMetaBadge("");
    try {
      const res = await fetch("/api/ai/grade-rubric", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          target_type: draftTargetType,
          attempt_id: attemptId,
          question_id: questionId,
          assignment_id: assignmentId,
          submission_id: submissionId,
          force,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        if (data.code === "AI_KEY_REQUIRED") setNeedKey(true);
        setError(data.error || "Không chạy được AI gợi ý.");
        return;
      }
      if (data.draft) {
        setDraft(data.draft);
        setItems(Array.isArray(data.draft.items) ? data.draft.items : []);
        setComment(data.draft.overall_comment || "");
        setMetaBadge(
          `${data.model || "Gemini"}${data.cached ? " - cache (0 token)" : data.total_tokens ? ` - ${data.total_tokens} token` : ""}${
            data.vision_images_used ? ` - Vision (${data.vision_images_used} ảnh)` : ""
          }`
        );
      }
    } catch {
      setError("Lỗi kết nối khi gọi AI gợi ý.");
    } finally {
      setRunning(false);
    }
  };

  const setItemStatus = (cid: string, status: RubricGradeStatus) => {
    setItems((prev) =>
      prev.map((it) => {
        if (it.criterion_id !== cid) return it;
        const earned =
          status === "met" ? it.max_points : status === "partial" ? round2(it.max_points * 0.5) : 0;
        return { ...it, status, earned };
      })
    );
  };

  const handleApply = async () => {
    const summaryParts = items.map((it) => {
      const tag = it.status === "met" ? "[Đạt]" : it.status === "partial" ? "[1 phần]" : "[Thiếu]";
      return `${tag} ${it.label} (${it.earned}/${it.max_points}đ)`;
    });
    const combinedComment = [comment.trim(), summaryParts.join("; ")].filter(Boolean).join("\n");
    onApplySuggestion(liveScore, combinedComment);
    try {
      await fetch("/api/ai/grade-rubric", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          target_type: draftTargetType,
          target_id: draftTargetId,
          status: "accepted",
        }),
      });
    } catch {}
  };

  return (
    <div className="rounded-xl border border-blue-500/25 bg-blue-500/5 p-3.5 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-semibold text-blue-800 dark:text-blue-200">
          <Bot className="w-4 h-4 shrink-0" />
          <span>Gợi ý nháp AI - Giáo viên kiểm duyệt trước khi lưu</span>
          {hasHandwrittenImages && (
            <span className="px-2 py-0.5 rounded-full bg-purple-500/15 text-purple-700 dark:text-purple-200 text-[10px] font-semibold">
              Vision ảnh
            </span>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setShowBuilder(true)}
            className="h-9 px-3 rounded-lg bg-azota-card hover:bg-azota-cardHover border border-azota-border text-xs font-medium text-azota-text inline-flex items-center gap-1.5"
          >
            <Settings2 className="w-3.5 h-3.5" />
            <span>{rubric ? `Sửa Ba-rem (${rubric.criteria.length} ý)` : "Tạo Ba-rem"}</span>
          </button>
          <button
            type="button"
            disabled={running}
            onClick={() => void runAi(Boolean(draft))}
            className="h-9 px-3 rounded-lg bg-azota-blue hover:bg-azota-blueHover text-xs font-semibold text-white inline-flex items-center gap-1.5 disabled:opacity-50"
          >
            {running ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Bot className="w-3.5 h-3.5" />}
            <span>{running ? "Đang rà soát..." : draft ? "Chạy lại AI" : "AI gợi ý theo ba-rem"}</span>
          </button>
        </div>
      </div>

      {metaBadge && <div className="text-[11px] text-azota-muted">{metaBadge}</div>}

      {error && (
        <div className="rounded-lg bg-rose-500/15 border border-rose-500/30 px-3 py-2 text-xs text-rose-700 dark:text-rose-200 space-y-1">
          <div>{error}</div>
          {needKey && (
            <Link
              href="/account?tab=ai"
              className="inline-block underline font-semibold text-blue-700 dark:text-blue-300"
            >
              Cài đặt Gemini API Key (BYOK)
            </Link>
          )}
        </div>
      )}

      {draft?.transcribed_text && (
        <details className="rounded-lg bg-azota-card border border-azota-borderSubtle p-2.5 text-xs">
          <summary className="cursor-pointer font-semibold text-azota-text">
            Chữ viết tay AI đọc được (kiểm tra đối chiếu)
          </summary>
          <div className="mt-2 whitespace-pre-wrap text-azota-muted leading-relaxed">
            {draft.transcribed_text}
          </div>
        </details>
      )}

      {items.length > 0 && (
        <div className="space-y-2">
          {items.map((it) => (
            <div
              key={it.criterion_id}
              className="rounded-lg bg-azota-card border border-azota-borderSubtle p-2.5 space-y-1.5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs font-semibold text-azota-text">
                  {it.label}{" "}
                  <span className="font-normal text-azota-muted">
                    ({it.earned}/{it.max_points}đ)
                  </span>
                </div>
                <div className="inline-flex rounded-lg bg-azota-canvas p-0.5 border border-azota-borderSubtle text-[11px]">
                  {(
                    [
                      { id: "met" as RubricGradeStatus, label: "Đạt", activeCls: "bg-emerald-500/20 text-emerald-700 dark:text-emerald-300" },
                      { id: "partial" as RubricGradeStatus, label: "1 phần", activeCls: "bg-amber-500/20 text-amber-800 dark:text-amber-200" },
                      { id: "missing" as RubricGradeStatus, label: "Chưa đạt", activeCls: "bg-rose-500/20 text-rose-700 dark:text-rose-300" },
                    ] as const
                  ).map((st) => (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => setItemStatus(it.criterion_id, st.id)}
                      className={`px-2 py-1 rounded-md font-medium transition ${
                        it.status === st.id ? st.activeCls : "text-azota-muted hover:text-azota-text"
                      }`}
                    >
                      {st.label}
                    </button>
                  ))}
                </div>
              </div>
              {it.reason && <div className="text-[11px] text-azota-muted">{it.reason}</div>}
            </div>
          ))}

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <div className="text-xs font-semibold text-azota-text inline-flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              <span>
                Điểm gợi ý: {liveScore} / {rubric?.max_points || maxPoints}đ
              </span>
            </div>
            <button
              type="button"
              onClick={() => void handleApply()}
              className="h-9 px-3.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-xs font-semibold text-white inline-flex items-center gap-1.5"
            >
              <ClipboardCheck className="w-4 h-4" />
              Áp dụng vào ô chấm
            </button>
          </div>
        </div>
      )}

      {showBuilder && (
        <RubricBuilderModal
          targetType={rubricTargetType}
          targetId={rubricTargetId}
          maxPoints={rubric?.max_points || maxPoints}
          questionStem={questionStem}
          subject={subject}
          initialRubric={rubric}
          onSaved={(saved) => {
            setRubric(saved);
            onRubricChange?.(saved);
          }}
          onClose={() => setShowBuilder(false)}
        />
      )}
    </div>
  );
}

function useMemoSafeScore(items: AiRubricItemResult[], maxPoints: number): number {
  return computeRubricScoreFromItems(items, maxPoints);
}
