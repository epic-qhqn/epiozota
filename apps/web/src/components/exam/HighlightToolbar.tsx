"use client";

import { StickyNote, Trash2, X } from "lucide-react";
import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  HIGHLIGHT_COLORS,
  HIGHLIGHT_COLOR_LIST,
  type HighlightColor,
  type TextHighlight,
} from "@/lib/exam/highlightStore";

export function HighlightToolbar({
  mode,
  rect,
  initialColor = "yellow",
  initialNote = "",
  existing,
  onPickColor,
  onSaveNote,
  onRemove,
  onClose,
}: {
  mode: "create" | "edit";
  rect: { top: number; left: number; bottom: number; width: number };
  initialColor?: HighlightColor;
  initialNote?: string;
  existing?: TextHighlight;
  onPickColor: (color: HighlightColor, note?: string) => void;
  onSaveNote?: (note: string) => void;
  onRemove?: () => void;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [selectedColor, setSelectedColor] = useState<HighlightColor>(
    existing?.color || initialColor
  );
  const [showNote, setShowNote] = useState(mode === "edit");
  const [noteText, setNoteText] = useState(existing?.note ?? initialNote);
  const [pos, setPos] = useState<{ top: number; left: number }>({
    top: Math.max(8, rect.top - 52),
    left: Math.max(8, rect.left + rect.width / 2 - 120),
  });

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const box = el.getBoundingClientRect();
    let top = rect.top - box.height - 10;
    if (top < 8) {
      top = Math.min(vh - box.height - 8, rect.bottom + 10);
    }
    let left = rect.left + rect.width / 2 - box.width / 2;
    left = Math.max(8, Math.min(vw - box.width - 8, left));
    setPos({ top, left });
  }, [rect, showNote]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        onClose();
      }
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onDown);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("mousedown", onDown);
    };
  }, [onClose]);

  return (
    <div
      ref={ref}
      role="dialog"
      aria-label={mode === "create" ? "Công cụ tô sáng" : "Chỉnh sửa tô sáng"}
      style={{ top: pos.top, left: pos.left }}
      onMouseDown={(e) => e.stopPropagation()}
      onMouseUp={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
      className="fixed z-50 rounded-xl bg-azota-card border border-azota-border shadow-2xl p-2 space-y-2 w-[260px]"
    >
      <div className="flex items-center justify-between gap-1.5">
        <div className="flex items-center gap-1.5">
          {HIGHLIGHT_COLOR_LIST.map((c) => {
            const meta = HIGHLIGHT_COLORS[c];
            const isSel = selectedColor === c;
            return (
              <button
                key={c}
                type="button"
                aria-label={`Tô màu ${meta.label}`}
                title={`Màu ${meta.label}`}
                onClick={() => {
                  setSelectedColor(c);
                  if (mode === "edit") {
                    onPickColor(c);
                  } else if (!showNote) {
                    onPickColor(c);
                  }
                }}
                className={`w-9 h-9 rounded-lg border border-black/15 dark:border-white/20 transition ${meta.swatchClass} ${
                  isSel ? `ring-2 ring-offset-1 ring-offset-azota-card ${meta.ringClass}` : "opacity-85 hover:opacity-100"
                }`}
              />
            );
          })}
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            aria-label="Ghi chú"
            title="Thêm / sửa ghi chú"
            onClick={() => setShowNote((v) => !v)}
            className={`w-9 h-9 rounded-lg border inline-flex items-center justify-center transition ${
              showNote
                ? "bg-azota-blue/15 border-azota-blue text-blue-700 dark:text-blue-300"
                : "bg-azota-pill border-azota-border text-azota-muted hover:text-azota-text"
            }`}
          >
            <StickyNote className="w-4 h-4" />
          </button>
          {mode === "edit" && onRemove && (
            <button
              type="button"
              aria-label="Xóa highlight"
              title="Xóa highlight"
              onClick={onRemove}
              className="w-9 h-9 rounded-lg border border-rose-500/30 bg-rose-500/10 text-rose-600 dark:text-rose-300 hover:bg-rose-500/20 inline-flex items-center justify-center transition"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {showNote && (
        <div className="space-y-2 pt-1 border-t border-azota-borderSubtle">
          <textarea
            autoFocus
            rows={2}
            value={noteText}
            onChange={(e) => setNoteText(e.target.value)}
            placeholder="Nhập ghi chú cho đoạn đã tô..."
            className="w-full rounded-lg bg-azota-canvas border border-azota-border px-2.5 py-1.5 text-xs text-azota-text placeholder:text-azota-muted focus:outline-none focus:border-azota-blue resize-none"
          />
          <div className="flex items-center justify-end gap-1.5">
            <button
              type="button"
              onClick={onClose}
              className="h-8 px-2.5 rounded-lg bg-azota-pill hover:bg-azota-cardHover border border-azota-border text-xs text-azota-text inline-flex items-center gap-1"
            >
              <X className="w-3.5 h-3.5" />
              Đóng
            </button>
            <button
              type="button"
              onClick={() => {
                if (mode === "edit") {
                  onSaveNote?.(noteText);
                } else {
                  onPickColor(selectedColor, noteText);
                }
              }}
              className="h-8 px-3 rounded-lg bg-azota-blue hover:bg-azota-blueHover text-xs font-semibold text-white"
            >
              Lưu
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
