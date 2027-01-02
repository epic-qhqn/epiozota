"use client";

import katex from "katex";
import React from "react";
import {
  HIGHLIGHT_COLORS,
  sliceTextWithHighlights,
  type TextHighlight,
} from "@/lib/exam/highlightStore";
import type { ContentSegment, RichTable } from "@/lib/types";
import { ListeningAudioPlayer } from "./ListeningAudioPlayer";

function renderLatex(tex: string): string {
  try {
    return katex.renderToString(tex, {
      throwOnError: false,
      displayMode: false,
      strict: false,
    });
  } catch {
    return tex;
  }
}

function renderHighlightedText(
  rawText: string,
  baseOffset: number,
  highlights?: TextHighlight[],
  onHighlightClick?: (hl: TextHighlight, anchorEl: HTMLElement) => void
): React.ReactNode {
  if (!highlights || highlights.length === 0) return rawText;
  const parts = sliceTextWithHighlights(rawText, baseOffset, highlights);
  if (parts.length === 1 && !parts[0].highlight) return rawText;
  return parts.map((p, pIdx) => {
    if (!p.highlight) return <React.Fragment key={pIdx}>{p.text}</React.Fragment>;
    const hl = p.highlight;
    const colorMeta = HIGHLIGHT_COLORS[hl.color];
    return (
      <mark
        key={`${hl.id}-${pIdx}`}
        data-hl-id={hl.id}
        title={hl.note ? `Ghi chú: ${hl.note}` : "Bấm để sửa hoặc xóa highlight"}
        onClick={(e) => {
          e.stopPropagation();
          onHighlightClick?.(hl, e.currentTarget);
        }}
        className={`rounded-sm px-0.5 cursor-pointer transition hover:brightness-95 ${colorMeta.bgClass} ${
          hl.note ? "underline decoration-dotted decoration-2 underline-offset-4" : ""
        }`}
      >
        {p.text}
      </mark>
    );
  });
}

export function RichSegments({
  segments,
  fallbackText,
  className = "",
  highlights,
  onHighlightClick,
}: {
  segments?: ContentSegment[];
  fallbackText?: string;
  className?: string;
  highlights?: TextHighlight[];
  onHighlightClick?: (hl: TextHighlight, anchorEl: HTMLElement) => void;
}) {
  if (!segments || segments.length === 0) {
    if (!fallbackText) return null;
    if (!highlights || highlights.length === 0) {
      return (
        <span data-hl-text="1" data-hl-start={0} className={`whitespace-pre-wrap ${className}`}>
          {fallbackText}
        </span>
      );
    }
    return (
      <span data-hl-text="1" data-hl-start={0} className={`whitespace-pre-wrap ${className}`}>
        {renderHighlightedText(fallbackText, 0, highlights, onHighlightClick)}
      </span>
    );
  }

  let runningOffset = 0;

  return (
    <span className={className}>
      {segments.map((seg, idx) => {
        if (seg.kind === "br") {
          return <br key={idx} data-hl-skip="1" />;
        }
        if (seg.kind === "tab") {
          return <span key={idx} data-hl-skip="1" className="inline-block w-4" />;
        }
        if (seg.kind === "math") {
          const html = renderLatex(seg.latex || seg.text || "");
          return (
            <span
              key={idx}
              data-hl-skip="1"
              className="mx-0.5 inline-block align-middle"
              dangerouslySetInnerHTML={{ __html: html }}
            />
          );
        }
        if (seg.kind === "audio") {
          return (
            <div key={idx} data-hl-skip="1" className="my-2.5">
              <ListeningAudioPlayer
                audioId={seg.audio_id || `aud_${idx}`}
                src={seg.audio_url || undefined}
                maxPlaysOverride={seg.audio_max_plays}
                title={seg.audio_title}
              />
            </div>
          );
        }
        if (seg.kind === "image") {
          const url = seg.image_url || "";
          const isLegacy = /\.wmf$|\.emf$/i.test(url);
          if (!url) {
            return (
              <span
                key={idx}
                data-hl-skip="1"
                className="inline-flex items-center px-2 py-0.5 mx-1 rounded bg-amber-500/15 border border-amber-500/30 text-amber-700 dark:text-amber-300 text-xs"
              >
                {seg.ole_prog_id ? `Công thức (${seg.ole_prog_id})` : "Hình ảnh"}
              </span>
            );
          }
          if (isLegacy) {
            return (
              <span
                key={idx}
                data-hl-skip="1"
                className="inline-flex items-center gap-1.5 px-2 py-0.5 mx-1 rounded bg-amber-500/15 border border-amber-500/30 text-amber-700 dark:text-amber-300 text-xs"
                title="Định dạng WMF/EMF cũ từ MathType/ChemDraw - trình duyệt không hiển thị trực tiếp được."
              >
                <span>[{seg.ole_prog_id || "WMF/EMF"}]</span>
                <a
                  href={url}
                  target="_blank"
                  rel="noreferrer"
                  className="underline hover:text-amber-600 dark:hover:text-amber-200"
                >
                  tải ảnh
                </a>
              </span>
            );
          }
          return (
            <img
              key={idx}
              data-hl-skip="1"
              src={url}
              alt="Minh họa đề thi"
              className="my-2 max-w-full max-h-[380px] rounded bg-white p-1.5 object-contain inline-block align-middle"
            />
          );
        }

        // Text segment
        const rawText = seg.text || "";
        const segStart = runningOffset;
        runningOffset += rawText.length;

        let node: React.ReactNode = renderHighlightedText(
          rawText,
          segStart,
          highlights,
          onHighlightClick
        );
        if (seg.superscript) node = <sup>{node}</sup>;
        if (seg.subscript) node = <sub>{node}</sub>;
        const classes = [
          seg.bold ? "font-semibold" : "",
          seg.italic ? "italic" : "",
          seg.underline ? "underline underline-offset-2" : "",
        ]
          .filter(Boolean)
          .join(" ");

        return (
          <span
            key={idx}
            data-hl-text="1"
            data-hl-start={segStart}
            className={classes || undefined}
          >
            {node}
          </span>
        );
      })}
    </span>
  );
}

export function RichTableView({ table }: { table: RichTable }) {
  if (!table?.rows?.length) return null;
  return (
    <div className="my-3 overflow-x-auto rounded-lg border border-azota-border">
      <table className="w-full border-collapse text-sm">
        <tbody>
          {table.rows.map((row, rIdx) => (
            <tr
              key={rIdx}
              className={rIdx === 0 ? "bg-azota-pill/80 font-medium" : "bg-azota-canvas/40"}
            >
              {row.map((cell, cIdx) => (
                <td
                  key={cIdx}
                  colSpan={cell.colspan || 1}
                  rowSpan={cell.rowspan || 1}
                  className="border border-azota-borderSubtle px-3 py-2 align-top text-azota-text"
                >
                  <RichSegments segments={cell.segments} fallbackText={cell.text} />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
