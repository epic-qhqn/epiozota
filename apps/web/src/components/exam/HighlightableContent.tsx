"use client";

import React, { useMemo, useRef, useState } from "react";
import {
  normalizeRange,
  type HighlightColor,
  type TextHighlight,
} from "@/lib/exam/highlightStore";
import type { ContentSegment } from "@/lib/types";
import { HighlightToolbar } from "./HighlightToolbar";
import { RichSegments } from "./RichContent";

interface ToolbarState {
  mode: "create" | "edit";
  rect: { top: number; left: number; bottom: number; width: number };
  start?: number;
  end?: number;
  quote?: string;
  existing?: TextHighlight;
}

function getOffsetFromNode(
  container: HTMLElement,
  targetNode: Node,
  targetOffset: number
): number | null {
  const el = targetNode.nodeType === Node.ELEMENT_NODE
    ? (targetNode as HTMLElement)
    : targetNode.parentElement;
  if (!el || !container.contains(el)) return null;
  // Never calculate highlight offsets inside KaTeX / images / skipped nodes
  if (el.closest("[data-hl-skip='1']") || el.closest(".katex")) return null;

  const textHost = el.closest("[data-hl-text='1']") as HTMLElement | null;
  if (!textHost || !container.contains(textHost)) return null;

  const baseStart = Number(textHost.getAttribute("data-hl-start") || "0");
  if (!Number.isFinite(baseStart)) return null;

  try {
    const r = document.createRange();
    r.selectNodeContents(textHost);
    r.setEnd(targetNode, targetOffset);
    return baseStart + r.toString().length;
  } catch {
    return null;
  }
}

function getMaxPlainTextLength(container: HTMLElement): number {
  let maxEnd = 0;
  const nodes = container.querySelectorAll("[data-hl-text='1']");
  nodes.forEach((n) => {
    const start = Number(n.getAttribute("data-hl-start") || "0");
    const len = (n.textContent || "").length;
    if (Number.isFinite(start)) {
      maxEnd = Math.max(maxEnd, start + len);
    }
  });
  return maxEnd;
}

export function HighlightableContent({
  scopeId,
  segments,
  fallbackText,
  enabled,
  highlights,
  className = "",
  onAddHighlight,
  onUpdateHighlightNote,
  onUpdateHighlightColor,
  onRemoveHighlight,
}: {
  scopeId: string;
  segments?: ContentSegment[];
  fallbackText?: string;
  enabled: boolean;
  highlights: TextHighlight[];
  className?: string;
  onAddHighlight: (hl: TextHighlight) => void;
  onUpdateHighlightNote: (id: string, note: string) => void;
  onUpdateHighlightColor: (id: string, color: HighlightColor) => void;
  onRemoveHighlight: (id: string) => void;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [toolbar, setToolbar] = useState<ToolbarState | null>(null);

  const scopeHighlights = useMemo(
    () => (enabled ? highlights.filter((h) => h.scopeId === scopeId) : []),
    [enabled, highlights, scopeId]
  );

  const handleSelectionEnd = () => {
    if (!enabled || !containerRef.current) return;
    const sel = window.getSelection();
    if (!sel || sel.isCollapsed || sel.rangeCount === 0) return;

    const range = sel.getRangeAt(0);
    const quote = range.toString().trim();
    if (!quote) return;

    const startOff = getOffsetFromNode(
      containerRef.current,
      range.startContainer,
      range.startOffset
    );
    const endOff = getOffsetFromNode(
      containerRef.current,
      range.endContainer,
      range.endOffset
    );
    if (startOff === null || endOff === null) return;

    const maxLen = getMaxPlainTextLength(containerRef.current);
    const norm = normalizeRange(startOff, endOff, maxLen);
    if (!norm) return;

    const rect = range.getBoundingClientRect();
    setToolbar({
      mode: "create",
      rect: {
        top: rect.top,
        left: rect.left,
        bottom: rect.bottom,
        width: rect.width,
      },
      start: norm.start,
      end: norm.end,
      quote: quote.slice(0, 300),
    });
  };

  const handleHighlightClick = (hl: TextHighlight, anchorEl: HTMLElement) => {
    if (!enabled) return;
    const rect = anchorEl.getBoundingClientRect();
    setToolbar({
      mode: "edit",
      rect: {
        top: rect.top,
        left: rect.left,
        bottom: rect.bottom,
        width: rect.width,
      },
      existing: hl,
    });
  };

  return (
    <div
      ref={containerRef}
      onMouseUp={enabled ? handleSelectionEnd : undefined}
      onTouchEnd={enabled ? handleSelectionEnd : undefined}
      className={`relative ${className}`}
    >
      <RichSegments
        segments={segments}
        fallbackText={fallbackText}
        highlights={scopeHighlights}
        onHighlightClick={enabled ? handleHighlightClick : undefined}
      />

      {toolbar && toolbar.mode === "create" && (
        <HighlightToolbar
          mode="create"
          rect={toolbar.rect}
          onPickColor={(color, note) => {
            if (toolbar.start === undefined || toolbar.end === undefined) return;
            const id = `hl-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
            onAddHighlight({
              id,
              scopeId,
              start: toolbar.start,
              end: toolbar.end,
              color,
              note: note?.trim() || undefined,
              quote: toolbar.quote || "",
              createdAt: Date.now(),
            });
            window.getSelection()?.removeAllRanges();
            setToolbar(null);
          }}
          onClose={() => setToolbar(null)}
        />
      )}

      {toolbar && toolbar.mode === "edit" && toolbar.existing && (
        <HighlightToolbar
          mode="edit"
          rect={toolbar.rect}
          existing={toolbar.existing}
          onPickColor={(color) => {
            if (!toolbar.existing) return;
            onUpdateHighlightColor(toolbar.existing.id, color);
            setToolbar((prev) =>
              prev && prev.existing
                ? { ...prev, existing: { ...prev.existing, color } }
                : prev
            );
          }}
          onSaveNote={(note) => {
            if (!toolbar.existing) return;
            onUpdateHighlightNote(toolbar.existing.id, note);
            setToolbar(null);
          }}
          onRemove={() => {
            if (!toolbar.existing) return;
            onRemoveHighlight(toolbar.existing.id);
            setToolbar(null);
          }}
          onClose={() => setToolbar(null)}
        />
      )}
    </div>
  );
}
