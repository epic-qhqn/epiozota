"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import React from "react";
import type { AttemptAnswerMap, QuestionDTO } from "@/lib/types";

export interface NavQuestionItem {
  q: QuestionDTO;
  labelNum: number;
  groupIdx: number;
}

function getAnswerState(q: QuestionDTO, ans?: AttemptAnswerMap[string]): "empty" | "partial" | "done" {
  if (!ans) return "empty";
  if (ans.type === "mcq") return ans.choice ? "done" : "empty";
  if (ans.type === "true_false") {
    const total = q.sub_items.length || 4;
    const filled = Object.values(ans.choices).filter((v) => v !== null && v !== undefined).length;
    if (filled === 0) return "empty";
    if (filled < total) return "partial";
    return "done";
  }
  return ans.value && ans.value.trim().length > 0 ? "done" : "empty";
}

export function ExamBottomNavigator({
  items,
  answers,
  flagged,
  activeQId,
  paletteFilter,
  answeredCount,
  totalCount,
  unansweredCount,
  onChangeFilter,
  onSelectQuestion,
  onPrev,
  onNext,
  canPrev,
  canNext,
}: {
  items: NavQuestionItem[];
  answers: AttemptAnswerMap;
  flagged: Set<string>;
  activeQId: string | null;
  paletteFilter: "all" | "unanswered" | "flagged";
  answeredCount: number;
  totalCount: number;
  unansweredCount: number;
  onChangeFilter: (f: "all" | "unanswered" | "flagged") => void;
  onSelectQuestion: (q: QuestionDTO, groupIdx: number) => void;
  onPrev: () => void;
  onNext: () => void;
  canPrev: boolean;
  canNext: boolean;
}) {
  const visible = items.filter(({ q }) => {
    if (paletteFilter === "unanswered") return getAnswerState(q, answers[q.id]) === "empty";
    if (paletteFilter === "flagged") return flagged.has(q.id);
    return true;
  });

  return (
    <div className="sticky bottom-0 z-20 bg-azota-card border-t border-azota-borderSubtle px-3 py-2 shadow-[0_-4px_16px_rgba(0,0,0,0.08)]">
      <div className="max-w-[1600px] mx-auto flex flex-wrap lg:flex-nowrap items-center gap-2">
        <div className="flex items-center gap-2 shrink-0">
          <span className="text-xs font-semibold text-azota-text whitespace-nowrap">
            {answeredCount}/{totalCount}
          </span>
          <div className="inline-flex rounded-lg bg-azota-canvas p-0.5 border border-azota-borderSubtle text-[11px]">
            {(
              [
                { id: "all", label: "Tất cả" },
                { id: "unanswered", label: `Chưa (${unansweredCount})` },
                { id: "flagged", label: `Cờ (${flagged.size})` },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => onChangeFilter(f.id)}
                className={`px-2 py-1 rounded-md font-medium transition whitespace-nowrap ${
                  paletteFilter === f.id
                    ? "bg-azota-card text-azota-text shadow-sm"
                    : "text-azota-muted hover:text-azota-text"
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex-1 min-w-[180px] overflow-x-auto">
          <div className="flex items-center gap-1.5 py-0.5">
            {visible.length === 0 ? (
              <span className="text-xs text-azota-muted px-2">Không có câu phù hợp bộ lọc</span>
            ) : (
              visible.map(({ q, labelNum, groupIdx }) => {
                const state = getAnswerState(q, answers[q.id]);
                const isFlag = flagged.has(q.id);
                const isActive = activeQId === q.id;
                let cls =
                  "bg-azota-canvas border-azota-borderSubtle text-azota-text hover:border-blue-400";
                if (isFlag) {
                  cls =
                    "bg-amber-400/25 border-amber-400 text-amber-800 dark:text-amber-200 font-semibold";
                } else if (state === "done") {
                  cls =
                    "bg-blue-500/20 border-blue-400/60 text-blue-700 dark:text-blue-200 font-semibold";
                } else if (state === "partial") {
                  cls =
                    "bg-blue-500/10 border-dashed border-amber-400/80 text-azota-text font-semibold";
                }
                if (isActive) {
                  cls += " ring-2 ring-azota-blue ring-offset-1 ring-offset-azota-card";
                }
                return (
                  <button
                    key={q.id}
                    type="button"
                    onClick={() => onSelectQuestion(q, groupIdx)}
                    className={`relative min-w-[36px] h-9 px-2 rounded-lg border text-xs shrink-0 transition ${cls}`}
                  >
                    {String(labelNum).padStart(2, "0")}
                    {isFlag && (
                      <span className="absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full bg-[#EA8C16]" />
                    )}
                  </button>
                );
              })
            )}
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0 ml-auto">
          <button
            type="button"
            disabled={!canPrev}
            onClick={onPrev}
            className="h-9 px-3 rounded-lg bg-azota-pill hover:bg-azota-cardHover border border-azota-border text-xs font-medium text-azota-text inline-flex items-center gap-1 disabled:opacity-40"
          >
            <ChevronLeft className="w-4 h-4" />
            <span className="hidden sm:inline">Trước</span>
          </button>
          <button
            type="button"
            disabled={!canNext}
            onClick={onNext}
            className="h-9 px-3 rounded-lg bg-azota-blue hover:bg-azota-blueHover text-xs font-semibold text-white inline-flex items-center gap-1 disabled:opacity-40"
          >
            <span className="hidden sm:inline">Tiếp</span>
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
