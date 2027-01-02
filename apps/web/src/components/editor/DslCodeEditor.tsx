"use client";

import { defaultKeymap, history, historyKeymap } from "@codemirror/commands";
import {
  foldGutter,
  foldService,
  HighlightStyle,
  StreamLanguage,
  syntaxHighlighting,
} from "@codemirror/language";
import { EditorState } from "@codemirror/state";
import {
  drawSelection,
  EditorView,
  highlightActiveLine,
  highlightActiveLineGutter,
  keymap,
  lineNumbers,
} from "@codemirror/view";
import { tags as t } from "@lezer/highlight";
import React, { useEffect, useImperativeHandle, useRef } from "react";

export interface DslEditorHandle {
  goToLine: (lineNumber: number) => void;
  insertAtCursor: (text: string) => void;
  getCursorLine: () => number;
}

const QUESTION_LINE_RE = /^(?:Câu|Bài|Question)\s*\d+(?:\s*\([^)]+\))?(?:\s*\[[^\]]+\])?\s*[:\.]/i;
const GROUP_LINE_RE = /^\[!b:\$|^PHẦN\s+[IVX\d]+[\.:\s]|^PART\s+\d+[\.:\s]/i;

/** Custom lightweight syntax highlighter for Epiozota DSL (matches Azota editor colors in dark mode). */
const dslLanguage = StreamLanguage.define({
  startState() {
    return { sol: true };
  },
  token(stream) {
    if (stream.sol()) {
      if (stream.match(/^\[!b:\$.*?\$\]/)) return "heading";
      if (stream.match(/^\[!sub:\$.*?\$\]/)) return "comment";
      if (stream.match(/^\[!fixed\]/)) return "meta";
      if (stream.match(/^(?:Câu|Bài|Question)\s*\d+(?:\s*\([^)]+\))?(?:\s*\[[^\]]+\])?\s*[:\.]/i)) {
        return "keyword";
      }
      if (stream.match(/^\s*(?:Đáp\s*án|Đáp\s*số|Lời\s*giải|Giải\s*thích)\s*[:\.]/i)) {
        return "meta";
      }
      if (stream.match(/^\s*\*([A-H][\.\)]|[a-d]\))/)) {
        return "bool";
      }
      if (stream.match(/^\s*![a-d]\)/)) {
        return "invalid";
      }
      if (stream.match(/^\s*([A-H][\.\)]|[a-d]\))/)) {
        return "strong";
      }
    }

    if (stream.match(/\[img:\$[A-Za-z0-9_.-]+\$\]/)) return "atom";
    if (stream.match(/\[tbl:\$[A-Za-z0-9_.-]+\$\]/)) return "atom";
    if (stream.match(/\$\$[^$]+\$\$/)) return "string";
    if (stream.match(/\$[^$\n]+\$/)) return "string";
    if (stream.match(/\*([A-H][\.\)]|[a-d]\))/)) return "bool";
    if (stream.match(/![a-d]\)/)) return "invalid";
    if (stream.match(/\s+([A-H][\.\)])(?=\s|$)/)) return "strong";

    stream.next();
    return null;
  },
});

const azotaDarkHighlight = HighlightStyle.define([
  { tag: t.heading, color: "#fca5a5", fontWeight: "700" }, // [!b:$...$]
  { tag: t.keyword, color: "#60a5fa", fontWeight: "700" }, // Câu X:
  { tag: t.bool, color: "#4ade80", fontWeight: "700" }, // *B. / *a)
  { tag: t.invalid, color: "#fb7185", fontWeight: "700" }, // !b)
  { tag: t.strong, color: "#e2e8f0", fontWeight: "700" }, // A. / a)
  { tag: t.atom, color: "#fbbf24", backgroundColor: "rgba(251,191,36,0.12)" }, // [img:$...$] / [tbl:$...$]
  { tag: t.string, color: "#c084fc" }, // $latex$
  { tag: t.meta, color: "#38bdf8", fontWeight: "600" }, // Đáp án: / Lời giải:
  { tag: t.comment, color: "#94a3b8", fontStyle: "italic" },
]);

/** Fold each Câu block cleanly in the gutter just like Azota editor. */
const questionFoldService = foldService.of((state, lineStart) => {
  const line = state.doc.lineAt(lineStart);
  const text = line.text.trim();
  if (!QUESTION_LINE_RE.test(text) && !GROUP_LINE_RE.test(text)) return null;

  let endPos = line.to;
  for (let ln = line.number + 1; ln <= state.doc.lines; ln++) {
    const nextLine = state.doc.line(ln);
    const nt = nextLine.text.trim();
    if (!nt) continue;
    if (GROUP_LINE_RE.test(nt)) break;
    if (QUESTION_LINE_RE.test(text) && QUESTION_LINE_RE.test(nt)) break;
    endPos = nextLine.to;
  }
  return endPos > line.to ? { from: line.to, to: endPos } : null;
});

const darkTheme = EditorView.theme(
  {
    "&": {
      backgroundColor: "#141b29",
      color: "#e2e8f0",
      height: "100%",
      fontSize: "13.5px",
      fontFamily: "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace",
    },
    ".cm-content": {
      padding: "12px 0",
      caretColor: "#60a5fa",
      lineHeight: "1.65",
    },
    ".cm-line": {
      padding: "0 12px",
    },
    ".cm-gutters": {
      backgroundColor: "#111826",
      color: "#64748b",
      borderRight: "1px solid #263147",
      fontSize: "12px",
    },
    ".cm-activeLineGutter": {
      backgroundColor: "#1e293b",
      color: "#e2e8f0",
    },
    ".cm-activeLine": {
      backgroundColor: "rgba(37, 99, 235, 0.08)",
    },
    ".cm-selectionBackground, ::selection": {
      backgroundColor: "rgba(59, 130, 246, 0.35) !important",
    },
    ".cm-cursor": {
      borderLeftColor: "#60a5fa",
    },
    ".cm-scroller": {
      overflow: "auto",
    },
  },
  { dark: true }
);

export const DslCodeEditor = React.forwardRef<
  DslEditorHandle,
  {
    value: string;
    onChange: (next: string) => void;
    onCursorLineChange?: (line: number) => void;
  }
>(function DslCodeEditor({ value, onChange, onCursorLineChange }, ref) {
  const containerRef = useRef<HTMLDivElement>(null);
  const viewRef = useRef<EditorView | null>(null);
  const onChangeRef = useRef(onChange);
  const onCursorRef = useRef(onCursorLineChange);
  const ignoreExternalRef = useRef(false);

  onChangeRef.current = onChange;
  onCursorRef.current = onCursorLineChange;

  useEffect(() => {
    if (!containerRef.current) return;

    const state = EditorState.create({
      doc: value,
      extensions: [
        lineNumbers(),
        highlightActiveLineGutter(),
        highlightActiveLine(),
        drawSelection(),
        history(),
        foldGutter(),
        questionFoldService,
        EditorView.lineWrapping,
        dslLanguage,
        syntaxHighlighting(azotaDarkHighlight),
        darkTheme,
        keymap.of([...defaultKeymap, ...historyKeymap]),
        EditorView.updateListener.of((update) => {
          if (update.docChanged) {
            ignoreExternalRef.current = true;
            onChangeRef.current(update.state.doc.toString());
            queueMicrotask(() => {
              ignoreExternalRef.current = false;
            });
          }
          if (update.selectionSet && onCursorRef.current) {
            const line = update.state.doc.lineAt(update.state.selection.main.head).number;
            onCursorRef.current(line);
          }
        }),
      ],
    });

    const view = new EditorView({ state, parent: containerRef.current });
    viewRef.current = view;

    return () => {
      view.destroy();
      viewRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Sync external updates (e.g., clicking Preview option or loading sample template)
  useEffect(() => {
    const view = viewRef.current;
    if (!view || ignoreExternalRef.current) return;
    const current = view.state.doc.toString();
    if (value !== current) {
      view.dispatch({
        changes: { from: 0, to: current.length, insert: value },
      });
    }
  }, [value]);

  useImperativeHandle(ref, () => ({
    goToLine(lineNumber: number) {
      const view = viewRef.current;
      if (!view) return;
      const clamped = Math.max(1, Math.min(view.state.doc.lines, lineNumber));
      const line = view.state.doc.line(clamped);
      view.dispatch({
        selection: { anchor: line.from },
        effects: EditorView.scrollIntoView(line.from, { y: "center" }),
      });
      view.focus();
    },
    insertAtCursor(text: string) {
      const view = viewRef.current;
      if (!view) return;
      const sel = view.state.selection.main;
      view.dispatch({
        changes: { from: sel.from, to: sel.to, insert: text },
        selection: { anchor: sel.from + text.length },
      });
      view.focus();
    },
    getCursorLine() {
      const view = viewRef.current;
      if (!view) return 1;
      return view.state.doc.lineAt(view.state.selection.main.head).number;
    },
  }));

  return <div ref={containerRef} className="h-full w-full overflow-hidden" />;
});
