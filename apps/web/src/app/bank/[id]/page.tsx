"use client";

import {
  CheckCircle2,
  Download,
  FileInput,
  Loader2,
  Plus,
  Search,
  Bot,
  Trash2,
  X,
} from "lucide-react";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import React, { Suspense, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { RichSegments, RichTableView } from "@/components/exam/RichContent";
import { AppShell } from "@/components/layout/AppShell";
import { serializeGroupsToDsl } from "@/lib/exam/dsl";
import type {
  BankQuestionDTO,
  CognitiveLevel,
  MatrixRuleDTO,
  QuestionBankDTO,
  QuestionType,
} from "@/lib/types";

const LEVEL_BADGE: Record<CognitiveLevel, string> = {
  NB: "bg-emerald-500/15 text-emerald-400",
  TH: "bg-blue-500/15 text-blue-400",
  VD: "bg-amber-500/15 text-amber-400",
  VDC: "bg-rose-500/15 text-rose-400",
};

const TYPE_LABELS: Record<QuestionType, string> = {
  mcq: "Trắc nghiệm",
  true_false: "Đúng / Sai",
  short_answer: "Trả lời ngắn",
  essay: "Tự luận",
};

const SAMPLE_DSL = `[!b:$Hàm số và Đạo hàm:$]
Câu 1: [NB] Đạo hàm của hàm số $y = x^2$ là:
  A. $x$
  *B. $2x$
  C. $x^2$
  D. $2$
Câu 2: [TH] Xét tính đúng sai của các mệnh đề sau:
  *a) Hàm số $y = x^3$ đồng biến trên $\\mathbb{R}$.
  !b) Hàm số $y = x^2$ nghịch biến trên $\\mathbb{R}$.
  *c) Đạo hàm của $\\sin x$ là $\\cos x$.
  !d) $\\ln(1) = 1$.
Câu 3: [VD] Giá trị lớn nhất của $f(x) = -x^2 + 4x$ bằng bao nhiêu?
  Đáp án: 4`;

function BankDetailInner() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const searchParams = useSearchParams();

  const [bank, setBank] = useState<QuestionBankDTO | null>(null);
  const [questions, setQuestions] = useState<BankQuestionDTO[]>([]);
  const [topics, setTopics] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<"questions" | "matrix">(
    searchParams.get("tab") === "matrix" ? "matrix" : "questions"
  );

  // Filters
  const [query, setQuery] = useState("");
  const [topicFilter, setTopicFilter] = useState("all");
  const [typeFilter, setTypeFilter] = useState("all");
  const [levelFilter, setLevelFilter] = useState("all");

  // Add modal (single / DSL)
  const [showAddModal, setShowAddModal] = useState(false);
  const [addMode, setAddMode] = useState<"single" | "dsl">("dsl");
  const [dslText, setDslText] = useState("");
  const [defaultTopic, setDefaultTopic] = useState("");
  const [defaultLevel, setDefaultLevel] = useState<CognitiveLevel>("NB");
  const [submittingAdd, setSubmittingAdd] = useState(false);

  // Single question form state
  const [sType, setSType] = useState<QuestionType>("mcq");
  const [sStem, setSStem] = useState("");
  const [sPoints, setSPoints] = useState("0.25");
  const [sExplanation, setSExplanation] = useState("");
  const [sOpts, setSOpts] = useState([
    { key: "A", text: "", is_correct: true },
    { key: "B", text: "", is_correct: false },
    { key: "C", text: "", is_correct: false },
    { key: "D", text: "", is_correct: false },
  ]);
  const [sSubs, setSSubs] = useState([
    { key: "a", text: "", answer: true },
    { key: "b", text: "", answer: false },
    { key: "c", text: "", answer: true },
    { key: "d", text: "", answer: false },
  ]);
  const [sShortAns, setSShortAns] = useState("");

  // Import from exam modal
  const [showImportExam, setShowImportExam] = useState(false);
  const [myExams, setMyExams] = useState<{ id: string; title: string; total_questions: number }[]>([]);
  const [pickedExamId, setPickedExamId] = useState("");
  const [importingExam, setImportingExam] = useState(false);

  // Matrix generator state
  const [genTitle, setGenTitle] = useState("");
  const [genDuration, setGenDuration] = useState(50);
  const [genGroupBy, setGenGroupBy] = useState<"type" | "topic" | "single">("type");
  const [rules, setRules] = useState<MatrixRuleDTO[]>([
    { topic: "all", type: "mcq", cognitive_level: "NB", count: 5, points: 0.25 },
  ]);
  const [generating, setGenerating] = useState(false);

  const loadAll = async () => {
    setLoading(true);
    try {
      const [bRes, qRes] = await Promise.all([
        fetch(`/api/banks/${params.id}`),
        fetch(`/api/banks/${params.id}/questions`),
      ]);
      const bData = await bRes.json();
      const qData = await qRes.json();
      if (bRes.ok) {
        setBank(bData.bank);
        setGenTitle((prev) => prev || `Đề kiểm tra - ${bData.bank.name}`);
      }
      if (qRes.ok) {
        setQuestions(qData.questions || []);
        setTopics(qData.topics || []);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadAll();
  }, [params.id]);

  const stats = useMemo(() => {
    const levels: Record<CognitiveLevel, number> = { NB: 0, TH: 0, VD: 0, VDC: 0 };
    for (const q of questions) {
      levels[q.cognitive_level] = (levels[q.cognitive_level] || 0) + 1;
    }
    return { total: questions.length, levels };
  }, [questions]);

  const visibleQuestions = useMemo(() => {
    const qq = query.trim().toLowerCase();
    return questions.filter((q) => {
      if (topicFilter !== "all" && q.topic !== topicFilter) return false;
      if (typeFilter !== "all" && q.type !== typeFilter) return false;
      if (levelFilter !== "all" && q.cognitive_level !== levelFilter) return false;
      if (qq) {
        const hay = `${q.stem_text} ${q.topic} ${q.explanation_text}`.toLowerCase();
        if (!hay.includes(qq)) return false;
      }
      return true;
    });
  }, [questions, query, topicFilter, typeFilter, levelFilter]);

  const handleAddSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmittingAdd(true);
    try {
      const payload =
        addMode === "dsl"
          ? {
              mode: "dsl",
              dsl_text: dslText,
              default_topic: defaultTopic.trim(),
              default_level: defaultLevel,
            }
          : {
              mode: "single",
              topic: defaultTopic.trim() || "Chung",
              cognitive_level: defaultLevel,
              type: sType,
              points: Number(sPoints) || null,
              stem_text: sStem.trim(),
              options: sType === "mcq" ? sOpts.filter((o) => o.text.trim()) : [],
              sub_items: sType === "true_false" ? sSubs.filter((s) => s.text.trim()) : [],
              accepted_answers:
                sType === "short_answer"
                  ? sShortAns
                      .split(/[;|]/)
                      .map((s) => s.trim())
                      .filter(Boolean)
                  : [],
              explanation_text: sExplanation.trim(),
            };

      const res = await fetch(`/api/banks/${params.id}/questions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Không thể thêm câu hỏi.");
        return;
      }
      toast.success(`Đã thêm ${data.added || 1} câu hỏi vào ngân hàng.`);
      setShowAddModal(false);
      setDslText("");
      setSStem("");
      setSExplanation("");
      setSShortAns("");
      void loadAll();
    } finally {
      setSubmittingAdd(false);
    }
  };

  const openImportExamModal = () => {
    setShowImportExam(true);
    setPickedExamId("");
    fetch("/api/exams?scope=mine")
      .then((r) => r.json())
      .then((d) => setMyExams(d.exams || []))
      .catch(() => {});
  };

  const handleImportFromExam = async () => {
    if (!pickedExamId) return;
    setImportingExam(true);
    try {
      const res = await fetch(`/api/banks/${params.id}/questions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "from_exam",
          exam_id: pickedExamId,
          default_topic: defaultTopic.trim(),
          default_level: defaultLevel,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Không thể nhập từ đề thi.");
        return;
      }
      toast.success(`Đã nhập ${data.added} câu hỏi từ đề thi.`);
      setShowImportExam(false);
      void loadAll();
    } finally {
      setImportingExam(false);
    }
  };

  const handleDeleteQ = async (qid: string) => {
    const res = await fetch(
      `/api/banks/${params.id}/questions?questionId=${encodeURIComponent(qid)}`,
      { method: "DELETE" }
    );
    if (res.ok) {
      setQuestions((prev) => prev.filter((x) => x.id !== qid));
      toast.success("Đã xóa câu hỏi.");
    }
  };

  const handleUpdateQLevel = async (qid: string, cognitive_level: CognitiveLevel) => {
    const res = await fetch(`/api/banks/${params.id}/questions`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ question_id: qid, cognitive_level }),
    });
    if (res.ok) {
      setQuestions((prev) =>
        prev.map((x) => (x.id === qid ? { ...x, cognitive_level } : x))
      );
    }
  };

  const availableForRule = (r: MatrixRuleDTO) => {
    return questions.filter((q) => {
      if (r.topic !== "all" && q.topic !== r.topic) return false;
      if (r.type !== "all" && q.type !== r.type) return false;
      if (r.cognitive_level !== "all" && q.cognitive_level !== r.cognitive_level) return false;
      return true;
    }).length;
  };

  const applyPresetThpt = () => {
    const preset: MatrixRuleDTO[] = [];
    const combos: Array<{ type: QuestionType; level: CognitiveLevel; count: number; points: number }> = [
      { type: "mcq", level: "NB", count: 6, points: 0.25 },
      { type: "mcq", level: "TH", count: 4, points: 0.25 },
      { type: "mcq", level: "VD", count: 2, points: 0.25 },
      { type: "true_false", level: "TH", count: 2, points: 1 },
      { type: "true_false", level: "VD", count: 2, points: 1 },
      { type: "short_answer", level: "VD", count: 4, points: 0.5 },
    ];
    for (const c of combos) {
      const avail = availableForRule({ topic: "all", type: c.type, cognitive_level: c.level, count: 1 });
      if (avail > 0) {
        preset.push({
          topic: "all",
          type: c.type,
          cognitive_level: c.level,
          count: Math.min(avail, c.count),
          points: c.points,
        });
      }
    }
    if (preset.length === 0) {
      toast.error("Ngân hàng chưa đủ câu hỏi để tạo mẫu THPT 2025.");
      return;
    }
    setRules(preset);
    toast.success("Đã áp dụng cấu trúc mẫu theo câu hỏi hiện có.");
  };

  const handleGenerate = async () => {
    if (!genTitle.trim()) {
      toast.error("Vui lòng nhập tên đề thi mới.");
      return;
    }
    setGenerating(true);
    try {
      const res = await fetch(`/api/banks/${params.id}/generate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: genTitle.trim(),
          subject: bank?.subject,
          duration_min: Number(genDuration) || 0,
          group_by: genGroupBy,
          rules,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Không sinh được đề thi.");
        return;
      }
      if (Array.isArray(data.warnings) && data.warnings.length > 0) {
        toast.warning(data.warnings[0]);
      } else {
        toast.success(`Đã sinh đề gồm ${data.total_questions} câu!`);
      }
      router.push(`/exams/${data.exam_id}/edit`);
    } finally {
      setGenerating(false);
    }
  };

  const handleExportDsl = () => {
    const source = questions;
    if (source.length === 0) {
      toast.error("Ngân hàng chưa có câu hỏi để xuất.");
      return;
    }
    const { dsl } = serializeGroupsToDsl([
      {
        id: "export-g1",
        title: bank?.name || "Ngân hàng câu hỏi",
        subtitle: "",
        passage_text: "",
        passage_segments: [],
        passage_tables: [],
        questions: source.map((q, idx) => ({
          id: q.id,
          global_index: idx + 1,
          display_number: String(idx + 1),
          cognitive_level: q.cognitive_level,
          points: q.points,
          type: q.type,
          stem_text: q.stem_text,
          stem_segments: q.stem_segments || [],
          stem_tables: q.stem_tables || [],
          options: q.options || [],
          sub_items: q.sub_items || [],
          accepted_answers: q.accepted_answers || [],
          explanation_text: q.explanation_text || "",
          confidence: 1,
          warnings: [],
        })),
      },
    ]);
    const blob = new Blob([dsl], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${(bank?.name || "ngan-hang").replace(/[\\/:*?"<>|]/g, "_")}.txt`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success(`Đã xuất ${source.length} câu hỏi ra file DSL.`);
  };

  return (
    <AppShell backHref="/bank" backLabel="Ngân hàng câu hỏi">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-7 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <h1 className="text-xl font-bold text-azota-text">
              {bank?.name || "Ngân hàng câu hỏi"}
            </h1>
            <div className="flex flex-wrap items-center gap-2 text-xs text-azota-muted">
              <span>{bank?.subject || "Tổng hợp"}</span>
              {bank?.grade_level && <span>· {bank.grade_level}</span>}
              <span>· {stats.total} câu</span>
              <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${LEVEL_BADGE.NB}`}>
                NB: {stats.levels.NB}
              </span>
              <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${LEVEL_BADGE.TH}`}>
                TH: {stats.levels.TH}
              </span>
              <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${LEVEL_BADGE.VD}`}>
                VD: {stats.levels.VD}
              </span>
              <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${LEVEL_BADGE.VDC}`}>
                VDC: {stats.levels.VDC}
              </span>
            </div>
          </div>

          <div className="inline-flex rounded-xl bg-azota-card border border-azota-border p-1">
            <button
              type="button"
              onClick={() => setTab("questions")}
              className={`px-4 py-1.5 rounded-lg text-xs font-semibold transition ${
                tab === "questions"
                  ? "bg-azota-purple shadow-sm"
                  : "text-azota-muted hover:text-azota-text"
              }`}
              style={tab === "questions" ? { color: "#ffffff" } : undefined}
            >
              Câu hỏi ({stats.total})
            </button>
            <button
              type="button"
              onClick={() => setTab("matrix")}
              className={`px-4 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1 transition ${
                tab === "matrix"
                  ? "bg-azota-purple shadow-sm"
                  : "text-azota-muted hover:text-azota-text"
              }`}
              style={tab === "matrix" ? { color: "#ffffff" } : undefined}
            >
              <Bot className="w-3.5 h-3.5" /> Sinh đề ma trận
            </button>
          </div>
        </div>

        {loading ? (
          <div className="text-center text-sm text-azota-muted py-14">Đang tải dữ liệu...</div>
        ) : tab === "questions" ? (
          <div className="space-y-4">
            {/* Toolbar */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-azota-card border border-azota-border p-4">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowAddModal(true)}
                  className="h-9 px-3.5 rounded-xl bg-azota-purple hover:bg-azota-purpleHover text-xs font-semibold inline-flex items-center gap-1.5"
                  style={{ color: "#ffffff" }}
                >
                  <Plus className="w-3.5 h-3.5" /> Thêm câu hỏi
                </button>
                <button
                  type="button"
                  onClick={handleExportDsl}
                  className="h-9 px-3 rounded-xl bg-azota-pill hover:bg-azota-cardHover border border-azota-border text-xs font-medium text-azota-text inline-flex items-center gap-1.5"
                >
                  <Download className="w-3.5 h-3.5" /> Xuất DSL
                </button>
                <button
                  type="button"
                  onClick={openImportExamModal}
                  className="h-9 px-3.5 rounded-xl bg-azota-pill hover:bg-azota-cardHover border border-azota-border text-xs font-semibold text-azota-text inline-flex items-center gap-1.5"
                >
                  <FileInput className="w-3.5 h-3.5" /> Nhập từ đề thi
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="relative w-48">
                  <Search className="w-3.5 h-3.5 text-azota-muted absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Tìm nội dung..."
                    className="w-full h-9 pl-8 pr-3 rounded-xl bg-azota-canvas border border-azota-border text-xs text-azota-text"
                  />
                </div>
                <select
                  value={topicFilter}
                  onChange={(e) => setTopicFilter(e.target.value)}
                  className="h-9 px-2.5 rounded-xl bg-azota-canvas border border-azota-border text-xs text-azota-text"
                >
                  <option value="all">Tất cả chuyên đề</option>
                  {topics.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
                <select
                  value={typeFilter}
                  onChange={(e) => setTypeFilter(e.target.value)}
                  className="h-9 px-2.5 rounded-xl bg-azota-canvas border border-azota-border text-xs text-azota-text"
                >
                  <option value="all">Tất cả dạng</option>
                  <option value="mcq">Trắc nghiệm</option>
                  <option value="true_false">Đúng / Sai</option>
                  <option value="short_answer">Trả lời ngắn</option>
                  <option value="essay">Tự luận</option>
                </select>
                <select
                  value={levelFilter}
                  onChange={(e) => setLevelFilter(e.target.value)}
                  className="h-9 px-2.5 rounded-xl bg-azota-canvas border border-azota-border text-xs text-azota-text"
                >
                  <option value="all">Mọi mức độ</option>
                  <option value="NB">NB</option>
                  <option value="TH">TH</option>
                  <option value="VD">VD</option>
                  <option value="VDC">VDC</option>
                </select>
              </div>
            </div>

            {visibleQuestions.length === 0 ? (
              <div className="rounded-2xl bg-azota-card border border-azota-border p-12 text-center text-sm text-azota-muted">
                {questions.length === 0
                  ? "Ngân hàng chưa có câu hỏi nào. Bấm \"Thêm câu hỏi\" hoặc \"Nhập từ đề thi\" để bắt đầu."
                  : "Không có câu hỏi nào khớp bộ lọc."}
              </div>
            ) : (
              <div className="space-y-3">
                {visibleQuestions.map((q, idx) => (
                  <article
                    key={q.id}
                    className="rounded-2xl bg-azota-card border border-azota-border p-5 space-y-3 shadow-card"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2 text-[11px]">
                        <span className="font-bold text-azota-text text-xs">Câu {idx + 1}</span>
                        <span className="px-2 py-0.5 rounded-md bg-azota-pill border border-azota-borderSubtle text-azota-muted">
                          {q.topic}
                        </span>
                        <span className="px-2 py-0.5 rounded-md bg-azota-purple/15 text-azota-purple font-semibold">
                          {TYPE_LABELS[q.type]}
                        </span>
                        <select
                          value={q.cognitive_level}
                          onChange={(e) =>
                            void handleUpdateQLevel(q.id, e.target.value as CognitiveLevel)
                          }
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold border-0 cursor-pointer ${LEVEL_BADGE[q.cognitive_level]}`}
                        >
                          <option value="NB">NB</option>
                          <option value="TH">TH</option>
                          <option value="VD">VD</option>
                          <option value="VDC">VDC</option>
                        </select>
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleDeleteQ(q.id)}
                        className="p-1.5 rounded-lg text-azota-muted hover:text-rose-400 hover:bg-rose-500/10"
                        title="Xóa câu hỏi"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <div className="text-sm text-azota-text leading-relaxed">
                      <RichSegments segments={q.stem_segments} fallbackText={q.stem_text} />
                    </div>
                    {q.stem_tables?.map((tbl, ti) => (
                      <RichTableView key={ti} table={tbl} />
                    ))}

                    {q.type === "mcq" && q.options.length > 0 && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                        {q.options.map((o) => (
                          <div
                            key={o.key}
                            className={`rounded-lg border px-3 py-1.5 flex items-center gap-2 ${
                              o.is_correct
                                ? "border-emerald-500/50 bg-emerald-500/10 text-emerald-400 font-semibold"
                                : "border-azota-borderSubtle bg-azota-canvas text-azota-text"
                            }`}
                          >
                            {o.is_correct && <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />}
                            <span>
                              <strong>{o.key}.</strong>{" "}
                              <RichSegments segments={o.segments} fallbackText={o.text} />
                            </span>
                          </div>
                        ))}
                      </div>
                    )}

                    {q.type === "true_false" && q.sub_items.length > 0 && (
                      <div className="space-y-1 text-xs">
                        {q.sub_items.map((s) => (
                          <div
                            key={s.key}
                            className="flex items-center justify-between gap-2 rounded-lg bg-azota-canvas border border-azota-borderSubtle px-3 py-1.5"
                          >
                            <span className="text-azota-text">
                              <strong>{s.key})</strong>{" "}
                              <RichSegments segments={s.segments} fallbackText={s.text} />
                            </span>
                            <span
                              className={`font-bold shrink-0 ${
                                s.answer === true
                                  ? "text-emerald-400"
                                  : s.answer === false
                                  ? "text-rose-400"
                                  : "text-azota-muted"
                              }`}
                            >
                              {s.answer === true ? "Đúng" : s.answer === false ? "Sai" : "?"}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}

                    {q.type === "short_answer" && q.accepted_answers.length > 0 && (
                      <div className="text-xs text-emerald-400 font-semibold">
                        Đáp án: {q.accepted_answers.join(" | ")}
                      </div>
                    )}

                    {q.explanation_text && (
                      <div className="rounded-lg bg-blue-500/10 border border-blue-500/20 px-3 py-2 text-xs text-azota-text">
                        <strong className="text-blue-400">Lời giải: </strong>
                        {q.explanation_text}
                      </div>
                    )}
                  </article>
                ))}
              </div>
            )}
          </div>
        ) : (
          /* Matrix Exam Generator Tab */
          <div className="rounded-2xl bg-azota-card border border-azota-border p-6 space-y-5 shadow-card">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="space-y-1 md:col-span-2">
                <label className="text-xs font-medium text-azota-muted">Tên đề thi mới *</label>
                <input
                  value={genTitle}
                  onChange={(e) => setGenTitle(e.target.value)}
                  placeholder="VD: Đề kiểm tra 1 tiết..."
                  className="w-full h-10 rounded-xl bg-azota-canvas border border-azota-border px-3 text-sm text-azota-text"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-azota-muted">Thời gian (phút)</label>
                <input
                  type="number"
                  min={0}
                  max={300}
                  value={genDuration}
                  onChange={(e) => setGenDuration(Math.max(0, Number(e.target.value) || 0))}
                  className="w-full h-10 rounded-xl bg-azota-canvas border border-azota-border px-3 text-sm text-azota-text"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="text-azota-muted font-medium">Cách chia phần:</span>
                <select
                  value={genGroupBy}
                  onChange={(e) =>
                    setGenGroupBy(e.target.value as "type" | "topic" | "single")
                  }
                  className="h-9 px-3 rounded-xl bg-azota-canvas border border-azota-border text-xs text-azota-text"
                >
                  <option value="type">Theo dạng câu (Chuẩn THPT 2025)</option>
                  <option value="topic">Theo chuyên đề</option>
                  <option value="single">Gộp chung 1 phần</option>
                </select>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={applyPresetThpt}
                  className="h-9 px-3 rounded-xl bg-azota-pill hover:bg-azota-cardHover border border-azota-border text-xs font-semibold text-azota-text"
                >
                  Mẫu THPT 2025
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setRules((prev) => [
                      ...prev,
                      { topic: "all", type: "mcq", cognitive_level: "all", count: 2, points: 0.25 },
                    ])
                  }
                  className="h-9 px-3 rounded-xl bg-azota-pill hover:bg-azota-cardHover border border-azota-border text-xs font-semibold text-azota-text inline-flex items-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" /> Thêm dòng
                </button>
              </div>
            </div>

            <div className="overflow-x-auto rounded-xl border border-azota-borderSubtle">
              <table className="w-full text-xs min-w-[680px]">
                <thead className="bg-azota-canvas text-azota-muted">
                  <tr>
                    <th className="text-left px-3 py-2.5">Chuyên đề</th>
                    <th className="text-left px-3 py-2.5">Dạng câu</th>
                    <th className="text-left px-3 py-2.5">Mức độ</th>
                    <th className="text-center px-3 py-2.5">Khả dụng</th>
                    <th className="text-center px-3 py-2.5">Số câu</th>
                    <th className="text-center px-3 py-2.5">Điểm/câu</th>
                    <th className="w-10" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-azota-borderSubtle">
                  {rules.map((r, idx) => {
                    const avail = availableForRule(r);
                    return (
                      <tr key={idx}>
                        <td className="px-3 py-2">
                          <select
                            value={r.topic}
                            onChange={(e) =>
                              setRules((prev) =>
                                prev.map((it, i) =>
                                  i === idx ? { ...it, topic: e.target.value } : it
                                )
                              )
                            }
                            className="w-full h-8 rounded-lg bg-azota-canvas border border-azota-border px-2 text-azota-text"
                          >
                            <option value="all">Tất cả</option>
                            {topics.map((t) => (
                              <option key={t} value={t}>
                                {t}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="px-3 py-2">
                          <select
                            value={r.type}
                            onChange={(e) =>
                              setRules((prev) =>
                                prev.map((it, i) =>
                                  i === idx
                                    ? { ...it, type: e.target.value as MatrixRuleDTO["type"] }
                                    : it
                                )
                              )
                            }
                            className="w-full h-8 rounded-lg bg-azota-canvas border border-azota-border px-2 text-azota-text"
                          >
                            <option value="all">Tất cả</option>
                            <option value="mcq">Trắc nghiệm</option>
                            <option value="true_false">Đúng / Sai</option>
                            <option value="short_answer">Trả lời ngắn</option>
                            <option value="essay">Tự luận</option>
                          </select>
                        </td>
                        <td className="px-3 py-2">
                          <select
                            value={r.cognitive_level}
                            onChange={(e) =>
                              setRules((prev) =>
                                prev.map((it, i) =>
                                  i === idx
                                    ? {
                                        ...it,
                                        cognitive_level: e.target
                                          .value as MatrixRuleDTO["cognitive_level"],
                                      }
                                    : it
                                )
                              )
                            }
                            className="w-full h-8 rounded-lg bg-azota-canvas border border-azota-border px-2 text-azota-text"
                          >
                            <option value="all">Tất cả</option>
                            <option value="NB">NB</option>
                            <option value="TH">TH</option>
                            <option value="VD">VD</option>
                            <option value="VDC">VDC</option>
                          </select>
                        </td>
                        <td className="px-3 py-2 text-center font-semibold">
                          <span className={avail < r.count ? "text-rose-400" : "text-emerald-400"}>
                            {avail}
                          </span>
                        </td>
                        <td className="px-3 py-2 text-center">
                          <input
                            type="number"
                            min={1}
                            max={200}
                            value={r.count}
                            onChange={(e) =>
                              setRules((prev) =>
                                prev.map((it, i) =>
                                  i === idx
                                    ? { ...it, count: Math.max(1, Number(e.target.value) || 1) }
                                    : it
                                )
                              )
                            }
                            className="w-16 h-8 rounded-lg bg-azota-canvas border border-azota-border px-2 text-center text-azota-text"
                          />
                        </td>
                        <td className="px-3 py-2 text-center">
                          <input
                            type="number"
                            step={0.05}
                            min={0.05}
                            value={r.points ?? ""}
                            onChange={(e) =>
                              setRules((prev) =>
                                prev.map((it, i) =>
                                  i === idx
                                    ? {
                                        ...it,
                                        points: e.target.value ? Number(e.target.value) : null,
                                      }
                                    : it
                                )
                              )
                            }
                            placeholder="Mặc định"
                            className="w-20 h-8 rounded-lg bg-azota-canvas border border-azota-border px-2 text-center text-azota-text"
                          />
                        </td>
                        <td className="px-2 py-2 text-right">
                          {rules.length > 1 && (
                            <button
                              type="button"
                              onClick={() => setRules((prev) => prev.filter((_, i) => i !== idx))}
                              className="p-1 text-azota-muted hover:text-rose-400"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
              <div className="text-xs text-azota-muted">
                Tổng số câu dự kiến:{" "}
                <strong className="text-azota-text">
                  {rules.reduce((acc, r) => acc + r.count, 0)} câu
                </strong>
              </div>
              <button
                type="button"
                disabled={generating || questions.length === 0}
                onClick={() => void handleGenerate()}
                className="h-10 px-5 rounded-xl bg-azota-purple hover:bg-azota-purpleHover text-xs font-semibold inline-flex items-center gap-1.5 shadow-glowPurple disabled:opacity-50"
                style={{ color: "#ffffff" }}
              >
                {generating ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Bot className="w-4 h-4" />
                )}
                <span>{generating ? "Đang sinh đề..." : "Sinh đề & Mở Editor"}</span>
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Add Question Modal */}
      {showAddModal && (
        <div role="presentation"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-sm p-4"
          onClick={() => setShowAddModal(false)}
        >
          <form
            onSubmit={(e) => void handleAddSubmit(e)}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl max-h-[88vh] rounded-2xl bg-azota-card border border-azota-border shadow-2xl flex flex-col overflow-hidden"
          >
            <div className="px-6 py-4 border-b border-azota-borderSubtle flex items-center justify-between">
              <h3 className="text-base font-bold text-azota-text">Thêm câu hỏi vào ngân hàng</h3>
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="p-1 text-azota-muted hover:text-azota-text"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="inline-flex rounded-xl bg-azota-canvas border border-azota-border p-1">
                  <button
                    type="button"
                    onClick={() => setAddMode("dsl")}
                    className={`px-3 py-1 rounded-lg text-xs font-semibold ${
                      addMode === "dsl" ? "bg-azota-purple" : "text-azota-muted"
                    }`}
                    style={addMode === "dsl" ? { color: "#ffffff" } : undefined}
                  >
                    Dán hàng loạt DSL
                  </button>
                  <button
                    type="button"
                    onClick={() => setAddMode("single")}
                    className={`px-3 py-1 rounded-lg text-xs font-semibold ${
                      addMode === "single" ? "bg-azota-purple" : "text-azota-muted"
                    }`}
                    style={addMode === "single" ? { color: "#ffffff" } : undefined}
                  >
                    Soạn nhanh 1 câu
                  </button>
                </div>

                {addMode === "dsl" && (
                  <button
                    type="button"
                    onClick={() => setDslText(SAMPLE_DSL)}
                    className="text-xs font-semibold text-azota-purple hover:underline"
                  >
                    Chèn mẫu DSL
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-medium text-azota-muted">Chuyên đề mặc định</label>
                  <input
                    value={defaultTopic}
                    onChange={(e) => setDefaultTopic(e.target.value)}
                    placeholder="VD: Hàm số & Đạo hàm"
                    className="w-full h-9 rounded-xl bg-azota-canvas border border-azota-border px-3 text-xs text-azota-text"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-azota-muted">Mức độ mặc định</label>
                  <select
                    value={defaultLevel}
                    onChange={(e) => setDefaultLevel(e.target.value as CognitiveLevel)}
                    className="w-full h-9 rounded-xl bg-azota-canvas border border-azota-border px-3 text-xs text-azota-text"
                  >
                    <option value="NB">Nhận biết (NB)</option>
                    <option value="TH">Thông hiểu (TH)</option>
                    <option value="VD">Vận dụng (VD)</option>
                    <option value="VDC">Vận dụng cao (VDC)</option>
                  </select>
                </div>
              </div>

              {addMode === "dsl" ? (
                <textarea
                  rows={10}
                  value={dslText}
                  onChange={(e) => setDslText(e.target.value)}
                  placeholder="Dán nội dung DSL (hỗ trợ [NB]/[TH]/[VD]/[VDC], *A. cho đáp án đúng, *a) Đúng, !b) Sai, Đáp án: ...)"
                  className="w-full rounded-xl bg-azota-canvas border border-azota-border p-3 font-mono text-xs text-azota-text"
                />
              ) : (
                <div className="space-y-3">
                  <div className="grid grid-cols-2 gap-3">
                    <select
                      value={sType}
                      onChange={(e) => setSType(e.target.value as QuestionType)}
                      className="h-9 rounded-xl bg-azota-canvas border border-azota-border px-3 text-xs text-azota-text"
                    >
                      <option value="mcq">Trắc nghiệm 1 đáp án</option>
                      <option value="true_false">Đúng / Sai</option>
                      <option value="short_answer">Trả lời ngắn</option>
                      <option value="essay">Tự luận</option>
                    </select>
                    <input
                      type="number"
                      step={0.05}
                      value={sPoints}
                      onChange={(e) => setSPoints(e.target.value)}
                      placeholder="Điểm (VD: 0.25)"
                      className="h-9 rounded-xl bg-azota-canvas border border-azota-border px-3 text-xs text-azota-text"
                    />
                  </div>
                  <textarea
                    rows={3}
                    required
                    value={sStem}
                    onChange={(e) => setSStem(e.target.value)}
                    placeholder="Nội dung câu hỏi (hỗ trợ LaTeX $...$)"
                    className="w-full rounded-xl bg-azota-canvas border border-azota-border p-3 text-xs text-azota-text"
                  />

                  {sType === "mcq" && (
                    <div className="space-y-2">
                      {sOpts.map((o, i) => (
                        <div key={o.key} className="flex items-center gap-2">
                          <input
                            type="radio"
                            name="mcq-correct"
                            checked={o.is_correct}
                            onChange={() =>
                              setSOpts((prev) =>
                                prev.map((it, idx) => ({ ...it, is_correct: idx === i }))
                              )
                            }
                            className="accent-emerald-500"
                          />
                          <span className="font-bold text-xs text-azota-text w-4">{o.key}.</span>
                          <input
                            value={o.text}
                            onChange={(e) =>
                              setSOpts((prev) =>
                                prev.map((it, idx) =>
                                  idx === i ? { ...it, text: e.target.value } : it
                                )
                              )
                            }
                            placeholder={`Đáp án ${o.key}`}
                            className="flex-1 h-8 rounded-lg bg-azota-canvas border border-azota-border px-2.5 text-xs text-azota-text"
                          />
                        </div>
                      ))}
                    </div>
                  )}

                  {sType === "true_false" && (
                    <div className="space-y-2">
                      {sSubs.map((s, i) => (
                        <div key={s.key} className="flex items-center gap-2">
                          <span className="font-bold text-xs text-azota-text w-4">{s.key})</span>
                          <input
                            value={s.text}
                            onChange={(e) =>
                              setSSubs((prev) =>
                                prev.map((it, idx) =>
                                  idx === i ? { ...it, text: e.target.value } : it
                                )
                              )
                            }
                            placeholder={`Phát biểu ${s.key}`}
                            className="flex-1 h-8 rounded-lg bg-azota-canvas border border-azota-border px-2.5 text-xs text-azota-text"
                          />
                          <select
                            value={s.answer ? "true" : "false"}
                            onChange={(e) =>
                              setSSubs((prev) =>
                                prev.map((it, idx) =>
                                  idx === i ? { ...it, answer: e.target.value === "true" } : it
                                )
                              )
                            }
                            className="h-8 rounded-lg bg-azota-canvas border border-azota-border px-2 text-xs text-azota-text"
                          >
                            <option value="true">Đúng</option>
                            <option value="false">Sai</option>
                          </select>
                        </div>
                      ))}
                    </div>
                  )}

                  {sType === "short_answer" && (
                    <input
                      value={sShortAns}
                      onChange={(e) => setSShortAns(e.target.value)}
                      placeholder="Các đáp án chấp nhận (ngăn bởi ; hoặc |)"
                      className="w-full h-9 rounded-xl bg-azota-canvas border border-azota-border px-3 text-xs text-azota-text"
                    />
                  )}

                  <textarea
                    rows={2}
                    value={sExplanation}
                    onChange={(e) => setSExplanation(e.target.value)}
                    placeholder="Lời giải (tùy chọn)"
                    className="w-full rounded-xl bg-azota-canvas border border-azota-border p-2.5 text-xs text-azota-text"
                  />
                </div>
              )}
            </div>

            <div className="px-6 py-4 border-t border-azota-borderSubtle flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="h-9 px-4 rounded-xl bg-azota-pill border border-azota-border text-xs text-azota-text"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={submittingAdd}
                className="h-9 px-5 rounded-xl bg-azota-purple hover:bg-azota-purpleHover text-xs font-semibold disabled:opacity-50"
                style={{ color: "#ffffff" }}
              >
                {submittingAdd ? "Đang thêm..." : "Lưu câu hỏi"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Import from Exam Modal */}
      {showImportExam && (
        <div role="presentation"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-sm p-4"
          onClick={() => setShowImportExam(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl bg-azota-card border border-azota-border p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-azota-text">Nhập câu hỏi từ đề thi</h3>
              <button
                type="button"
                onClick={() => setShowImportExam(false)}
                className="p-1 text-azota-muted hover:text-azota-text"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-3">
              <div className="space-y-1">
                <label className="text-xs font-medium text-azota-muted">Chọn đề thi của bạn</label>
                <select
                  value={pickedExamId}
                  onChange={(e) => setPickedExamId(e.target.value)}
                  className="w-full h-10 rounded-xl bg-azota-canvas border border-azota-border px-3 text-xs text-azota-text"
                >
                  <option value="">-- Chọn đề thi --</option>
                  {myExams.map((ex) => (
                    <option key={ex.id} value={ex.id}>
                      {ex.title} ({ex.total_questions} câu)
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <input
                  value={defaultTopic}
                  onChange={(e) => setDefaultTopic(e.target.value)}
                  placeholder="Chuyên đề (tùy chọn)"
                  className="h-9 rounded-xl bg-azota-canvas border border-azota-border px-3 text-xs text-azota-text"
                />
                <select
                  value={defaultLevel}
                  onChange={(e) => setDefaultLevel(e.target.value as CognitiveLevel)}
                  className="h-9 rounded-xl bg-azota-canvas border border-azota-border px-3 text-xs text-azota-text"
                >
                  <option value="NB">NB</option>
                  <option value="TH">TH</option>
                  <option value="VD">VD</option>
                  <option value="VDC">VDC</option>
                </select>
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowImportExam(false)}
                className="h-9 px-4 rounded-xl bg-azota-pill border border-azota-border text-xs text-azota-text"
              >
                Hủy
              </button>
              <button
                type="button"
                disabled={!pickedExamId || importingExam}
                onClick={() => void handleImportFromExam()}
                className="h-9 px-4 rounded-xl bg-azota-purple hover:bg-azota-purpleHover text-xs font-semibold disabled:opacity-50"
                style={{ color: "#ffffff" }}
              >
                {importingExam ? "Đang nhập..." : "Nhập câu hỏi"}
              </button>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}

export default function BankDetailPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center text-sm text-azota-muted">
          Đang tải ngân hàng câu hỏi...
        </div>
      }
    >
      <BankDetailInner />
    </Suspense>
  );
}
