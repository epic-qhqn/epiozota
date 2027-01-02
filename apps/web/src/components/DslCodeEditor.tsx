"use client";

import { defaultKeymap, history, historyKeymap } from "@codemirror/commands";
import {
  foldGutter,
  foldService,
  HighlightStyle,
  StreamLanguage,
  syntaxHighlighting,
} from "@codemirror/language";
import { Compartment, EditorState } from "@codemirror/state";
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
import { useIsDark } from "@/lib/appearance";

export interface DslEditorHandle {
  goToLine: (lineNumber: number) => void;
  insertAtCursor: (text: string) => void;
  getCursorLine: () => number;
}

const QUESTION_LINE_RE = /^(?:Câu|Bài|Question)\s*\d+(?:\s*\([^)]+\))?(?:\s*\[[^\]]+\])?\s*[:\.]/i;
const GROUP_LINE_RE = /^\[!b:\$|^PHẦN\s+[IVX\d]+[\.:\s]|^PART\s+\d+[\.:\s]/i;

/** Custom lightweight syntax highlighter for Epizota DSL (matches Azota editor colors). */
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

const azotaHighlight = HighlightStyle.define([
  { tag: t.heading, color: "rgb(var(--code-heading))", fontWeight: "700" }, // [!b:$...$]
  { tag: t.keyword, color: "rgb(var(--code-keyword))", fontWeight: "700" }, // Câu X:
  { tag: t.bool, color: "rgb(var(--code-correct))", fontWeight: "700" }, // *B. / *a)
  { tag: t.invalid, color: "rgb(var(--code-wrong))", fontWeight: "700" }, // !b)
  { tag: t.strong, color: "rgb(var(--code-label))", fontWeight: "700" }, // A. / a)
  { tag: t.atom, color: "rgb(var(--code-atom))", backgroundColor: "rgba(251,191,36,0.12)" }, // [img:$...$] / [tbl:$...$]
  { tag: t.string, color: "rgb(var(--code-math))" }, // $latex$
  { tag: t.meta, color: "rgb(var(--code-meta))", fontWeight: "600" }, // Đáp án: / Lời giải:
  { tag: t.comment, color: "rgb(var(--code-comment))", fontStyle: "italic" },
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

/** Colours come from CSS variables in globals.css, so they follow the light/dark switch. */
const editorTheme = EditorView.theme(
  {
    "&": {
      backgroundColor: "rgb(var(--azota-editor))",
      color: "rgb(var(--azota-text))",
      height: "100%",
      fontSize: "0.84375rem",
      fontFamily: "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace",
    },
    ".cm-content": {
      padding: "12px 0",
      caretColor: "rgb(var(--code-caret))",
      lineHeight: "1.65",
    },
    ".cm-line": {
      padding: "0 12px",
    },
    ".cm-gutters": {
      backgroundColor: "rgb(var(--code-gutter))",
      color: "rgb(var(--code-gutter-text))",
      borderRight: "1px solid rgb(var(--azota-border-subtle))",
      fontSize: "0.75rem",
    },
    ".cm-activeLineGutter": {
      backgroundColor: "rgb(var(--code-gutter-active))",
      color: "rgb(var(--azota-strong))",
    },
    ".cm-activeLine": {
      backgroundColor: "rgba(37, 99, 235, 0.08)",
    },
    ".cm-selectionBackground, ::selection": {
      backgroundColor: "rgba(59, 130, 246, 0.35) !important",
    },
    ".cm-cursor": {
      borderLeftColor: "rgb(var(--code-caret))",
    },
    ".cm-scroller": {
      overflow: "auto",
    },
  }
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
  const themeModeRef = useRef(new Compartment());
  const isDark = useIsDark();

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
        syntaxHighlighting(azotaHighlight),
        editorTheme,
        themeModeRef.current.of(EditorView.darkTheme.of(isDark)),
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

  // Tell CodeMirror's own base styles which mode is active
  useEffect(() => {
    viewRef.current?.dispatch({
      effects: themeModeRef.current.reconfigure(EditorView.darkTheme.of(isDark)),
    });
  }, [isDark]);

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
