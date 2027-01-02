"use client";

import {
  Bold,
  Eye,
  Flag,
  Italic,
  List,
  ListOrdered,
  Sigma,
  Strikethrough,
} from "lucide-react";
import React from "react";
import type { HighlightColor, TextHighlight } from "@/lib/exam/highlightStore";
import type { AttemptAnswerMap, ExamOnlineConfig, QuestionDTO } from "@/lib/types";
import { HighlightableContent } from "./HighlightableContent";
import { RichSegments, RichTableView } from "./RichContent";

const MATH_SYMBOLS = ["π", "√", "²", "³", "±", "×", "÷", "≤", "≥", "≠", "°", "→", "α", "β", "Δ"];

export function QuestionCard({
  question: q,
  displayNumber,
  examConfig,
  answer: ans,
  isActive,
  isFlagged,
  eliminatedKeys,
  highlights,
  isRichPreview,
  groupHeader,
  onActivate,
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
}: {
  question: QuestionDTO;
  displayNumber: number;
  examConfig: ExamOnlineConfig;
  answer?: AttemptAnswerMap[string];
  isActive: boolean;
  isFlagged: boolean;
  eliminatedKeys: string[];
  highlights: TextHighlight[];
  isRichPreview: boolean;
  groupHeader?: React.ReactNode;
  onActivate: () => void;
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
}) {
  const showMathKb = examConfig.input_keyboards.includes("math_fx");
  const showRichKb = examConfig.input_keyboards.includes("rich_text");
  const allowStrike = examConfig.enable_strikethrough !== false;
  const allowHighlight = examConfig.enable_highlighter !== false;

  return (
    <article
      id={`q-card-${q.id}`}
      onClick={onActivate}
      className={`rounded-xl bg-azota-card border p-4 sm:p-5 space-y-4 scroll-mt-[132px] transition shadow-sm ${
        isActive ? "border-azota-blue/60" : "border-azota-borderSubtle"
      }`}
    >
      {groupHeader}

      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 font-bold text-azota-text text-[14px]">
            <span>Câu {displayNumber}</span>
            {q.points != null && (
              <span className="text-xs font-normal italic text-azota-muted">
                ({String(q.points).replace(".", ",")} điểm)
              </span>
            )}
            {isFlagged && (
              <span className="px-2 py-0.5 rounded-full bg-amber-400/25 text-amber-700 dark:text-amber-200 text-[11px] font-semibold">
                Đã gắn cờ
              </span>
            )}
          </div>
          <button
            type="button"
            aria-pressed={isFlagged}
            onClick={(e) => {
              e.stopPropagation();
              onToggleFlag();
            }}
            title={isFlagged ? "Bỏ đánh dấu câu này" : "Đánh dấu câu này"}
            className={`inline-flex items-center justify-center gap-1.5 h-9 px-3 rounded-lg border text-xs font-medium transition shrink-0 ${
              isFlagged
                ? "bg-amber-400/25 border-amber-400 text-amber-800 dark:text-amber-200"
                : "border-azota-borderSubtle bg-azota-pill/60 hover:bg-azota-pill text-azota-muted hover:text-azota-text"
            }`}
          >
            <Flag className="w-4 h-4" />
            <span className="hidden sm:inline">{isFlagged ? "Bỏ cờ" : "Đánh dấu"}</span>
          </button>
        </div>

        <div className="text-[14px] leading-relaxed text-azota-text">
          <HighlightableContent
            scopeId={`q-stem-${q.id}`}
            segments={q.stem_segments}
            fallbackText={q.stem_text}
            enabled={allowHighlight}
            highlights={highlights}
            onAddHighlight={onAddHighlight}
            onUpdateHighlightNote={onUpdateHighlightNote}
            onUpdateHighlightColor={onUpdateHighlightColor}
            onRemoveHighlight={onRemoveHighlight}
          />
        </div>
        {q.stem_tables?.map((tbl, ti) => (
          <RichTableView key={ti} table={tbl} />
        ))}
      </div>

      <div className="flex items-center gap-3 text-xs text-azota-muted">
        <div className="flex-1 h-px bg-azota-borderSubtle" />
        <span>
          {q.type === "mcq"
            ? "Chọn một đáp án đúng"
            : q.type === "true_false"
            ? "Chọn đúng hoặc sai"
            : "Nhập đáp án"}
        </span>
        <div className="flex-1 h-px bg-azota-borderSubtle" />
      </div>

      {q.type === "mcq" && (
        <div className="space-y-2.5">
          {q.options.map((opt, optIdx) => {
            const displayLetter = examConfig.shuffle_options
              ? String.fromCharCode(65 + optIdx)
              : opt.key;
            const selected = ans?.type === "mcq" && ans.choice === opt.key;
            const isElim = eliminatedKeys.includes(opt.key);
            return (
              <div
                key={`${opt.key}-${optIdx}`}
                onContextMenu={
                  allowStrike
                    ? (e) => {
                        e.preventDefault();
                        onToggleEliminate(opt.key);
                      }
                    : undefined
                }
                className="flex items-center gap-2 group"
              >
                <button
                  type="button"
                  onClick={() => onSetMcq(opt.key)}
                  className="flex-1 min-w-0 text-left flex items-center gap-3"
                >
                  <span
                    className={`w-10 h-10 rounded-full shrink-0 flex items-center justify-center text-xs font-bold border transition ${
                      selected
                        ? "bg-[#1D4ED8] border-[#1D4ED8]"
                        : isElim
                        ? "bg-azota-canvas border-azota-borderSubtle text-azota-muted opacity-50"
                        : "bg-azota-card border-azota-border text-azota-text group-hover:border-blue-400"
                    }`}
                    style={selected ? { color: "#ffffff" } : undefined}
                  >
                    {displayLetter}
                  </span>
                  <span
                    className={`px-4 py-2.5 rounded-lg border text-[14px] transition max-w-full ${
                      selected
                        ? "bg-blue-500/10 border-blue-400/70 text-azota-text font-medium"
                        : isElim
                        ? "bg-azota-canvas/20 border-azota-borderSubtle text-azota-muted line-through opacity-50"
                        : "bg-azota-canvas/40 border-azota-borderSubtle text-azota-text group-hover:bg-azota-cardHover"
                    }`}
                  >
                    <RichSegments segments={opt.segments} fallbackText={opt.text} />
                  </span>
                </button>
                {allowStrike && (
                  <button
                    type="button"
                    aria-pressed={isElim}
                    onClick={() => onToggleEliminate(opt.key)}
                    title={isElim ? "Bỏ gạch loại trừ" : "Gạch loại trừ đáp án (chuột phải)"}
                    className={`w-9 h-9 rounded-lg border inline-flex items-center justify-center shrink-0 transition ${
                      isElim
                        ? "bg-rose-500/15 border-rose-500/40 text-rose-600 dark:text-rose-300"
                        : "border-azota-borderSubtle text-azota-muted hover:text-azota-text hover:bg-azota-pill"
                    }`}
                  >
                    <Strikethrough className="w-4 h-4" />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}

      {q.type === "true_false" && (
        <div className="space-y-2.5">
          {q.sub_items.map((si, siIdx) => {
            const curVal = ans?.type === "true_false" ? ans.choices[si.key] : undefined;
            const tfElimKey = `tf:${si.key}`;
            const isElim = eliminatedKeys.includes(tfElimKey);
            return (
              <div
                key={`${si.key}-${siIdx}`}
                onContextMenu={
                  allowStrike
                    ? (e) => {
                        e.preventDefault();
                        onToggleEliminate(tfElimKey);
                      }
                    : undefined
                }
                className="flex flex-wrap items-center gap-2.5"
              >
                <div
                  className={`flex-1 min-w-[200px] px-4 py-2.5 rounded-lg border text-[14px] leading-snug transition ${
                    isElim
                      ? "bg-azota-canvas/20 border-azota-borderSubtle text-azota-muted line-through opacity-55"
                      : "bg-azota-canvas/40 border-azota-borderSubtle text-azota-text"
                  }`}
                >
                  <span className="font-semibold mr-1.5">{si.key})</span>
                  <RichSegments segments={si.segments} fallbackText={si.text} />
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    aria-pressed={curVal === true}
                    onClick={() => onSetTf(si.key, true)}
                    className={`min-w-[52px] h-10 px-3 rounded-full shrink-0 text-xs font-semibold border transition ${
                      curVal === true
                        ? "bg-[#EA8C16] border-[#EA8C16] font-bold"
                        : "bg-azota-card border-azota-border text-azota-text hover:border-[#EA8C16]"
                    }`}
                    style={curVal === true ? { color: "#ffffff" } : undefined}
                  >
                    Đúng
                  </button>
                  <button
                    type="button"
                    aria-pressed={curVal === false}
                    onClick={() => onSetTf(si.key, false)}
                    className={`min-w-[52px] h-10 px-3 rounded-full shrink-0 text-xs font-semibold border transition ${
                      curVal === false
                        ? "bg-[#EA8C16] border-[#EA8C16] font-bold"
                        : "bg-azota-card border-azota-border text-azota-text hover:border-[#EA8C16]"
                    }`}
                    style={curVal === false ? { color: "#ffffff" } : undefined}
                  >
                    Sai
                  </button>
                  {allowStrike && (
                    <button
                      type="button"
                      aria-pressed={isElim}
                      onClick={() => onToggleEliminate(tfElimKey)}
                      title={isElim ? "Bỏ gạch loại trừ ý này" : "Gạch loại trừ ý này"}
                      className={`w-9 h-9 rounded-lg border inline-flex items-center justify-center shrink-0 transition ${
                        isElim
                          ? "bg-rose-500/15 border-rose-500/40 text-rose-600 dark:text-rose-300"
                          : "border-azota-borderSubtle text-azota-muted hover:text-azota-text hover:bg-azota-pill"
                      }`}
                    >
                      <Strikethrough className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {(q.type === "short_answer" || q.type === "essay") && (() => {
        const currentVal =
          ans && (ans.type === "short_answer" || ans.type === "essay") ? ans.value : "";
        const appendText = (snippet: string) => {
          onSetTextAns(q.type as "short_answer" | "essay", currentVal + snippet);
        };
        return (
          <div className="space-y-2">
            {(showMathKb || showRichKb) && (
              <div className="flex flex-wrap items-center gap-1.5">
                {showRichKb && (
                  <>
                    <button
                      type="button"
                      onClick={() => appendText("**chữ đậm**")}
                      className="min-w-[36px] h-9 px-2.5 rounded-lg bg-azota-pill hover:bg-azota-cardHover border border-azota-border text-xs text-azota-text inline-flex items-center justify-center"
                      title="Chữ đậm"
                    >
                      <Bold className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => appendText("*chữ nghiêng*")}
                      className="min-w-[36px] h-9 px-2.5 rounded-lg bg-azota-pill hover:bg-azota-cardHover border border-azota-border text-xs text-azota-text inline-flex items-center justify-center"
                      title="Chữ nghiêng"
                    >
                      <Italic className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => appendText("\n- ")}
                      className="min-w-[36px] h-9 px-2.5 rounded-lg bg-azota-pill hover:bg-azota-cardHover border border-azota-border text-xs text-azota-text inline-flex items-center justify-center"
                      title="Danh sách gạch đầu dòng"
                    >
                      <List className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => appendText("\n1. ")}
                      className="min-w-[36px] h-9 px-2.5 rounded-lg bg-azota-pill hover:bg-azota-cardHover border border-azota-border text-xs text-azota-text inline-flex items-center justify-center"
                      title="Danh sách đánh số"
                    >
                      <ListOrdered className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => appendText("$x^{2}$")}
                      className="min-w-[36px] h-9 px-2.5 rounded-lg bg-azota-pill hover:bg-azota-cardHover border border-azota-border text-xs text-azota-text"
                      title="Số mũ"
                    >
                      x²
                    </button>
                    <button
                      type="button"
                      onClick={() => appendText("$x_{1}$")}
                      className="min-w-[36px] h-9 px-2.5 rounded-lg bg-azota-pill hover:bg-azota-cardHover border border-azota-border text-xs text-azota-text"
                      title="Chỉ số dưới"
                    >
                      x₁
                    </button>
                    <button
                      type="button"
                      onClick={onToggleRichPreview}
                      className={`h-9 px-3 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 ${
                        isRichPreview
                          ? "bg-azota-purple border-azota-purple text-white"
                          : "bg-azota-pill hover:bg-azota-cardHover border-azota-border text-azota-text"
                      }`}
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>Xem trước</span>
                    </button>
                  </>
                )}
                {showMathKb && (
                  <>
                    {MATH_SYMBOLS.map((sym) => (
                      <button
                        key={sym}
                        type="button"
                        onClick={() => appendText(sym)}
                        className="min-w-[36px] h-9 px-2 rounded-lg bg-azota-pill hover:bg-azota-cardHover border border-azota-border text-xs text-azota-text"
                      >
                        {sym}
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={() => onOpenFormulaModal(q.type as "short_answer" | "essay")}
                      className="h-9 px-3 rounded-lg bg-azota-purple/15 hover:bg-azota-purple/25 border border-azota-purple/40 text-xs font-medium text-purple-700 dark:text-purple-300 inline-flex items-center gap-1.5"
                    >
                      <Sigma className="w-3.5 h-3.5" />
                      <span>Công thức</span>
                    </button>
                  </>
                )}
              </div>
            )}
            <textarea
              value={currentVal}
              onChange={(e) => onSetTextAns(q.type as "short_answer" | "essay", e.target.value)}
              rows={q.type === "essay" ? 4 : 3}
              placeholder="Đáp án của bạn"
              className="w-full rounded-lg bg-azota-canvas border border-azota-borderSubtle px-3.5 py-2.5 text-[14px] text-azota-text placeholder:text-azota-muted focus:outline-none focus:border-azota-blue resize-y"
            />
            {isRichPreview && currentVal.trim() && (
              <div className="rounded-lg bg-azota-canvas/70 border border-azota-borderSubtle p-3 text-sm text-azota-text whitespace-pre-wrap">
                <RichSegments segments={[]} fallbackText={currentVal} />
              </div>
            )}
          </div>
        );
      })()}
    </article>
  );
}
