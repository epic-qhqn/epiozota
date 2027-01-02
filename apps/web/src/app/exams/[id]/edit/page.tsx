"use client";

import {
  AlertTriangle,
  Calculator,
  Check,
  CheckCircle2,
  ChevronLeft,
  Download,
  FileAudio,
  FileText,
  FlaskConical,
  ImagePlus,
  Info,
  Landmark,
  ListOrdered,
  Loader2,
  Lock,
  MoreVertical,
  Bot,
  Subtitles,
  Wand2,
  X,
} from "lucide-react";
import katex from "katex";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { DslCodeEditor, type DslEditorHandle } from "@/components/editor/DslCodeEditor";
import { RichSegments, RichTableView } from "@/components/exam/RichContent";
import { BrandLogo } from "@/components/layout/BrandLogo";

const MathFormulaModal = dynamic(
  () => import("@/components/editor/MathFormulaModal").then((m) => m.MathFormulaModal),
  { ssr: false }
);
const PdfReferencePane = dynamic(
  () => import("@/components/editor/PdfReferencePane").then((m) => m.PdfReferencePane),
  { ssr: false }
);
const PersonalBankModal = dynamic(
  () => import("@/components/editor/PersonalBankModal").then((m) => m.PersonalBankModal),
  { ssr: false }
);
import {
  DSL_TEMPLATES,
  findQuestionLineInDsl,
  getQuestionSnippetAtLine,
  parseDslToGroups,
  serializeGroupsToDsl,
  toggleAnswerInDsl,
} from "@/lib/exam/dsl";
import type { ExamDTO, GroupDTO, QuestionDTO, RichTable } from "@/lib/types";

const LATEX_SNIPPETS = [
  { label: "Phân số", tex: "\\frac{a}{b}" },
  { label: "Căn", tex: "\\sqrt{x}" },
  { label: "Mũ", tex: "x^{2}" },
  { label: "Chỉ số", tex: "p_{1}" },
  { label: "Tích phân", tex: "\\int_{a}^{b} f(x)\\,dx" },
  { label: "Tổng", tex: "\\sum_{i=1}^{n} x_i" },
  { label: "Vectơ", tex: "\\vec{F}" },
  { label: "Độ C", tex: "100^\\circ C" },
  { label: "±", tex: "\\pm " },
  { label: "→", tex: "\\to " },
  { label: "≤", tex: "\\le " },
  { label: "≥", tex: "\\ge " },
];

function typeBadgeLabel(q: QuestionDTO): string {
  if (q.type === "mcq") return "TN 1 đáp án đúng";
  if (q.type === "true_false") return "Đúng / Sai";
  if (q.type === "short_answer") return "Trả lời ngắn";
  return "Tự luận";
}

export default function AzotaStyleEditorPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const editorRef = useRef<DslEditorHandle>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const audioInputRef = useRef<HTMLInputElement>(null);

  const [exam, setExam] = useState<ExamDTO | null>(null);
  const [title, setTitle] = useState("");
  const [dslText, setDslText] = useState("");
  const [debouncedDsl, setDebouncedDsl] = useState("");
  const [mediaManifest, setMediaManifest] = useState<Record<string, string>>({});
  const [tablesManifest, setTablesManifest] = useState<Record<string, RichTable>>({});

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploadingImg, setUploadingImg] = useState(false);
  const [uploadingAudio, setUploadingAudio] = useState(false);
  const [aiBusy, setAiBusy] = useState(false);
  const [toast, setToast] = useState<{ kind: "ok" | "err"; text: string } | null>(null);
  const [jumpInput, setJumpInput] = useState("1");
  const [cursorLine, setCursorLine] = useState(1);
  const [viewMode, setViewMode] = useState<"split" | "cards" | "pdf">("split");
  const [sourceFileUrl, setSourceFileUrl] = useState<string | null>(null);
  const [uploadingPdf, setUploadingPdf] = useState(false);
  const [pdfRightTab, setPdfRightTab] = useState<"dsl" | "preview">("dsl");
  const [mobileTab, setMobileTab] = useState<"dsl" | "cards" | "pdf">("cards");
  const [showToolsMenu, setShowToolsMenu] = useState(false);
  const [chemMode, setChemMode] = useState(false);
  const [showBankModal, setShowBankModal] = useState(false);
  const [aiModelName, setAiModelName] = useState<string | null>(null);
  const [pendingDraft, setPendingDraft] = useState<{ title: string; dsl: string; savedAt: number } | null>(null);
  const [issueCursor, setIssueCursor] = useState(0);
  const savedSnapshotRef = useRef<{ title: string; dsl: string }>({ title: "", dsl: "" });

  const handleAutoFormat = () => {
    const cleaned = dslText
      .replace(/\r\n/g, "\n")
      .split("\n")
      .map((l) => l.replace(/[ \t]+$/g, ""))
      .join("\n")
      .replace(/\n{3,}/g, "\n\n")
      .replace(/^(Câu\s+\d+)\s*[:.]\s*/gim, "$1. ")
      .trim();
    setDslText(cleaned + "\n");
    setShowToolsMenu(false);
    notify("ok", "Đã tự động định dạng nội dung DSL.");
  };

  const handleAutoRenumber = () => {
    let qNum = 0;
    const lines = dslText.replace(/\r\n/g, "\n").split("\n");
    const out = lines.map((line) => {
      if (/^(PHẦN|PART)\s+/i.test(line.trim())) {
        qNum = 0;
        return line;
      }
      const m = line.match(/^(\s*(?:Câu|Bài|Question)\s*)\d+(\s*[:\.])/i);
      if (m) {
        qNum += 1;
        return `${m[1]}${qNum}${m[2]}${line.slice(m[0].length)}`;
      }
      return line;
    });
    setDslText(out.join("\n"));
    setShowToolsMenu(false);
    notify("ok", "Đã tự động đánh lại STT câu theo từng phần.");
  };

  const handleDownloadDsl = () => {
    const blob = new Blob([dslText], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${(title || "de-thi").replace(/[\\/:*?"<>|]/g, "_")}.txt`;
    a.click();
    URL.revokeObjectURL(url);
    setShowToolsMenu(false);
  };

  // Modals matching real Azota editor
  const [showInfoModal, setShowInfoModal] = useState(false);
  const [showPointsModal, setShowPointsModal] = useState(false);
  const [showFormulaModal, setShowFormulaModal] = useState(false);
  const [formulaInput, setFormulaInput] = useState("\\frac{a}{b}");
  const [ptsTotalMcq, setPtsTotalMcq] = useState(3);
  const [ptsTotalTf, setPtsTotalTf] = useState(4);
  const [ptsTotalShort, setPtsTotalShort] = useState(3);

  const notify = (kind: "ok" | "err", text: string) => {
    setToast({ kind, text });
    setTimeout(() => setToast(null), 3200);
  };

  useEffect(() => {
    fetch(`/api/exams/${params.id}?edit=1`)
      .then(async (r) => {
        const d = await r.json();
        if (!r.ok) throw new Error(d.error || "Không tải được đề.");
        const loaded: ExamDTO = d.exam;
        setExam(loaded);
        setTitle(loaded.title);
        const mm = loaded.media_manifest || {};
        const tm = loaded.tables_manifest || {};
        let dsl = loaded.dsl_text || "";
        if (!dsl && loaded.groups.length > 0) {
          const built = serializeGroupsToDsl(loaded.groups, tm);
          dsl = built.dsl;
          setTablesManifest(built.tablesManifest);
        } else {
          setTablesManifest(tm);
        }
        setMediaManifest(mm);
        setDslText(dsl);
        setDebouncedDsl(dsl);
        savedSnapshotRef.current = { title: loaded.title, dsl };
        try {
          const rawDraft = localStorage.getItem(`epio_editor_draft_${loaded.id}`);
          if (rawDraft) {
            const parsed = JSON.parse(rawDraft) as { title?: string; dsl?: string; savedAt?: number };
            if (typeof parsed.dsl === "string" && parsed.dsl !== dsl && parsed.dsl.trim()) {
              setPendingDraft({
                title: parsed.title || loaded.title,
                dsl: parsed.dsl,
                savedAt: parsed.savedAt || Date.now(),
              });
            }
          }
        } catch {}
        setSourceFileUrl(loaded.source_file_url || null);
        if (loaded.source_file_url) {
          setViewMode("pdf");
        }
      })
      .catch((e) => notify("err", e.message))
      .finally(() => setLoading(false));

    fetch("/api/ai/status", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => {
        if (d.configured && d.is_valid && d.text_model) setAiModelName(d.text_model);
      })
      .catch(() => {});
  }, [params.id]);

  const isDirty =
    !loading &&
    Boolean(exam) &&
    (title !== savedSnapshotRef.current.title || dslText !== savedSnapshotRef.current.dsl);

  // Auto-save local draft (debounced 800ms) when dirty
  useEffect(() => {
    if (!exam || !isDirty) return;
    const timer = window.setTimeout(() => {
      try {
        localStorage.setItem(
          `epio_editor_draft_${exam.id}`,
          JSON.stringify({ title, dsl: dslText, savedAt: Date.now() })
        );
      } catch {}
    }, 800);
    return () => window.clearTimeout(timer);
  }, [exam, isDirty, title, dslText]);

  // Warn before closing tab with unsaved changes
  useEffect(() => {
    if (!isDirty) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [isDirty]);

  // Debounce live preview parse (~150ms just like Azota)
  useEffect(() => {
    const t = setTimeout(() => setDebouncedDsl(dslText), 150);
    return () => clearTimeout(t);
  }, [dslText]);

  const previewGroups: GroupDTO[] = useMemo(() => {
    if (!debouncedDsl.trim()) return [];
    return parseDslToGroups(debouncedDsl, mediaManifest, tablesManifest);
  }, [debouncedDsl, mediaManifest, tablesManifest]);

  const allQuestions = useMemo(
    () => previewGroups.flatMap((g) => g.questions),
    [previewGroups]
  );

  const issueQuestions = useMemo(() => {
    return allQuestions.filter((q) => {
      if (q.warnings && q.warnings.length > 0) return true;
      if (q.type === "essay") return false;
      const hasAns =
        q.options.some((o) => o.is_correct) ||
        q.sub_items.some((s) => s.answer !== null && s.answer !== undefined) ||
        q.accepted_answers.length > 0;
      return !hasAns;
    });
  }, [allQuestions]);

  const jumpToNextIssue = () => {
    if (issueQuestions.length === 0) return;
    const idx = issueCursor % issueQuestions.length;
    jumpToQuestion(issueQuestions[idx].global_index);
    setIssueCursor((idx + 1) % issueQuestions.length);
  };

  const countsByType = useMemo(() => {
    const mcq: { q: QuestionDTO; gNum: number }[] = [];
    const tf: { q: QuestionDTO; gNum: number }[] = [];
    const sa: { q: QuestionDTO; gNum: number }[] = [];
    const essay: { q: QuestionDTO; gNum: number }[] = [];
    previewGroups.forEach((g, gi) => {
      g.questions.forEach((q) => {
        const entry = { q, gNum: gi + 1 };
        if (q.type === "mcq") mcq.push(entry);
        else if (q.type === "true_false") tf.push(entry);
        else if (q.type === "short_answer") sa.push(entry);
        else essay.push(entry);
      });
    });
    return { mcq, tf, sa, essay };
  }, [previewGroups]);

  const jumpToQuestion = (globalIndex: number) => {
    const card = document.getElementById(`preview-q-${globalIndex}`);
    card?.scrollIntoView({ behavior: "smooth", block: "center" });
    const line = findQuestionLineInDsl(dslText, globalIndex);
    editorRef.current?.goToLine(line);
  };

  const handleToggleMcq = (globalIndex: number, key: string) => {
    const next = toggleAnswerInDsl(dslText, globalIndex, "mcq", key);
    setDslText(next);
  };

  const handleToggleTf = (globalIndex: number, key: string, val: boolean) => {
    const next = toggleAnswerInDsl(dslText, globalIndex, "true_false", key, val);
    setDslText(next);
  };

  const handleSaveAndContinue = async (goNext: boolean) => {
    if (!exam) return;
    setSaving(true);
    try {
      const latestGroups = parseDslToGroups(dslText, mediaManifest, tablesManifest);
      const res = await fetch(`/api/exams/${exam.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: title.trim() || exam.title,
          dsl_text: dslText,
          media_manifest: mediaManifest,
          tables_manifest: tablesManifest,
          groups: latestGroups,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        notify("err", data.error || "Lưu thất bại.");
        return;
      }
      setExam(data.exam);
      savedSnapshotRef.current = { title: title.trim() || exam.title, dsl: dslText };
      setPendingDraft(null);
      try {
        localStorage.removeItem(`epio_editor_draft_${exam.id}`);
      } catch {}
      if (goNext) {
        router.push(`/exams/${exam.id}/actions`);
      } else {
        notify("ok", "Đã lưu thay đổi.");
      }
    } catch {
      notify("err", "Lỗi kết nối khi lưu.");
    } finally {
      setSaving(false);
    }
  };

  const handleUploadImage = async (file: File) => {
    if (!exam) return;
    setUploadingImg(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch(`/api/exams/${exam.id}/media`, { method: "POST", body: fd });
      const data = await res.json();
      if (!res.ok) {
        notify("err", data.error || "Không tải được ảnh.");
        return;
      }
      setMediaManifest(data.media_manifest);
      editorRef.current?.insertAtCursor(data.token);
      notify("ok", `Đã chèn ${data.token}`);
    } finally {
      setUploadingImg(false);
    }
  };

  const handleUploadAudio = async (file: File) => {
    if (!exam) return;
    setUploadingAudio(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("max_plays", String(exam.config?.audio_max_plays ?? 2));
      const res = await fetch(`/api/exams/${exam.id}/media`, { method: "POST", body: fd });
      const data = await res.json();
      if (!res.ok) {
        notify("err", data.error || "Không tải được file audio.");
        return;
      }
      setMediaManifest(data.media_manifest);
      editorRef.current?.insertAtCursor(`\n${data.token}\n`);
      notify(
        "ok",
        `Đã chèn ${data.token}${data.deduplicated ? " (dùng lại file đã có)" : ""}`
      );
    } catch {
      notify("err", "Lỗi kết nối khi tải audio.");
    } finally {
      setUploadingAudio(false);
    }
  };

  const handleUploadSourcePdf = async (file: File) => {
    if (!exam) return;
    setUploadingPdf(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch(`/api/exams/${exam.id}/source-pdf`, { method: "POST", body: fd });
      const data = await res.json();
      if (!res.ok) {
        notify("err", data.error || "Không tải được file PDF.");
        return;
      }
      setSourceFileUrl(data.source_file_url || null);
      setExam((prev) =>
        prev
          ? {
              ...prev,
              source_file_url: data.source_file_url || null,
              source_filename: data.source_filename || prev.source_filename,
            }
          : prev
      );
      setViewMode("pdf");
      notify("ok", "Đã đính kèm PDF gốc để đối chiếu song song.");
    } catch {
      notify("err", "Lỗi kết nối khi tải PDF.");
    } finally {
      setUploadingPdf(false);
    }
  };

  const handleRemoveSourcePdf = async () => {
    if (!exam) return;
    try {
      const res = await fetch(`/api/exams/${exam.id}/source-pdf`, { method: "DELETE" });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        notify("err", data.error || "Không gỡ được PDF.");
        return;
      }
      setSourceFileUrl(null);
      setExam((prev) => (prev ? { ...prev, source_file_url: null } : prev));
      notify("ok", "Đã gỡ liên kết PDF gốc.");
    } catch {
      notify("err", "Lỗi kết nối khi gỡ PDF.");
    }
  };

  const handleAiRepairCurrent = async () => {
    const ln = editorRef.current?.getCursorLine() || cursorLine;
    const snippet = getQuestionSnippetAtLine(dslText, ln);
    if (!snippet) {
      notify("err", "Hãy đặt con trỏ vào 1 câu hỏi trong khung soạn thảo.");
      return;
    }
    setAiBusy(true);
    try {
      const res = await fetch("/api/ai/repair", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ raw_text: snippet }),
      });
      const data = await res.json();
      if (!res.ok) {
        if (data.code === "AI_KEY_REQUIRED") {
          notify(
            "err",
            "Bạn chưa cài Gemini API Key. Mở Tài khoản > Gemini API Key để tải lên và quét key."
          );
        } else {
          notify("err", data.error || "AI repair thất bại.");
        }
        return;
      }
      const d = data.data;
      const lines: string[] = [];
      lines.push(`Câu 1: ${d.stem || ""}`.trim());
      if (d.type === "mcq" && Array.isArray(d.options)) {
        d.options.forEach((o: { key: string; text: string; is_correct: boolean }) =>
          lines.push(`  ${o.is_correct ? "*" : ""}${o.key}. ${o.text}`)
        );
      } else if (d.type === "true_false" && Array.isArray(d.sub_items)) {
        d.sub_items.forEach((s: { key: string; text: string; answer: boolean | null }) =>
          lines.push(`  ${s.answer === true ? "*" : s.answer === false ? "!" : ""}${s.key}) ${s.text}`)
        );
      } else if (d.type === "short_answer") {
        lines.push(`  Đáp án: ${(d.accepted_answers || []).join("; ")}`);
      }
      if (d.explanation) lines.push(`  Lời giải: ${d.explanation}`);
      const replacement = lines.join("\n");
      const updated = dslText.replace(snippet, replacement);
      setDslText(updated);
      notify(
        "ok",
        `Đã chuẩn hóa bằng ${data.model}${data.cached ? " (cache, 0 token)" : ` (${data.total_tokens} token)`}`
      );
    } finally {
      setAiBusy(false);
    }
  };

  // Ctrl+S / Cmd+S quick save
  useEffect(() => {
    if (!exam) return;
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        if (!saving) void handleSaveAndContinue(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [exam, saving, title, dslText]);

  const handleAiExplainCurrent = async () => {
    const ln = editorRef.current?.getCursorLine() || cursorLine;
    const snippet = getQuestionSnippetAtLine(dslText, ln);
    if (!snippet) {
      notify("err", "Hãy đặt con trỏ vào 1 câu hỏi trong khung soạn thảo.");
      return;
    }
    setShowToolsMenu(false);
    setAiBusy(true);
    try {
      const res = await fetch("/api/ai/repair", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ raw_text: snippet, mode: "explain" }),
      });
      const data = await res.json();
      if (!res.ok) {
        if (data.code === "AI_KEY_REQUIRED") {
          notify(
            "err",
            "Bạn chưa cài Gemini API Key. Mở Tài khoản > Gemini API Key để tải lên và quét key."
          );
        } else {
          notify("err", data.error || "AI gợi ý lời giải thất bại.");
        }
        return;
      }
      const explanation = String(data.explanation || "").trim();
      if (!explanation) {
        notify("err", "AI không trả về lời giải.");
        return;
      }
      const nextSnippet = `${snippet.trimEnd()}\n  Lời giải: ${explanation}`;
      setDslText(dslText.replace(snippet, nextSnippet));
      notify(
        "ok",
        `Đã chèn lời giải bằng ${data.model}${data.cached ? " (cache, 0 token)" : ` (${data.total_tokens} token)`}`
      );
    } finally {
      setAiBusy(false);
    }
  };

  const applyAutoPoints = () => {
    const updated = previewGroups.map((g) => ({
      ...g,
      questions: g.questions.map((q) => {
        if (q.type === "mcq" && countsByType.mcq.length > 0) {
          return { ...q, points: Math.round((ptsTotalMcq / countsByType.mcq.length) * 100) / 100 };
        }
        if (q.type === "true_false" && countsByType.tf.length > 0) {
          return { ...q, points: Math.round((ptsTotalTf / countsByType.tf.length) * 100) / 100 };
        }
        if (q.type === "short_answer" && countsByType.sa.length > 0) {
          return { ...q, points: Math.round((ptsTotalShort / countsByType.sa.length) * 100) / 100 };
        }
        return q;
      }),
    }));
    const built = serializeGroupsToDsl(updated, tablesManifest);
    setDslText(built.dsl);
    setTablesManifest(built.tablesManifest);
    setShowPointsModal(false);
    notify("ok", "Đã chia điểm tự động cho tất cả câu hỏi.");
  };

  const formulaPreviewHtml = useMemo(() => {
    try {
      return katex.renderToString(formulaInput || "", { throwOnError: false, strict: false });
    } catch {
      return formulaInput;
    }
  }, [formulaInput]);

  if (loading) {
    return (
      <div className="min-h-screen bg-azota-canvas flex items-center justify-center text-sm text-azota-muted">
        Đang mở trình soạn thảo Epiozota...
      </div>
    );
  }

  if (!exam) {
    return (
      <div className="min-h-screen bg-azota-canvas flex flex-col items-center justify-center gap-3 text-sm text-rose-700 dark:text-rose-300">
        <div>{toast?.text || "Không tìm thấy đề thi."}</div>
        <Link href="/exams" className="text-xs text-blue-400 hover:underline">
          &lt; Về danh sách đề
        </Link>
      </div>
    );
  }

  return (
    <div className="h-screen flex flex-col bg-azota-canvas text-azota-text overflow-hidden">
      {/* Slim topbar matching real Azota */}
      <header className="h-[56px] shrink-0 px-2.5 sm:px-4 bg-azota-card border-b border-azota-borderSubtle flex items-center justify-between gap-2 sm:gap-3">
        <div className="flex items-center gap-2 sm:gap-3 min-w-0 flex-1">
          <Link
            href="/exams"
            className="flex items-center gap-1 sm:gap-2 text-azota-text hover:opacity-80 shrink-0"
            title="Quay lại"
          >
            <BrandLogo className="w-9 h-9 sm:w-8 sm:h-8" boxed />
            <ChevronLeft className="w-4 h-4 text-azota-muted" />
          </Link>
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="min-w-0 flex-1 max-w-2xl h-9 rounded-lg bg-azota-canvas/80 border border-azota-border px-2.5 sm:px-3 text-xs sm:text-sm font-medium text-azota-text focus:outline-none focus:border-azota-blue truncate"
          />
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <Link
            href="/exams"
            className="h-9 px-2.5 sm:px-4 rounded-lg bg-azota-pill hover:bg-azota-cardHover border border-azota-border text-xs font-medium text-azota-text inline-flex items-center shrink-0"
          >
            Hủy
          </Link>
          <button
            onClick={() => handleSaveAndContinue(true)}
            disabled={saving}
            className="h-9 px-3 sm:px-5 rounded-lg bg-azota-blue hover:bg-azota-blueHover text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-60 shrink-0 whitespace-nowrap"
            style={{ color: "#ffffff" }}
          >
            {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            <span>Tiếp tục</span>
          </button>
        </div>
      </header>

      {/* Local draft restore banner */}
      {pendingDraft && (
        <div className="shrink-0 px-4 py-2 bg-amber-500/15 border-b border-amber-500/30 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-700 dark:text-amber-300">
          <span>
            Phát hiện bản nháp cục bộ chưa lưu lúc{" "}
            {new Date(pendingDraft.savedAt).toLocaleString("vi-VN")}.
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setTitle(pendingDraft.title);
                setDslText(pendingDraft.dsl);
                setPendingDraft(null);
                notify("ok", "Đã khôi phục bản nháp cục bộ.");
              }}
              className="h-7 px-3 rounded-lg bg-amber-500/25 hover:bg-amber-500/35 border border-amber-400/50 font-semibold text-amber-700 dark:text-amber-200"
            >
              Khôi phục nháp
            </button>
            <button
              type="button"
              onClick={() => {
                setPendingDraft(null);
                try {
                  localStorage.removeItem(`epio_editor_draft_${exam.id}`);
                } catch {}
              }}
              className="h-7 px-2.5 rounded-lg bg-azota-card border border-azota-border text-azota-muted hover:text-azota-text"
            >
              Bỏ qua
            </button>
          </div>
        </div>
      )}

      {/* Mobile 3-tab switcher (Soạn DSL | Xem thẻ | PDF gốc) */}
      <div className="lg:hidden shrink-0 px-3 py-2 bg-azota-surfaceSubtle border-b border-azota-borderSubtle flex items-center gap-1.5">
        {(
          [
            { id: "cards", label: `Xem thẻ (${allQuestions.length})` },
            { id: "dsl", label: "Soạn DSL" },
            { id: "pdf", label: "PDF gốc" },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setMobileTab(tab.id)}
            className={`flex-1 h-8 rounded-xl text-xs font-semibold transition inline-flex items-center justify-center gap-1 ${
              mobileTab === tab.id
                ? "bg-azota-purple shadow-sm"
                : "bg-azota-card border border-azota-border text-azota-muted"
            }`}
            style={mobileTab === tab.id ? { color: "#ffffff" } : undefined}
          >
            <span>{tab.label}</span>
            {tab.id === "pdf" && sourceFileUrl && (
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
            )}
          </button>
        ))}
      </div>

      {/* Split toolbar matching real Azota (scrollable on mobile) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 border-b border-azota-borderSubtle bg-azota-surfaceSubtle shrink-0">
        {/* Left toolbar (Preview controls) */}
        <div className="px-3 sm:px-4 py-2 flex items-center lg:justify-center gap-2 border-b lg:border-b-0 lg:border-r border-azota-borderSubtle overflow-x-auto no-scrollbar whitespace-nowrap">
          <button
            onClick={() => setShowPointsModal(true)}
            className="h-8 px-3 rounded-lg bg-azota-card hover:bg-azota-cardHover border border-azota-border text-xs font-medium text-blue-700 dark:text-blue-300 inline-flex items-center gap-1.5"
          >
            <Calculator className="w-3.5 h-3.5" />
            Chia điểm
          </button>
          <button
            onClick={() => setShowInfoModal(true)}
            className="h-8 px-3 rounded-lg bg-azota-card hover:bg-azota-cardHover border border-azota-border text-xs font-medium text-azota-text inline-flex items-center gap-1.5"
          >
            <Info className="w-3.5 h-3.5 text-azota-muted" />
            Thông tin đề ({allQuestions.length})
          </button>
          {issueQuestions.length > 0 ? (
            <button
              type="button"
              onClick={jumpToNextIssue}
              className="h-8 px-3 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/40 text-xs font-semibold text-amber-400 inline-flex items-center gap-1.5"
              title="Nhấn liên tiếp để nhảy qua các câu thiếu đáp án hoặc có cảnh báo"
            >
              <AlertTriangle className="w-3.5 h-3.5" />
              Cần kiểm tra ({issueQuestions.length})
            </button>
          ) : (
            allQuestions.length > 0 && (
              <span className="hidden sm:inline-flex items-center gap-1 h-8 px-2.5 rounded-lg bg-emerald-500/10 border border-emerald-500/25 text-[11px] font-medium text-emerald-400">
                <CheckCircle2 className="w-3.5 h-3.5" /> Đủ đáp án
              </span>
            )
          )}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const n = parseInt(jumpInput, 10);
              if (n >= 1 && n <= allQuestions.length) jumpToQuestion(n);
            }}
            className="inline-flex items-center gap-1.5"
          >
            <span className="text-xs text-azota-muted hidden sm:inline">Đi đến câu</span>
            <input
              value={jumpInput}
              onChange={(e) => setJumpInput(e.target.value)}
              className="w-12 h-8 rounded-lg bg-azota-canvas border border-azota-border px-2 text-center text-xs text-azota-text"
            />
            <button
              type="submit"
              className="h-8 px-3 rounded-lg bg-azota-blue hover:bg-azota-blueHover text-xs font-medium text-white"
            >
              Đến
            </button>
          </form>
        </div>

        {/* Right toolbar (DSL editor controls) */}
        <div className="px-4 py-2 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) handleUploadImage(f);
                e.target.value = "";
              }}
            />
            <button
              onClick={() => fileInputRef.current?.click()}
              disabled={uploadingImg}
              className="h-8 px-3 rounded-xl bg-azota-card hover:bg-azota-cardHover border border-azota-border text-xs font-medium text-azota-text inline-flex items-center gap-1.5"
            >
              {uploadingImg ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ImagePlus className="w-3.5 h-3.5 text-amber-400" />}
              Upload ảnh
            </button>
            <input
              ref={audioInputRef}
              type="file"
              accept="audio/*,.mp3,.wav,.m4a,.ogg,.webm,.aac,.opus"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void handleUploadAudio(f);
                e.target.value = "";
              }}
            />
            <button
              type="button"
              onClick={() => audioInputRef.current?.click()}
              disabled={uploadingAudio}
              className="h-8 px-3 rounded-xl bg-azota-card hover:bg-azota-cardHover border border-azota-border text-xs font-medium text-azota-text inline-flex items-center gap-1.5"
            >
              {uploadingAudio ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <FileAudio className="w-3.5 h-3.5 text-sky-600 dark:text-sky-300" />}
              Upload Audio
            </button>
            <button
              type="button"
              onClick={() => setShowBankModal(true)}
              className="h-8 px-3 rounded-xl bg-azota-card hover:bg-azota-cardHover border border-azota-border text-xs font-medium text-azota-text inline-flex items-center gap-1.5"
            >
              <Landmark className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-300" />
              Ngân hàng
            </button>
            <button
              onClick={() => setShowFormulaModal(true)}
              className="h-8 px-3 rounded-xl bg-azota-card hover:bg-azota-cardHover border border-azota-border text-xs font-medium text-azota-text inline-flex items-center gap-1.5"
            >
              <span className="font-serif text-sm text-purple-700 dark:text-purple-300">Σ</span>
              Chèn công thức
            </button>
            {chemMode && (
              <span className="px-2 py-0.5 rounded-lg bg-emerald-500/15 border border-emerald-500/30 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300 inline-flex items-center gap-1">
                <FlaskConical className="w-3 h-3" /> Hóa học
              </span>
            )}
            <div className="relative">
              <button
                type="button"
                onClick={() => setShowToolsMenu((v) => !v)}
                className="h-8 w-8 rounded-xl bg-azota-card hover:bg-azota-cardHover border border-azota-border text-azota-text inline-flex items-center justify-center"
                title="Công cụ nâng cao"
              >
                <MoreVertical className="w-4 h-4" />
              </button>
              {showToolsMenu && (
                <>
                  <div role="presentation" className="fixed inset-0 z-30" onClick={() => setShowToolsMenu(false)} />
                  <div className="absolute left-0 mt-1.5 z-40 w-60 rounded-2xl bg-azota-card border border-azota-border shadow-2xl p-1.5 text-xs space-y-0.5">
                    <button
                      type="button"
                      onClick={handleAutoFormat}
                      className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-left text-azota-text hover:bg-azota-cardHover"
                    >
                      <Wand2 className="w-3.5 h-3.5 text-purple-700 dark:text-purple-300" />
                      <span>Tự động định dạng nội dung</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleAutoRenumber}
                      className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-left text-azota-text hover:bg-azota-cardHover"
                    >
                      <ListOrdered className="w-3.5 h-3.5 text-blue-700 dark:text-blue-300" />
                      <span>Tự động sửa lỗi STT câu</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleAiExplainCurrent()}
                      disabled={aiBusy}
                      className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-left text-azota-text hover:bg-azota-cardHover disabled:opacity-50"
                    >
                      <Bot className="w-3.5 h-3.5 text-amber-400" />
                      <span>AI gợi ý lời giải câu này</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        editorRef.current?.insertAtCursor(
                          "\n[!transcript:$Nhập lời thoại bài nghe tại đây$]\n"
                        );
                        setShowToolsMenu(false);
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-left text-azota-text hover:bg-azota-cardHover"
                    >
                      <Subtitles className="w-3.5 h-3.5 text-sky-600 dark:text-sky-300" />
                      <span>Chèn Transcript nghe</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleDownloadDsl}
                      className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-left text-azota-text hover:bg-azota-cardHover"
                    >
                      <Download className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-300" />
                      <span>Lưu về máy (.txt)</span>
                    </button>
                    <div className="my-1 border-t border-azota-borderSubtle" />
                    <button
                      type="button"
                      onClick={() => setChemMode((v) => !v)}
                      className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-left text-azota-text hover:bg-azota-cardHover"
                    >
                      <span className="inline-flex items-center gap-2.5">
                        <FlaskConical className="w-3.5 h-3.5 text-amber-700 dark:text-amber-300" />
                        <span>Bật công thức hóa học</span>
                      </span>
                      <span
                        className={`w-8 h-4.5 rounded-full p-0.5 transition flex items-center ${
                          chemMode ? "bg-azota-purple justify-end" : "bg-slate-600 justify-start"
                        }`}
                      >
                        <span className="w-3.5 h-3.5 rounded-full bg-white" />
                      </span>
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
          <div className="flex items-center gap-2">
            <div className="hidden lg:inline-flex rounded-xl bg-azota-canvas border border-azota-border p-0.5">
              <button
                type="button"
                onClick={() => setViewMode("cards")}
                className={`px-3 py-1 rounded-lg text-xs font-semibold transition ${
                  viewMode === "cards"
                    ? "bg-azota-purple text-white shadow-sm"
                    : "text-azota-muted hover:text-azota-text"
                }`}
              >
                Thẻ
              </button>
              <button
                type="button"
                onClick={() => setViewMode("split")}
                className={`px-3 py-1 rounded-lg text-xs font-semibold transition ${
                  viewMode === "split"
                    ? "bg-azota-purple text-white shadow-sm"
                    : "text-azota-muted hover:text-azota-text"
                }`}
              >
                Mã
              </button>
              <button
                type="button"
                onClick={() => setViewMode("pdf")}
                className={`px-3 py-1 rounded-lg text-xs font-semibold transition inline-flex items-center gap-1 ${
                  viewMode === "pdf"
                    ? "bg-azota-purple text-white shadow-sm"
                    : "text-azota-muted hover:text-azota-text"
                }`}
                title="Xem PDF gốc song song"
              >
                <FileText className="w-3 h-3" />
                <span>PDF</span>
                {sourceFileUrl && (
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                )}
              </button>
            </div>
            <button
              onClick={() => handleSaveAndContinue(false)}
              disabled={saving}
              className="h-8 px-3 rounded-xl bg-azota-pill hover:bg-azota-cardHover border border-azota-border text-xs text-azota-text"
            >
              Lưu nháp
            </button>
          </div>
        </div>
      </div>

      {/* Main 2-Pane Split View OR Visual Cards + Tổng quan đề OR PDF Reference */}
      {(() => {
        const previewCardsContent =
          previewGroups.length === 0 ? (
            <div className="rounded-xl bg-azota-card border border-azota-border p-10 text-center text-sm text-azota-muted">
              Bắt đầu gõ câu hỏi theo mẫu ở khung bên phải, hoặc bấm <strong>Mẫu 1..6</strong> phía dưới.
            </div>
          ) : (
            previewGroups.map((g, gi) => (
              <div key={g.id} className="space-y-3">
                {/* Group card */}
                <div className="rounded-xl bg-azota-card border border-azota-border p-4 space-y-2.5">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="px-2.5 py-1 rounded-md bg-azota-pill border border-azota-border text-azota-text font-medium">
                      Tiêu đề nhóm {gi + 1}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 px-2 py-1 rounded-md border ${
                        g.fixed_order
                          ? "bg-blue-500/15 border-blue-500/40 text-blue-700 dark:text-blue-300"
                          : "bg-azota-canvas border-azota-borderSubtle text-azota-muted"
                      }`}
                    >
                      <Lock className="w-3 h-3" />
                      {g.fixed_order ? "Cố định nhóm" : "Cho phép đảo"}
                    </span>
                  </div>
                  <div className="font-bold text-sm text-azota-text">{g.title}</div>
                  {g.subtitle && <div className="text-xs italic text-azota-muted">{g.subtitle}</div>}
                  {g.passage_text && (
                    <div className="rounded-lg bg-azota-canvas/70 border border-azota-borderSubtle p-3 text-xs text-azota-text max-h-40 overflow-y-auto">
                      <RichSegments segments={g.passage_segments} fallbackText={g.passage_text} />
                    </div>
                  )}
                </div>

                {/* Question cards */}
                {g.questions.map((q) => {
                  const hasWarn = q.warnings.length > 0;
                  return (
                    <article
                      id={`preview-q-${q.global_index}`}
                      key={q.id}
                      onClick={() => editorRef.current?.goToLine(findQuestionLineInDsl(dslText, q.global_index))}
                      className={`rounded-xl bg-azota-card border p-4 space-y-3 cursor-pointer transition ${
                        hasWarn ? "border-amber-500/50" : "border-azota-border hover:border-blue-500/50"
                      }`}
                    >
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="font-bold text-blue-400 text-sm">Câu {q.display_number}:</span>
                        <span className="px-2 py-0.5 rounded bg-azota-canvas border border-azota-borderSubtle text-azota-muted">
                          {q.points != null ? `${q.points} điểm` : "Chưa nhập điểm"}
                        </span>
                        <span className="px-2 py-0.5 rounded bg-azota-pill border border-azota-border text-azota-text">
                          {typeBadgeLabel(q)}
                        </span>
                        {q.cognitive_level && (
                          <span className="px-2 py-0.5 rounded bg-purple-500/15 text-purple-700 dark:text-purple-300">
                            {q.cognitive_level}
                          </span>
                        )}
                      </div>

                      {hasWarn && (
                        <div className="text-[11px] text-amber-700 dark:text-amber-300 bg-amber-500/10 border border-amber-500/25 rounded-lg px-2.5 py-1.5">
                          {q.warnings[0]}
                        </div>
                      )}

                      <div className="text-sm text-slate-100 leading-relaxed">
                        <RichSegments segments={q.stem_segments} fallbackText={q.stem_text} />
                      </div>
                      {q.stem_tables?.map((tbl, ti) => (
                        <RichTableView key={ti} table={tbl} />
                      ))}

                      {/* MCQ options with checkmark badge matching Azota screenshot 1 */}
                      {q.type === "mcq" && (
                        <div className="space-y-2 pt-1">
                          {q.options.map((opt, optIdx) => (
                            <div
                              key={`${opt.key}-${optIdx}`}
                              onClick={(e) => {
                                e.stopPropagation();
                                handleToggleMcq(q.global_index, opt.key);
                              }}
                              className="flex items-stretch gap-2 group"
                              title="Bấm để đánh dấu đáp án đúng (tự thêm dấu * bên DSL)"
                            >
                              <div
                                className={`w-10 rounded-lg border flex items-center justify-center shrink-0 font-bold text-xs relative transition ${
                                  opt.is_correct
                                    ? "bg-emerald-600/25 border-emerald-400 text-emerald-700 dark:text-emerald-200"
                                    : "bg-azota-pill border-azota-border text-azota-muted group-hover:border-blue-400"
                                }`}
                              >
                                {opt.is_correct && (
                                  <Check className="w-3.5 h-3.5 text-emerald-400 absolute -left-2 -top-2 bg-azota-card rounded-full border border-emerald-400 p-0.5" />
                                )}
                                {opt.key}
                              </div>
                              <div
                                className={`flex-1 rounded-lg border px-3 py-2 text-sm min-w-0 ${
                                  opt.is_correct
                                    ? "bg-emerald-500/10 border-emerald-500/40 text-azota-text"
                                    : "bg-azota-canvas/60 border-azota-borderSubtle text-azota-text"
                                }`}
                              >
                                <RichSegments segments={opt.segments} fallbackText={opt.text} />
                              </div>
                            </div>
                          ))}
                        </div>
                      )}

                      {/* True / False sub-items */}
                      {q.type === "true_false" && (
                        <div className="space-y-2 pt-1">
                          {q.sub_items.map((si, siIdx) => (
                            <div
                              key={`${si.key}-${siIdx}`}
                              onClick={(e) => e.stopPropagation()}
                              className="flex flex-wrap items-center gap-2"
                            >
                              <div className="flex-1 min-w-[180px] rounded-lg bg-azota-canvas/60 border border-azota-borderSubtle px-3 py-1.5 text-sm text-azota-text">
                                <span className="font-semibold mr-1.5">{si.key})</span>
                                <RichSegments segments={si.segments} fallbackText={si.text} />
                              </div>
                              <button
                                type="button"
                                onClick={() => handleToggleTf(q.global_index, si.key, true)}
                                className={`h-7 px-3 rounded-full text-xs border font-medium ${
                                  si.answer === true
                                    ? "bg-emerald-600 border-emerald-400 text-white"
                                    : "bg-azota-pill border-azota-border text-azota-muted"
                                }`}
                              >
                                Đúng
                              </button>
                              <button
                                type="button"
                                onClick={() => handleToggleTf(q.global_index, si.key, false)}
                                className={`h-7 px-3 rounded-full text-xs border font-medium ${
                                  si.answer === false
                                    ? "bg-rose-600 border-rose-400 text-white"
                                    : "bg-azota-pill border-azota-border text-azota-muted"
                                }`}
                              >
                                Sai
                              </button>
                            </div>
                          ))}
                        </div>
                      )}

                      {q.type === "short_answer" && (
                        <div className="rounded-lg bg-azota-canvas/60 border border-azota-borderSubtle px-3 py-2 text-xs">
                          <span className="text-azota-muted">Đáp án chấp nhận: </span>
                          <strong className="text-emerald-700 dark:text-emerald-300">
                            {q.accepted_answers.length ? q.accepted_answers.join(" ; ") : "(chưa có)"}
                          </strong>
                        </div>
                      )}

                      {q.explanation_text && (
                        <div className="rounded-lg bg-blue-500/10 border border-blue-500/20 px-3 py-2 text-xs text-blue-700 dark:text-blue-200">
                          <strong>Lời giải:</strong> {q.explanation_text}
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>
            ))
          );

        const dslEditorContent = (
          <div className="flex-1 flex flex-col min-h-0 relative bg-azota-canvasDeep">
            <div className="flex-1 min-h-0">
              <DslCodeEditor
                ref={editorRef}
                value={dslText}
                onChange={setDslText}
                onCursorLineChange={setCursorLine}
              />
            </div>

            {/* Floating AI repair sparkle button matching Azota screenshot */}
            <button
              onClick={handleAiRepairCurrent}
              disabled={aiBusy}
              title={
                aiModelName
                  ? `Nhờ AI (${aiModelName}) chuẩn hóa riêng câu hỏi tại vị trí con trỏ`
                  : "Cài Gemini API Key trong Tài khoản để dùng AI chuẩn hóa câu hỏi"
              }
              className="absolute right-5 bottom-12 w-11 h-11 rounded-full bg-azota-purple hover:bg-azota-purpleHover shadow-lg border border-azota-border flex items-center justify-center text-white transition-colors disabled:opacity-60"
            >
              {aiBusy ? <Loader2 className="w-5 h-5 animate-spin" /> : <Bot className="w-5 h-5" />}
            </button>

            {/* Bottom template bar matching Azota screenshot */}
            <div className="shrink-0 h-9 px-3 bg-azota-surfaceSubtle border-t border-azota-borderSubtle flex items-center gap-2 overflow-x-auto text-[11px] whitespace-nowrap">
              <span className="text-azota-muted font-medium">Nội dung mẫu:</span>
              {DSL_TEMPLATES.map((tpl, i) => (
                <React.Fragment key={tpl.id}>
                  {i > 0 && <span className="text-slate-600">|</span>}
                  <button
                    onClick={() => editorRef.current?.insertAtCursor(`\n\n${tpl.content}\n`)}
                    className="text-purple-700 dark:text-purple-300 hover:text-purple-200 hover:underline"
                  >
                    {tpl.label}
                  </button>
                </React.Fragment>
              ))}
            </div>
          </div>
        );

        return (
          <>
            {/* Mobile single-pane view controlled by 3-tab switcher */}
            <div className="lg:hidden flex-1 min-h-0 flex flex-col">
              {mobileTab === "pdf" ? (
                <PdfReferencePane
                  pdfUrl={sourceFileUrl}
                  filename={exam.source_filename}
                  uploading={uploadingPdf}
                  onUploadPdf={handleUploadSourcePdf}
                  onRemovePdf={handleRemoveSourcePdf}
                />
              ) : mobileTab === "dsl" ? (
                <section className="flex-1 flex flex-col min-h-0 relative bg-azota-canvasDeep">
                  {dslEditorContent}
                </section>
              ) : (
                <section className="flex-1 overflow-y-auto p-3.5 space-y-4 bg-azota-canvas">
                  {previewCardsContent}
                </section>
              )}
            </div>

            {/* Desktop 2-pane split view */}
            <div
              className={`hidden lg:grid flex-1 min-h-0 ${
                viewMode === "cards" ? "lg:grid-cols-[minmax(0,1fr)_300px]" : "lg:grid-cols-2"
              }`}
            >
            {/* LEFT PANE: PdfReferencePane (PDF mode) OR Live Preview Cards */}
            {viewMode === "pdf" ? (
              <PdfReferencePane
                pdfUrl={sourceFileUrl}
                filename={exam.source_filename}
                uploading={uploadingPdf}
                onUploadPdf={handleUploadSourcePdf}
                onRemovePdf={handleRemoveSourcePdf}
              />
            ) : (
              <section className="overflow-y-auto p-4 space-y-4 border-b lg:border-b-0 lg:border-r border-azota-borderSubtle bg-azota-canvas">
                {previewCardsContent}
              </section>
            )}

            {/* RIGHT PANE: Tổng quan đề (Thẻ) OR Tabbed DSL/Preview (PDF) OR CodeMirror 6 DSL Editor (Mã) */}
            {viewMode === "cards" ? (
              <aside className="overflow-y-auto p-4 bg-azota-canvasDeep">
                <div className="rounded-3xl bg-azota-card border border-azota-border p-5 space-y-4 sticky top-0 shadow-card">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-bold text-azota-text">Tổng quan đề</h3>
                      <p className="text-xs text-azota-muted">{allQuestions.length} câu</p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setShowPointsModal(true)}
                        className="h-8 px-3 rounded-xl bg-azota-pill hover:bg-azota-cardHover border border-azota-border text-xs font-medium text-azota-text"
                      >
                        Chia điểm
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowInfoModal(true)}
                        className="w-8 h-8 rounded-xl bg-azota-canvas hover:bg-azota-cardHover border border-azota-border text-xs font-semibold text-azota-muted"
                        title="Chi tiết đề thi"
                      >
                        i
                      </button>
                    </div>
                  </div>

                  <div className="space-y-4 max-h-[65vh] overflow-y-auto pr-1">
                    {previewGroups.map((g, gi) => (
                      <div key={`ov-${g.id}`} className="space-y-2">
                        <div className="text-xs font-semibold text-azota-text truncate" title={g.title}>
                          {g.title || `Phần ${gi + 1}`}
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {g.questions.map((q) => {
                            const answered =
                              q.options.some((o) => o.is_correct) ||
                              q.sub_items.some((s) => s.answer !== null && s.answer !== undefined) ||
                              q.accepted_answers.length > 0 ||
                              q.type === "essay";
                            return (
                              <button
                                key={`ov-q-${q.id}`}
                                type="button"
                                onClick={() => {
                                  const el = document.getElementById(`preview-q-${q.global_index}`);
                                  el?.scrollIntoView({ behavior: "smooth", block: "center" });
                                }}
                                className={`min-w-[34px] h-8 px-2 rounded-xl border text-xs font-semibold transition ${
                                  answered
                                    ? "bg-emerald-500/15 border-emerald-500/40 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/25"
                                    : "bg-amber-500/15 border-amber-500/40 text-amber-700 dark:text-amber-300 hover:bg-amber-500/25"
                                }`}
                              >
                                {q.display_number}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </aside>
            ) : viewMode === "pdf" ? (
              <section className="flex flex-col min-h-0 bg-azota-canvasDeep">
                <div className="shrink-0 bg-azota-surfaceSubtle border-b border-azota-borderSubtle px-3 py-1.5 flex items-center gap-2 text-xs">
                  <button
                    type="button"
                    onClick={() => setPdfRightTab("dsl")}
                    className={`h-7 px-3 rounded-lg font-medium transition ${
                      pdfRightTab === "dsl"
                        ? "bg-azota-purple text-white"
                        : "text-azota-muted hover:text-azota-text"
                    }`}
                  >
                    Soạn DSL
                  </button>
                  <button
                    type="button"
                    onClick={() => setPdfRightTab("preview")}
                    className={`h-7 px-3 rounded-lg font-medium transition ${
                      pdfRightTab === "preview"
                        ? "bg-azota-purple text-white"
                        : "text-azota-muted hover:text-azota-text"
                    }`}
                  >
                    Xem trước ({allQuestions.length} câu)
                  </button>
                </div>
                {pdfRightTab === "dsl" ? (
                  dslEditorContent
                ) : (
                  <div className="flex-1 overflow-y-auto p-4 space-y-4 bg-azota-canvas">
                    {previewCardsContent}
                  </div>
                )}
              </section>
            ) : (
              <section className="flex flex-col min-h-0 relative bg-azota-canvasDeep">
                {dslEditorContent}
              </section>
            )}
          </div>
          </>
        );
      })()}

      {/* Toast */}
      {toast && (
        <div
          className={`fixed bottom-14 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-xl text-xs font-medium shadow-xl border ${
            toast.kind === "err"
              ? "bg-rose-950 border-rose-500/50 text-rose-700 dark:text-rose-200"
              : "bg-emerald-950 border-emerald-500/50 text-emerald-700 dark:text-emerald-200"
          }`}
        >
          {toast.text}
        </div>
      )}

      {/* Modal: Thông tin đề (matching Azota screenshots 2-3!) */}
      {showInfoModal && (
        <div role="presentation"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
          onClick={() => setShowInfoModal(false)}
        >
          <div
            className="w-full max-w-3xl max-h-[85vh] rounded-2xl bg-azota-card border border-azota-border flex flex-col overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-6 py-4 border-b border-azota-borderSubtle flex items-center justify-between">
              <h2 className="text-lg font-bold text-azota-text">Thông tin đề</h2>
              <button
                onClick={() => setShowInfoModal(false)}
                className="p-1 rounded-lg text-azota-muted hover:text-azota-text"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-6 overflow-y-auto space-y-4">
              <div className="flex flex-wrap items-center gap-2 text-sm">
                <span className="font-semibold text-azota-text">
                  Tổng số câu trong đề thi: {allQuestions.length} câu
                </span>
                {countsByType.mcq.length > 0 && (
                  <span className="px-2.5 py-0.5 rounded-full bg-blue-500/20 text-blue-700 dark:text-blue-300 text-xs">
                    {countsByType.mcq.length} câu Trắc nghiệm 1 đáp án
                  </span>
                )}
                {countsByType.tf.length > 0 && (
                  <span className="px-2.5 py-0.5 rounded-full bg-purple-500/20 text-purple-700 dark:text-purple-300 text-xs">
                    {countsByType.tf.length} câu Đúng sai
                  </span>
                )}
                {countsByType.sa.length > 0 && (
                  <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 text-xs">
                    {countsByType.sa.length} câu Trả lời ngắn
                  </span>
                )}
                {countsByType.essay.length > 0 && (
                  <span className="px-2.5 py-0.5 rounded-full bg-amber-500/20 text-amber-700 dark:text-amber-300 text-xs">
                    {countsByType.essay.length} câu Tự luận
                  </span>
                )}
              </div>
              <div className="text-xs italic text-azota-muted">
                *Số trong () để đánh dấu câu hỏi đó thuộc nhóm hoặc phần của đề thi
              </div>

              <div className="rounded-xl border border-azota-border overflow-hidden">
                <table className="w-full text-sm">
                  <thead className="bg-azota-tableHead text-xs uppercase text-azota-muted">
                    <tr>
                      <th className="text-left px-4 py-2.5 w-48">Thông tin</th>
                      <th className="text-center px-3 py-2.5 w-24">Số lượng</th>
                      <th className="text-left px-4 py-2.5">Danh sách các câu</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-azota-borderSubtle">
                    {[
                      { label: "Trắc nghiệm 1 đáp án", list: countsByType.mcq },
                      { label: "Câu hỏi Đúng / Sai", list: countsByType.tf },
                      { label: "Câu hỏi Trả lời ngắn", list: countsByType.sa },
                      { label: "Câu hỏi Tự luận", list: countsByType.essay },
                    ]
                      .filter((row) => row.list.length > 0)
                      .map((row) => (
                        <tr key={row.label}>
                          <td className="px-4 py-3 font-medium text-azota-text align-top">{row.label}</td>
                          <td className="px-3 py-3 text-center font-bold text-azota-text align-top">
                            {row.list.length}
                          </td>
                          <td className="px-4 py-3">
                            <div className="flex flex-wrap gap-1.5">
                              {row.list.map(({ q, gNum }) => {
                                const warn = q.warnings.length > 0;
                                return (
                                  <button
                                    key={q.id}
                                    onClick={() => {
                                      setShowInfoModal(false);
                                      jumpToQuestion(q.global_index);
                                    }}
                                    className={`px-2.5 py-1 rounded-full text-xs border transition ${
                                      warn
                                        ? "bg-amber-500/20 border-amber-500/50 text-amber-700 dark:text-amber-200"
                                        : "bg-azota-canvas border-azota-border text-azota-text hover:border-blue-400"
                                    }`}
                                  >
                                    Câu {q.display_number} ({gNum})
                                  </button>
                                );
                              })}
                            </div>
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
            </div>
            <div className="px-6 py-4 border-t border-azota-borderSubtle flex items-center justify-between gap-4 bg-azota-surfaceSubtle">
              <span className="text-xs text-azota-muted">
                Bạn có muốn tiếp tục tạo đề với thông tin như trên?
              </span>
              <button
                onClick={() => {
                  setShowInfoModal(false);
                  handleSaveAndContinue(true);
                }}
                className="h-9 px-5 rounded-lg bg-azota-blue hover:bg-azota-blueHover text-xs font-semibold text-white"
              >
                Tiếp tục
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Chia điểm */}
      {showPointsModal && (
        <div role="presentation"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
          onClick={() => setShowPointsModal(false)}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-azota-card border border-azota-border p-6 space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 className="text-lg font-bold text-azota-text">Chia điểm tự động</h2>
            <p className="text-xs text-azota-muted">
              Nhập tổng điểm cho từng dạng câu - hệ thống tự chia đều và cập nhật vào DSL.
            </p>
            <div className="space-y-3 text-sm">
              <div className="flex items-center justify-between gap-3">
                <span className="text-azota-text">
                  Trắc nghiệm ({countsByType.mcq.length} câu)
                </span>
                <input
                  type="number"
                  step="0.25"
                  value={ptsTotalMcq}
                  onChange={(e) => setPtsTotalMcq(Number(e.target.value) || 0)}
                  className="w-24 h-9 rounded-lg bg-azota-canvas border border-azota-border px-3 text-azota-text"
                />
              </div>
              <div className="flex items-center justify-between gap-3">
                <span className="text-azota-text">
                  Đúng / Sai ({countsByType.tf.length} câu)
                </span>
                <input
                  type="number"
                  step="0.25"
                  value={ptsTotalTf}
                  onChange={(e) => setPtsTotalTf(Number(e.target.value) || 0)}
                  className="w-24 h-9 rounded-lg bg-azota-canvas border border-azota-border px-3 text-azota-text"
                />
              </div>
              <div className="flex items-center justify-between gap-3">
                <span className="text-azota-text">
                  Trả lời ngắn ({countsByType.sa.length} câu)
                </span>
                <input
                  type="number"
                  step="0.25"
                  value={ptsTotalShort}
                  onChange={(e) => setPtsTotalShort(Number(e.target.value) || 0)}
                  className="w-24 h-9 rounded-lg bg-azota-canvas border border-azota-border px-3 text-azota-text"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                onClick={() => setShowPointsModal(false)}
                className="h-9 px-4 rounded-lg bg-azota-pill border border-azota-border text-xs text-azota-text"
              >
                Đóng
              </button>
              <button
                onClick={applyAutoPoints}
                className="h-9 px-4 rounded-lg bg-azota-blue hover:bg-azota-blueHover text-xs font-semibold text-white"
              >
                Áp dụng
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Σ Soạn thảo công thức (6-tab visual builder matching Azota) */}
      {showFormulaModal && (
        <MathFormulaModal
          initialValue={formulaInput}
          onClose={() => setShowFormulaModal(false)}
          onInsert={(tex) => {
            setFormulaInput(tex);
            editorRef.current?.insertAtCursor(chemMode ? `$\\mathrm{${tex}}$` : `$${tex}$`);
            setShowFormulaModal(false);
          }}
        />
      )}

      {/* Modal: Chọn từ ngân hàng cá nhân */}
      {showBankModal && (
        <PersonalBankModal
          onClose={() => setShowBankModal(false)}
          onInsertDsl={(snippet) => {
            editorRef.current?.insertAtCursor(snippet);
            notify("ok", "Đã chèn câu hỏi từ ngân hàng cá nhân vào DSL.");
          }}
        />
      )}
    </div>
  );
}
