"use client";

import { BookOpen, GripVertical, LayoutList } from "lucide-react";
import React, { useEffect, useRef, useState } from "react";
import type { HighlightColor, TextHighlight } from "@/lib/exam/highlightStore";
import type { AttemptAnswerMap, ExamOnlineConfig, GroupDTO, QuestionDTO } from "@/lib/types";
import { HighlightableContent } from "./HighlightableContent";
import { QuestionCard } from "./QuestionCard";
import { RichTableView } from "./RichContent";

export interface GroupMetaEntry {
  group: GroupDTO;
  index: number;
  roman: string;
  rangeLabel: string;
  numbers: number[];
  firstQuestionId: string | null;
}

const SPLIT_STORAGE_KEY = "epio_ielts_split_pct";

function isAnsweredSimple(q: QuestionDTO, ans?: AttemptAnswerMap[string]): boolean {
  if (!ans) return false;
  if (ans.type === "mcq") return Boolean(ans.choice);
  if (ans.type === "true_false") {
    return Object.values(ans.choices).some((v) => v !== null && v !== undefined);
  }
  return Boolean(ans.value && ans.value.trim().length > 0);
}

export function IeltsSplitLayout({
  groupMeta,
  activeGroupIdx,
  onSelectGroup,
  examConfig,
  answers,
  flagged,
  eliminated,
  highlights,
  activeQId,
  richPreviewIds,
  zoom,
  onActivateQ,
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
  onSwitchToClassic,
}: {
  groupMeta: GroupMetaEntry[];
  activeGroupIdx: number;
  onSelectGroup: (idx: number) => void;
  examConfig: ExamOnlineConfig;
  answers: AttemptAnswerMap;
  flagged: Set<string>;
  eliminated: Record<string, string[]>;
  highlights: TextHighlight[];
  activeQId: string | null;
  richPreviewIds: Set<string>;
  zoom: number;
  onActivateQ: (qid: string) => void;
  onToggleFlag: (qid: string) => void;
  onToggleEliminate: (qid: string, optKey: string) => void;
  onSetMcq: (qid: string, choice: string) => void;
  onSetTf: (qid: string, key: string, val: boolean) => void;
  onSetTextAns: (qid: string, type: "short_answer" | "essay", value: string) => void;
  onOpenFormulaModal: (target: { id: string; type: "short_answer" | "essay" }) => void;
  onToggleRichPreview: (qid: string) => void;
  onAddHighlight: (hl: TextHighlight) => void;
  onUpdateHighlightNote: (id: string, note: string) => void;
  onUpdateHighlightColor: (id: string, color: HighlightColor) => void;
  onRemoveHighlight: (id: string) => void;
  onSwitchToClassic?: () => void;
}) {
  const [leftPct, setLeftPct] = useState(50);
  const [dragging, setDragging] = useState(false);
  const [mobilePane, setMobilePane] = useState<"passage" | "questions">("questions");
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    try {
      const saved = Number(localStorage.getItem(SPLIT_STORAGE_KEY));
      if (Number.isFinite(saved) && saved >= 30 && saved <= 70) {
        setLeftPct(saved);
      }
    } catch {}
  }, []);

  useEffect(() => {
    if (!dragging) return;
    const onMove = (e: PointerEvent) => {
      const box = containerRef.current?.getBoundingClientRect();
      if (!box || box.width <= 0) return;
      const pct = ((e.clientX - box.left) / box.width) * 100;
      const clamped = Math.max(30, Math.min(70, Math.round(pct)));
      setLeftPct(clamped);
    };
    const onUp = () => {
      setDragging(false);
      try {
        localStorage.setItem(SPLIT_STORAGE_KEY, String(leftPct));
      } catch {}
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
  }, [dragging, leftPct]);

  const activeGm = groupMeta[activeGroupIdx] || groupMeta[0];
  if (!activeGm) return null;

  const { group: g, numbers } = activeGm;
  const hasPassage = Boolean(
    (g.passage_text && g.passage_text.trim()) ||
      (g.passage_segments && g.passage_segments.length > 0) ||
      (g.passage_tables && g.passage_tables.length > 0)
  );
  const allowHighlight = examConfig.enable_highlighter !== false;

  return (
    <div className="flex-1 flex flex-col min-h-0">
      {/* Group / Part tabs */}
      <div className="bg-azota-card/70 border-b border-azota-borderSubtle px-3 sm:px-4 py-2 overflow-x-auto">
        <div className="max-w-[1600px] mx-auto flex items-center gap-2">
          {groupMeta.map((gm) => {
            const active = gm.index === activeGm.index;
            const done = gm.group.questions.filter((q) => isAnsweredSimple(q, answers[q.id])).length;
            return (
              <button
                key={gm.group.id}
                type="button"
                onClick={() => onSelectGroup(gm.index)}
                className={`h-9 px-3.5 rounded-lg border text-xs font-semibold inline-flex items-center gap-2 shrink-0 transition ${
                  active
                    ? "bg-azota-blue/15 border-azota-blue text-blue-700 dark:text-blue-200"
                    : "bg-azota-canvas border-azota-borderSubtle text-azota-muted hover:text-azota-text hover:border-azota-border"
                }`}
              >
                <span>Phần {gm.roman}</span>
                <span className="font-normal opacity-80">{gm.rangeLabel}</span>
                <span className="px-1.5 py-0.5 rounded bg-azota-card text-[10px] font-mono">
                  {done}/{gm.group.questions.length}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Mobile 2-tab switcher */}
      <div className="lg:hidden sticky top-[58px] z-20 bg-azota-card border-b border-azota-borderSubtle p-2 grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => setMobilePane("passage")}
          className={`h-10 rounded-lg text-xs font-semibold border transition ${
            mobilePane === "passage"
              ? "bg-azota-blue text-white border-azota-blue"
              : "bg-azota-canvas text-azota-text border-azota-borderSubtle"
          }`}
        >
          Đoạn văn / Đề bài
        </button>
        <button
          type="button"
          onClick={() => setMobilePane("questions")}
          className={`h-10 rounded-lg text-xs font-semibold border transition ${
            mobilePane === "questions"
              ? "bg-azota-blue text-white border-azota-blue"
              : "bg-azota-canvas text-azota-text border-azota-borderSubtle"
          }`}
        >
          Câu hỏi ({g.questions.length})
        </button>
      </div>

      {/* Split panes */}
      <div
        ref={containerRef}
        className={`flex-1 max-w-[1600px] w-full mx-auto px-3 sm:px-4 py-4 flex flex-col lg:flex-row gap-3 lg:gap-0 min-h-0 ${
          dragging ? "select-none cursor-col-resize" : ""
        }`}
        style={{ fontSize: `${zoom}%` }}
      >
        {/* Left: Passage / Reading pane */}
        <section
          aria-label="Đoạn văn và yêu cầu"
          style={{ width: undefined }}
          className={`${
            mobilePane === "passage" ? "block" : "hidden"
          } lg:block lg:shrink-0 lg:pr-2 lg:h-[calc(100vh-190px)] lg:overflow-y-auto min-w-0`}
        >
          <style jsx>{`
            @media (min-width: 1024px) {
              section[aria-label="Đoạn văn và yêu cầu"] {
                width: ${leftPct}%;
              }
            }
          `}</style>
          <div className="rounded-xl bg-azota-card border border-azota-borderSubtle p-4 sm:p-5 space-y-3 shadow-sm">
            {!examConfig.hide_group_titles && (
              <div className="space-y-1 border-b border-azota-borderSubtle pb-3">
                <div className="flex items-center gap-2 text-xs font-semibold text-blue-700 dark:text-blue-300">
                  <BookOpen className="w-4 h-4" />
                  <span>Phần {activeGm.roman} - {activeGm.rangeLabel}</span>
                </div>
                <h2 className="font-bold text-[15px] text-azota-text">{g.title}</h2>
                {g.subtitle && (
                  <p className="text-[13px] italic text-azota-muted">{g.subtitle}</p>
                )}
              </div>
            )}

            {hasPassage ? (
              <div className="text-[14px] leading-relaxed text-azota-text whitespace-pre-wrap">
                <HighlightableContent
                  scopeId={`g-passage-${g.id}`}
                  segments={g.passage_segments}
                  fallbackText={g.passage_text}
                  enabled={allowHighlight}
                  highlights={highlights}
                  onAddHighlight={onAddHighlight}
                  onUpdateHighlightNote={onUpdateHighlightNote}
                  onUpdateHighlightColor={onUpdateHighlightColor}
                  onRemoveHighlight={onRemoveHighlight}
                />
                {g.passage_tables?.map((t, ti) => (
                  <RichTableView key={ti} table={t} />
                ))}
              </div>
            ) : (
              <div className="rounded-lg bg-azota-canvas/70 border border-azota-borderSubtle p-4 space-y-3 text-sm text-azota-muted">
                <p>
                  Phần này gồm <strong className="text-azota-text">{g.questions.length} câu hỏi</strong> ({activeGm.rangeLabel}) và không có đoạn văn đọc hiểu riêng.
                </p>
                {examConfig.allow_student_layout_switch && onSwitchToClassic && (
                  <button
                    type="button"
                    onClick={onSwitchToClassic}
                    className="h-9 px-3 rounded-lg bg-azota-pill hover:bg-azota-cardHover border border-azota-border text-xs font-medium text-azota-text inline-flex items-center gap-1.5"
                  >
                    <LayoutList className="w-4 h-4" />
                    Chuyển về giao diện Cổ điển
                  </button>
                )}
              </div>
            )}
          </div>
        </section>

        {/* Resizable separator (desktop only) */}
        <div
          role="separator"
          aria-orientation="vertical"
          aria-label="Kéo để thay đổi độ rộng khung đề đọc và câu hỏi"
          aria-valuemin={30}
          aria-valuemax={70}
          aria-valuenow={leftPct}
          tabIndex={0}
          onPointerDown={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onKeyDown={(e) => {
            if (e.key === "ArrowLeft") {
              e.preventDefault();
              setLeftPct((p) => {
                const next = Math.max(30, p - 2);
                try { localStorage.setItem(SPLIT_STORAGE_KEY, String(next)); } catch {}
                return next;
              });
            } else if (e.key === "ArrowRight") {
              e.preventDefault();
              setLeftPct((p) => {
                const next = Math.min(70, p + 2);
                try { localStorage.setItem(SPLIT_STORAGE_KEY, String(next)); } catch {}
                return next;
              });
            }
          }}
          className="hidden lg:flex w-3 shrink-0 items-center justify-center cursor-col-resize group focus:outline-none focus-visible:ring-2 focus-visible:ring-azota-blue rounded"
          title="Kéo hoặc dùng phím mũi tên trái/phải để chỉnh độ rộng"
        >
          <div className="w-1 h-16 rounded-full bg-azota-border group-hover:bg-azota-blue transition flex items-center justify-center">
            <GripVertical className="w-3.5 h-3.5 text-azota-muted opacity-0 group-hover:opacity-100" />
          </div>
        </div>

        {/* Right: Questions pane */}
        <section
          aria-label="Danh sách câu hỏi"
          className={`${
            mobilePane === "questions" ? "block" : "hidden"
          } lg:block lg:flex-1 lg:pl-2 lg:h-[calc(100vh-190px)] lg:overflow-y-auto space-y-4 min-w-0`}
        >
          {g.questions.map((q, qIdx) => (
            <QuestionCard
              key={q.id}
              question={q}
              displayNumber={numbers[qIdx]}
              examConfig={examConfig}
              answer={answers[q.id]}
              isActive={activeQId === q.id}
              isFlagged={flagged.has(q.id)}
              eliminatedKeys={eliminated[q.id] || []}
              highlights={highlights}
              isRichPreview={richPreviewIds.has(q.id)}
              onActivate={() => onActivateQ(q.id)}
              onToggleFlag={() => onToggleFlag(q.id)}
              onToggleEliminate={(optKey) => onToggleEliminate(q.id, optKey)}
              onSetMcq={(choice) => onSetMcq(q.id, choice)}
              onSetTf={(key, val) => onSetTf(q.id, key, val)}
              onSetTextAns={(type, value) => onSetTextAns(q.id, type, value)}
              onOpenFormulaModal={(type) => onOpenFormulaModal({ id: q.id, type })}
              onToggleRichPreview={() => onToggleRichPreview(q.id)}
              onAddHighlight={onAddHighlight}
              onUpdateHighlightNote={onUpdateHighlightNote}
              onUpdateHighlightColor={onUpdateHighlightColor}
              onRemoveHighlight={onRemoveHighlight}
            />
          ))}
        </section>
      </div>
    </div>
  );
}
