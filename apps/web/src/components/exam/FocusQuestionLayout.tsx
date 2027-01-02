"use client";

import { ChevronDown, ChevronLeft, ChevronRight, ChevronUp } from "lucide-react";
import React, { useState } from "react";
import type { HighlightColor, TextHighlight } from "@/lib/exam/highlightStore";
import type { AttemptAnswerMap, ExamOnlineConfig, GroupDTO, QuestionDTO } from "@/lib/types";
import { HighlightableContent } from "./HighlightableContent";
import { QuestionCard } from "./QuestionCard";
import { RichTableView } from "./RichContent";

export function FocusQuestionLayout({
  group,
  groupRoman,
  question,
  displayNumber,
  positionIdx,
  totalCount,
  examConfig,
  answer,
  isFlagged,
  eliminatedKeys,
  highlights,
  isRichPreview,
  zoom,
  onToggleFlag,
  onToggleEliminate,
  onSetMcq,
  onSetTf,
  onSetTextAns,
  onOpenFormulaModal,
  onToggleRichPreview,
  onAddHighlight,
  onUpdateHighlightNote,
  onUpdateHighlightColor,
  onRemoveHighlight,
  onPrev,
  onNext,
  canPrev,
  canNext,
}: {
  group: GroupDTO;
  groupRoman: string;
  question: QuestionDTO;
  displayNumber: number;
  positionIdx: number;
  totalCount: number;
  examConfig: ExamOnlineConfig;
  answer?: AttemptAnswerMap[string];
  isFlagged: boolean;
  eliminatedKeys: string[];
  highlights: TextHighlight[];
  isRichPreview: boolean;
  zoom: number;
  onToggleFlag: () => void;
  onToggleEliminate: (optKey: string) => void;
  onSetMcq: (choice: string) => void;
  onSetTf: (key: string, val: boolean) => void;
  onSetTextAns: (type: "short_answer" | "essay", value: string) => void;
  onOpenFormulaModal: (type: "short_answer" | "essay") => void;
  onToggleRichPreview: () => void;
  onAddHighlight: (hl: TextHighlight) => void;
  onUpdateHighlightNote: (id: string, note: string) => void;
  onUpdateHighlightColor: (id: string, color: HighlightColor) => void;
  onRemoveHighlight: (id: string) => void;
  onPrev: () => void;
  onNext: () => void;
  canPrev: boolean;
  canNext: boolean;
}) {
  const [showPassage, setShowPassage] = useState(true);
  const hasPassage = Boolean(
    (group.passage_text && group.passage_text.trim()) ||
      (group.passage_segments && group.passage_segments.length > 0) ||
      (group.passage_tables && group.passage_tables.length > 0)
  );
  const allowHighlight = examConfig.enable_highlighter !== false;

  return (
    <div
      className="flex-1 w-full max-w-3xl mx-auto px-3.5 sm:px-6 py-5 space-y-4"
      style={{ fontSize: `${zoom}%` }}
    >
      {/* Breadcrumb */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-azota-muted">
        <div className="flex items-center gap-2">
          <span className="px-2.5 py-1 rounded-full bg-blue-500/15 text-blue-700 dark:text-blue-300 font-semibold">
            Phần {groupRoman}
          </span>
          <span>
            Câu {positionIdx + 1} / {totalCount}
          </span>
        </div>
        {!examConfig.hide_group_titles && (
          <span className="truncate max-w-[360px]">{group.title}</span>
        )}
      </div>

      {/* Collapsible passage card */}
      {hasPassage && (
        <div className="rounded-xl bg-azota-card border border-azota-borderSubtle overflow-hidden shadow-sm">
          <button
            type="button"
            onClick={() => setShowPassage((v) => !v)}
            className="w-full px-4 py-3 flex items-center justify-between gap-2 text-left hover:bg-azota-pill/40 transition"
          >
            <span className="text-xs font-semibold text-azota-text">
              Đoạn văn / Ngữ liệu {examConfig.hide_group_titles ? "" : `- ${group.title}`}
            </span>
            <span className="inline-flex items-center gap-1 text-xs text-blue-700 dark:text-blue-300 shrink-0">
              {showPassage ? "Thu gọn" : "Mở xem"}
              {showPassage ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            </span>
          </button>
          {showPassage && (
            <div className="px-4 pb-4 pt-1 border-t border-azota-borderSubtle max-h-72 overflow-y-auto text-[14px] leading-relaxed text-azota-text whitespace-pre-wrap">
              <HighlightableContent
                scopeId={`g-passage-${group.id}`}
                segments={group.passage_segments}
                fallbackText={group.passage_text}
                enabled={allowHighlight}
                highlights={highlights}
                onAddHighlight={onAddHighlight}
                onUpdateHighlightNote={onUpdateHighlightNote}
                onUpdateHighlightColor={onUpdateHighlightColor}
                onRemoveHighlight={onRemoveHighlight}
              />
              {group.passage_tables?.map((t, ti) => (
                <RichTableView key={ti} table={t} />
              ))}
            </div>
          )}
        </div>
      )}

      {/* Single focused question */}
      <QuestionCard
        question={question}
        displayNumber={displayNumber}
        examConfig={examConfig}
        answer={answer}
        isActive
        isFlagged={isFlagged}
        eliminatedKeys={eliminatedKeys}
        highlights={highlights}
        isRichPreview={isRichPreview}
        onActivate={() => {}}
        onToggleFlag={onToggleFlag}
        onToggleEliminate={onToggleEliminate}
        onSetMcq={onSetMcq}
        onSetTf={onSetTf}
        onSetTextAns={onSetTextAns}
        onOpenFormulaModal={onOpenFormulaModal}
        onToggleRichPreview={onToggleRichPreview}
        onAddHighlight={onAddHighlight}
        onUpdateHighlightNote={onUpdateHighlightNote}
        onUpdateHighlightColor={onUpdateHighlightColor}
        onRemoveHighlight={onRemoveHighlight}
      />

      {/* Ergonomic Prev / Next footer */}
      <div className="grid grid-cols-2 gap-3 pt-1">
        <button
          type="button"
          disabled={!canPrev}
          onClick={onPrev}
          className="min-h-[44px] rounded-xl bg-azota-card hover:bg-azota-cardHover border border-azota-border text-sm font-semibold text-azota-text inline-flex items-center justify-center gap-2 transition disabled:opacity-40"
        >
          <ChevronLeft className="w-4 h-4" />
          Câu trước
        </button>
        <button
          type="button"
          disabled={!canNext}
          onClick={onNext}
          className="min-h-[44px] rounded-xl bg-azota-blue hover:bg-azota-blueHover text-sm font-semibold text-white inline-flex items-center justify-center gap-2 transition disabled:opacity-40"
        >
          Câu tiếp theo
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
