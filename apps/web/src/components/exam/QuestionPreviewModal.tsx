"use client";

import { CheckCircle2, X } from "lucide-react";
import React, { useEffect } from "react";
import { RichSegments, RichTableView } from "@/components/exam/RichContent";
import type { QuestionItemAnalysisRow } from "@/lib/exam/itemAnalysis";
import type { ContentSegment, ExamOption, ExamSubItem, RichTable } from "@/lib/types";

export interface QuestionPreviewDTO {
  id: string;
  display_number: string;
  global_index: number;
  type: string;
  cognitive_level?: string | null;
  points?: number | null;
  stem_text: string;
  stem_segments: ContentSegment[];
  stem_tables: RichTable[];
  options: ExamOption[];
  sub_items: ExamSubItem[];
  accepted_answers: string[];
  explanation_text: string;
}

export function QuestionPreviewModal({
  question,
  stat,
  onClose,
}: {
  question: QuestionPreviewDTO | null;
  stat?: QuestionItemAnalysisRow | null;
  onClose: () => void;
}) {
  useEffect(() => {
    if (!question) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [question, onClose]);

  if (!question) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-sm p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={`Xem câu ${question.display_number}`}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl max-h-[88vh] rounded-2xl bg-azota-card border border-azota-border shadow-2xl flex flex-col overflow-hidden"
      >
        <div className="px-5 py-3.5 border-b border-azota-borderSubtle flex items-center justify-between gap-3 bg-azota-tableHead">
          <div className="flex items-center gap-2 min-w-0">
            <span className="px-2.5 py-0.5 rounded-lg bg-azota-purple/15 text-azota-purple text-xs font-bold shrink-0">
              Câu {question.display_number}
            </span>
            {question.cognitive_level && (
              <span className="px-2 py-0.5 rounded-md bg-azota-pill border border-azota-border text-[11px] font-semibold text-azota-text">
                {question.cognitive_level}
              </span>
            )}
            <span className="text-xs text-azota-muted truncate">
              {question.type === "mcq"
                ? "Trắc nghiệm 1 đáp án"
                : question.type === "true_false"
                  ? "Đúng / Sai"
                  : question.type === "short_answer"
                    ? "Trả lời ngắn"
                    : "Tự luận"}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng xem câu hỏi"
            className="w-9 h-9 rounded-lg text-azota-muted hover:text-azota-text hover:bg-azota-pill inline-flex items-center justify-center transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-4 text-sm text-azota-text">
          <div className="leading-relaxed">
            <RichSegments segments={question.stem_segments} fallbackText={question.stem_text} />
          </div>
          {question.stem_tables?.map((tbl, ti) => (
            <RichTableView key={ti} table={tbl} />
          ))}

          {question.type === "mcq" && question.options?.length > 0 && (
            <div className="space-y-2">
              {question.options.map((opt) => {
                const dist = stat?.choice_distribution?.find((c) => c.key === opt.key);
                return (
                  <div
                    key={opt.key}
                    className={`rounded-xl border p-3 space-y-1.5 ${
                      opt.is_correct
                        ? "bg-emerald-500/10 border-emerald-500/40"
                        : "bg-azota-canvas border-azota-borderSubtle"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-start gap-2 min-w-0">
                        <span className="font-bold shrink-0">{opt.key}.</span>
                        <span className="min-w-0">
                          <RichSegments segments={opt.segments} fallbackText={opt.text} />
                        </span>
                      </div>
                      <div className="flex items-center gap-2 shrink-0 text-xs">
                        {dist && (
                          <span className="font-mono text-azota-muted">
                            {dist.count} HS ({dist.pct}%)
                          </span>
                        )}
                        {opt.is_correct && (
                          <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                        )}
                      </div>
                    </div>
                    {dist && stat && stat.total_attempts > 0 && (
                      <div className="h-1.5 rounded-full bg-azota-pill overflow-hidden">
                        <div
                          className={`h-full rounded-full ${
                            opt.is_correct ? "bg-emerald-500" : "bg-amber-500"
                          }`}
                          style={{ width: `${dist.pct}%` }}
                        />
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {question.type === "true_false" && question.sub_items?.length > 0 && (
            <div className="space-y-2">
              {question.sub_items.map((si) => (
                <div
                  key={si.key}
                  className="rounded-xl bg-azota-canvas border border-azota-borderSubtle px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs sm:text-sm"
                >
                  <div>
                    <strong className="mr-1.5">{si.key})</strong>
                    <RichSegments segments={si.segments} fallbackText={si.text} />
                  </div>
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-xs font-semibold shrink-0 ${
                      si.answer === true
                        ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                        : si.answer === false
                          ? "bg-rose-500/15 text-rose-700 dark:text-rose-300"
                          : "bg-azota-pill text-azota-muted"
                    }`}
                  >
                    {si.answer === true ? "Đúng" : si.answer === false ? "Sai" : "Chưa rõ"}
                  </span>
                </div>
              ))}
            </div>
          )}

          {question.type === "short_answer" && question.accepted_answers?.length > 0 && (
            <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/30 p-3 text-xs">
              <div className="font-semibold text-emerald-700 dark:text-emerald-300 mb-0.5">
                Đáp án chấp nhận
              </div>
              <div className="font-mono font-bold text-azota-text">
                {question.accepted_answers.join(" | ")}
              </div>
            </div>
          )}

          {question.explanation_text && (
            <div className="rounded-xl bg-blue-500/10 border border-blue-500/25 p-3 text-xs leading-relaxed">
              <strong className="text-blue-700 dark:text-blue-300">Lời giải: </strong>
              <span className="text-azota-text whitespace-pre-wrap">{question.explanation_text}</span>
            </div>
          )}

          {stat && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2 border-t border-azota-borderSubtle text-center text-xs">
              <div className="rounded-xl bg-azota-surfaceSubtle p-2.5">
                <div className="text-azota-muted text-[11px]">Tỉ lệ đúng</div>
                <div className="text-base font-bold text-emerald-700 dark:text-emerald-300">
                  {stat.correct_rate}%
                </div>
              </div>
              <div className="rounded-xl bg-azota-surfaceSubtle p-2.5">
                <div className="text-azota-muted text-[11px]">Đúng / Sai</div>
                <div className="text-base font-bold text-azota-text">
                  {stat.correct_count} / {stat.wrong_count}
                </div>
              </div>
              <div className="rounded-xl bg-azota-surfaceSubtle p-2.5">
                <div className="text-azota-muted text-[11px]">Chưa làm</div>
                <div className="text-base font-bold text-azota-text">{stat.unanswered_count}</div>
              </div>
              <div className="rounded-xl bg-azota-surfaceSubtle p-2.5">
                <div className="text-azota-muted text-[11px]">Phân cách (D)</div>
                <div className="text-base font-bold text-azota-purple">
                  {stat.discrimination_index === null ? "-" : stat.discrimination_index}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
