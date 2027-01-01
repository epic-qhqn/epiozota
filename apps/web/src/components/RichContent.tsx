"use client";

import katex from "katex";
import React from "react";
import type { ContentSegment, RichTable } from "@/lib/types";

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

export function RichSegments({
  segments,
  fallbackText,
  className = "",
}: {
  segments?: ContentSegment[];
  fallbackText?: string;
  className?: string;
}) {
  if (!segments || segments.length === 0) {
    if (!fallbackText) return null;
    return <span className={`whitespace-pre-wrap ${className}`}>{fallbackText}</span>;
  }

  return (
    <span className={className}>
      {segments.map((seg, idx) => {
        if (seg.kind === "br") {
          return <br key={idx} />;
        }
        if (seg.kind === "tab") {
          return <span key={idx} className="inline-block w-4" />;
        }
        if (seg.kind === "math") {
          const html = renderLatex(seg.latex || seg.text || "");
          return (
            <span
              key={idx}
              className="mx-0.5 inline-block align-middle"
              dangerouslySetInnerHTML={{ __html: html }}
            />
          );
        }
        if (seg.kind === "image") {
          const url = seg.image_url || "";
          const isLegacy = /\.wmf$|\.emf$/i.test(url);
          if (!url) {
            return (
              <span
                key={idx}
                className="inline-flex items-center px-2 py-0.5 mx-1 rounded bg-amber-500/15 border border-amber-500/30 text-amber-300 text-xs"
              >
                {seg.ole_prog_id ? `Công thức (${seg.ole_prog_id})` : "Hình ảnh"}
              </span>
            );
          }
          if (isLegacy) {
            return (
              <span
                key={idx}
                className="inline-flex items-center gap-1.5 px-2 py-0.5 mx-1 rounded bg-amber-500/15 border border-amber-500/30 text-amber-300 text-xs"
                title="Định dạng WMF/EMF cũ từ MathType/ChemDraw — trình duyệt không hiển thị trực tiếp được."
              >
                <span>[{seg.ole_prog_id || "WMF/EMF"}]</span>
                <a
                  href={url}
                  target="_blank"
                  rel="noreferrer"
                  className="underline hover:text-amber-200"
                >
                  tải ảnh
                </a>
              </span>
            );
          }
          return (
            <img
              key={idx}
              src={url}
              alt="Minh họa đề thi"
              className="my-2 max-w-full max-h-[380px] rounded bg-white p-1.5 object-contain inline-block align-middle"
            />
          );
        }

        // Text segment
        let node: React.ReactNode = seg.text || "";
        if (seg.superscript) node = <sup>{node}</sup>;
        if (seg.subscript) node = <sub>{node}</sub>;
        const classes = [
          seg.bold ? "font-semibold" : "",
          seg.italic ? "italic" : "",
          seg.underline ? "underline underline-offset-2" : "",
        ]
          .filter(Boolean)
          .join(" ");

        return classes ? (
          <span key={idx} className={classes}>
            {node}
          </span>
        ) : (
          <React.Fragment key={idx}>{node}</React.Fragment>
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
