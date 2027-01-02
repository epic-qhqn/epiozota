"use client";

import { Archive, Download, FileDown, Loader2, Printer, Shuffle } from "lucide-react";
import { useParams } from "next/navigation";
import React, { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { AppShell } from "@/components/layout/AppShell";
import { RichSegments } from "@/components/exam/RichContent";
import { seededShuffle } from "@/lib/exam/shuffle";
import type { ExamDTO, GroupDTO, QuestionDTO } from "@/lib/types";

interface ShuffledPaper {
  code: string;
  groups: GroupDTO[];
  answerKey: { section: string; number: number; type: string; answer: string }[];
}

function buildShuffledPaper(exam: ExamDTO, code: string, seedOffset: number, resetPerSection: boolean): ShuffledPaper {
  const letters = ["A", "B", "C", "D", "E", "F", "G", "H"];
  const seedBase = seedOffset * 997 + code.split("").reduce((acc, ch) => acc + ch.charCodeAt(0) * 13, 0);
  const groupsOut: GroupDTO[] = [];
  const answerKey: ShuffledPaper["answerKey"] = [];
  let runningNum = 0;

  exam.groups.forEach((g, gi) => {
    if (resetPerSection) runningNum = 0;
    const qs = g.fixed_order ? g.questions : seededShuffle(g.questions, seedBase + gi * 31);
    const mappedQs: QuestionDTO[] = qs.map((q, qi) => {
      runningNum += 1;
      const disp = String(runningNum);
      if (q.type === "mcq" && q.options.length > 0) {
        const shuffledOpts = seededShuffle(q.options, seedBase + gi * 101 + qi * 17).map((o, oi) => ({
          ...o,
          key: letters[oi] || o.key,
        }));
        const corr = shuffledOpts.find((o) => o.is_correct)?.key || "";
        answerKey.push({ section: g.title, number: runningNum, type: "MCQ", answer: corr });
        return { ...q, display_number: disp, options: shuffledOpts };
      }
      if (q.type === "true_false") {
        const ansStr = q.sub_items
          .map((s) => `${s.key}:${s.answer === true ? "Đ" : s.answer === false ? "S" : "?"}`)
          .join(" ");
        answerKey.push({ section: g.title, number: runningNum, type: "Đ/S", answer: ansStr });
        return { ...q, display_number: disp };
      }
      if (q.type === "short_answer") {
        answerKey.push({
          section: g.title,
          number: runningNum,
          type: "TLN",
          answer: q.accepted_answers.join(" / "),
        });
        return { ...q, display_number: disp };
      }
      answerKey.push({ section: g.title, number: runningNum, type: "TL", answer: "(Tự luận)" });
      return { ...q, display_number: disp };
    });
    groupsOut.push({ ...g, questions: mappedQs });
  });

  return { code, groups: groupsOut, answerKey };
}

export default function ShuffleExamPage() {
  const params = useParams<{ id: string }>();
  const [exam, setExam] = useState<ExamDTO | null>(null);
  const [count, setCount] = useState(2);
  const [useCustomCodes, setUseCustomCodes] = useState(false);
  const [customCodesText, setCustomCodesText] = useState("101, 102, 103, 104");
  const [resetPerSection, setResetPerSection] = useState(true);
  const [includeAnswerKey, setIncludeAnswerKey] = useState(true);
  const [highlightAnswers, setHighlightAnswers] = useState(false);
  const [schoolName, setSchoolName] = useState("");
  const [exportingMode, setExportingMode] = useState<null | "single_docx" | "zip_per_code">(null);
  const [activeIdx, setActiveIdx] = useState(0);

  useEffect(() => {
    fetch(`/api/exams/${params.id}?edit=1`)
      .then((r) => r.json())
      .then((d) => setExam(d.exam || null))
      .catch(() => {});
  }, [params.id]);

  const papers = useMemo(() => {
    if (!exam) return [];
    const customList = customCodesText
      .split(/[\s,;]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    const n = Math.max(1, Math.min(20, count));
    const codes = useCustomCodes && customList.length > 0
      ? customList.slice(0, 20)
      : Array.from({ length: n }, (_, i) => String(101 + i));
    return codes.map((code, idx) => buildShuffledPaper(exam, code, idx + 1, resetPerSection));
  }, [exam, count, useCustomCodes, customCodesText, resetPerSection]);

  const currentPaper = papers[Math.min(activeIdx, Math.max(0, papers.length - 1))];

  const downloadDocx = async (mode: "single_docx" | "zip_per_code") => {
    if (!exam || !papers.length) return;
    setExportingMode(mode);
    try {
      const res = await fetch(`/api/exams/${exam.id}/export-docx`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          papers: papers.map((p) => ({
            code: p.code,
            groups: p.groups,
            answerKey: p.answerKey,
          })),
          include_answer_key: includeAnswerKey,
          highlight_answers: highlightAnswers,
          output_mode: mode,
          school_name: schoolName,
        }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({ error: "Không xuất được file Word." }));
        toast.error(err.error || "Không xuất được file Word.");
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `de-tron-${exam.code}.${mode === "zip_per_code" ? "zip" : "docx"}`;
      a.click();
      URL.revokeObjectURL(url);
      toast.success(
        mode === "zip_per_code"
          ? `Đã xuất ${papers.length} mã đề (.zip).`
          : `Đã xuất file Word gộp (${papers.length} mã đề).`
      );
    } catch {
      toast.error("Lỗi kết nối khi xuất file Word.");
    } finally {
      setExportingMode(null);
    }
  };

  const downloadAnswerCsv = () => {
    if (!papers.length) return;
    const rows = [["MaDe", "Phan", "Cau", "Loai", "DapAn"].join(",")];
    for (const p of papers) {
      for (const a of p.answerKey) {
        rows.push(
          [p.code, `"${a.section.replace(/"/g, '""')}"`, a.number, a.type, `"${a.answer.replace(/"/g, '""')}"`].join(",")
        );
      }
    }
    const blob = new Blob(["\uFEFF" + rows.join("\n")], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `bang-dap-an-${exam?.code || "epiozota"}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const downloadTxt = () => {
    if (!papers.length) return;
    const chunks = papers.map((p) => {
      const lines = [`=== MÃ ĐỀ ${p.code} - ${exam?.title || ""} ===`];
      for (const g of p.groups) {
        lines.push("", g.title);
        for (const q of g.questions) {
          lines.push(`Câu ${q.display_number}. ${q.stem_text}`);
          for (const o of q.options) lines.push(`${o.key}. ${o.text}`);
          for (const s of q.sub_items) lines.push(`${s.key}) ${s.text}`);
        }
      }
      lines.push("", "--- ĐÁP ÁN ---");
      lines.push(p.answerKey.map((k) => `${k.number}:${k.answer}`).join(" | "));
      return lines.join("\n");
    });
    const blob = new Blob([chunks.join("\n\n\n")], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `de-tron-${exam?.code || "epiozota"}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <AppShell backHref={`/exams/${params.id}/actions`} backLabel="Quay lại">
      <div className="max-w-6xl mx-auto px-3.5 sm:px-6 py-5 sm:py-7 space-y-6 print:p-0">
        <div className="print:hidden">
          <h1 className="text-xl font-bold text-azota-text">Trộn đề và tải xuống</h1>
          {exam && (
            <p className="text-xs text-azota-muted mt-1">
              Tên đề thi: <span className="text-azota-text">{exam.title}</span> - Mã đề gốc:{" "}
              <span className="font-mono text-purple-700 dark:text-purple-300">{exam.code}</span>
            </p>
          )}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_240px] gap-6 items-start">
          <div className="space-y-5">
            {/* Config card */}
            <section className="print:hidden rounded-3xl bg-azota-card border border-azota-border p-5 space-y-4">
              <h2 className="text-sm font-semibold text-azota-text">Cấu hình chung</h2>
              <div className="flex flex-wrap items-center justify-between gap-4">
                <span className="text-xs text-azota-muted">Số lượng đề đảo</span>
                <input
                  type="number"
                  min={1}
                  max={20}
                  value={count}
                  onChange={(e) => setCount(Math.max(1, Math.min(20, Number(e.target.value) || 1)))}
                  disabled={useCustomCodes}
                  className="w-28 h-10 rounded-xl bg-azota-canvas border border-azota-border px-3 text-sm text-azota-text disabled:opacity-50"
                />
              </div>
              <div className="flex items-center justify-between gap-4 pt-2 border-t border-azota-borderSubtle">
                <span className="text-xs text-azota-muted">Nhập mã đề tùy chỉnh</span>
                <button
                  type="button"
                  onClick={() => setUseCustomCodes((v) => !v)}
                  className={`w-11 h-6 rounded-full transition relative ${
                    useCustomCodes ? "bg-azota-purple" : "bg-slate-600"
                  }`}
                >
                  <span
                    className={`absolute top-0.5 w-5 h-5 rounded-full bg-white transition ${
                      useCustomCodes ? "left-[22px]" : "left-0.5"
                    }`}
                  />
                </button>
              </div>
              {useCustomCodes && (
                <input
                  value={customCodesText}
                  onChange={(e) => setCustomCodesText(e.target.value)}
                  placeholder="VD: 101, 102, 201, 202"
                  className="w-full h-10 rounded-xl bg-azota-canvas border border-azota-border px-3 text-sm text-azota-text font-mono"
                />
              )}
              <div className="flex items-center justify-between gap-4 pt-2 border-t border-azota-borderSubtle">
                <span className="text-xs text-azota-muted">Các phần bắt đầu từ câu 1</span>
                <button
                  type="button"
                  onClick={() => setResetPerSection((v) => !v)}
                  className={`w-11 h-6 rounded-full transition relative ${
                    resetPerSection ? "bg-azota-purple" : "bg-slate-600"
                  }`}
                >
                  <span
                    className={`absolute top-0.5 w-5 h-5 rounded-full bg-white transition ${
                      resetPerSection ? "left-[22px]" : "left-0.5"
                    }`}
                  />
                </button>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-4 pt-2 border-t border-azota-borderSubtle">
                <span className="text-xs text-azota-muted">Tên trường / đơn vị (tùy chọn)</span>
                <input
                  value={schoolName}
                  onChange={(e) => setSchoolName(e.target.value)}
                  placeholder="VD: THPT Nguyễn Du"
                  className="w-full sm:w-64 h-9 rounded-xl bg-azota-canvas border border-azota-border px-3 text-xs text-azota-text"
                />
              </div>
              <div className="flex items-center justify-between gap-4 pt-2 border-t border-azota-borderSubtle">
                <span className="text-xs text-azota-muted">Kèm bảng đáp án cuối file Word</span>
                <button
                  type="button"
                  onClick={() => setIncludeAnswerKey((v) => !v)}
                  className={`w-11 h-6 rounded-full transition relative ${
                    includeAnswerKey ? "bg-azota-purple" : "bg-slate-600"
                  }`}
                >
                  <span
                    className={`absolute top-0.5 w-5 h-5 rounded-full bg-white transition ${
                      includeAnswerKey ? "left-[22px]" : "left-0.5"
                    }`}
                  />
                </button>
              </div>
              <div className="flex items-center justify-between gap-4 pt-2 border-t border-azota-borderSubtle">
                <span className="text-xs text-azota-muted">Đánh dấu đáp án đúng (bản giáo viên)</span>
                <button
                  type="button"
                  onClick={() => setHighlightAnswers((v) => !v)}
                  className={`w-11 h-6 rounded-full transition relative ${
                    highlightAnswers ? "bg-azota-purple" : "bg-slate-600"
                  }`}
                >
                  <span
                    className={`absolute top-0.5 w-5 h-5 rounded-full bg-white transition ${
                      highlightAnswers ? "left-[22px]" : "left-0.5"
                    }`}
                  />
                </button>
              </div>
            </section>

            {/* Live shuffled exam preview */}
            {currentPaper && (
              <section className="rounded-3xl bg-azota-card border border-azota-border p-5 space-y-4 print:border-0 print:bg-white print:text-black">
                <div className="print:hidden flex flex-wrap items-center gap-2">
                  {papers.map((p, idx) => (
                    <button
                      key={p.code}
                      type="button"
                      onClick={() => setActiveIdx(idx)}
                      className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold border transition ${
                        idx === activeIdx
                          ? "bg-azota-purple text-white border-azota-purple"
                          : "bg-azota-canvas text-azota-muted border-azota-border hover:text-azota-text"
                      }`}
                    >
                      Mã đề {p.code}
                    </button>
                  ))}
                </div>

                <div className="space-y-4 text-sm">
                  <div className="text-center border-b border-azota-borderSubtle pb-3 print:border-black">
                    <div className="font-bold text-base">{exam?.title}</div>
                    <div className="text-xs text-azota-muted font-mono print:text-black">
                      Mã đề: {currentPaper.code} - Thời gian: {exam?.duration_min} phút
                    </div>
                  </div>
                  {currentPaper.groups.map((g) => (
                    <div key={g.id} className="space-y-2.5">
                      <div className="font-semibold text-purple-700 dark:text-purple-200 print:text-black">{g.title}</div>
                      {g.questions.map((q) => (
                        <div key={`${currentPaper.code}-${q.id}`} className="space-y-1 pl-2">
                          <div>
                            <span className="font-bold">Câu {q.display_number}.</span>{" "}
                            <RichSegments segments={q.stem_segments} fallbackText={q.stem_text} />
                          </div>
                          {q.options.length > 0 && (
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1 pl-3 text-xs">
                              {q.options.map((o, oi) => (
                                <div key={`${o.key}-${oi}`}>
                                  <strong>{o.key}.</strong>{" "}
                                  <RichSegments segments={o.segments} fallbackText={o.text} />
                                </div>
                              ))}
                            </div>
                          )}
                          {q.sub_items.length > 0 && (
                            <div className="space-y-0.5 pl-3 text-xs">
                              {q.sub_items.map((s, si) => (
                                <div key={`${s.key}-${si}`}>
                                  <strong>{s.key})</strong>{" "}
                                  <RichSegments segments={s.segments} fallbackText={s.text} />
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  ))}
                </div>
              </section>
            )}
          </div>

          {/* Sticky right actions sidebar */}
          <aside className="print:hidden sticky top-20 rounded-3xl bg-azota-card border border-azota-border p-4 space-y-2.5">
            <div className="text-[11px] font-bold  text-azota-muted px-1">
              Xuất bản ({papers.length} mã đề)
            </div>
            <button
              type="button"
              onClick={() => downloadDocx("single_docx")}
              disabled={!papers.length || exportingMode !== null}
              className="w-full h-10 rounded-xl bg-azota-purple hover:bg-azota-purpleHover text-xs font-semibold text-white inline-flex items-center justify-center gap-2 shadow-glowPurple disabled:opacity-50"
            >
              {exportingMode === "single_docx" ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <FileDown className="w-4 h-4" />
              )}
              <span>Tải file Word (.docx)</span>
            </button>
            <button
              type="button"
              onClick={() => downloadDocx("zip_per_code")}
              disabled={!papers.length || exportingMode !== null}
              className="w-full h-10 rounded-xl bg-azota-canvas hover:bg-azota-pill border border-azota-border text-xs font-medium text-azota-text inline-flex items-center justify-center gap-2 disabled:opacity-50"
            >
              {exportingMode === "zip_per_code" ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Archive className="w-4 h-4 text-amber-700 dark:text-amber-300" />
              )}
              <span>Tải ZIP từng mã đề (.zip)</span>
            </button>
            <button
              type="button"
              onClick={downloadAnswerCsv}
              disabled={!papers.length}
              className="w-full h-10 rounded-xl bg-azota-canvas hover:bg-azota-pill border border-azota-border text-xs font-medium text-azota-text inline-flex items-center justify-center gap-2 disabled:opacity-50"
            >
              <Download className="w-4 h-4 text-emerald-700 dark:text-emerald-300" /> Bảng đáp án (.csv)
            </button>
            <button
              type="button"
              onClick={downloadTxt}
              disabled={!papers.length}
              className="w-full h-10 rounded-xl bg-azota-canvas hover:bg-azota-pill border border-azota-border text-xs font-medium text-azota-text inline-flex items-center justify-center gap-2 disabled:opacity-50"
            >
              <Shuffle className="w-4 h-4 text-purple-700 dark:text-purple-300" /> Tải bộ đề đảo (.txt)
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              disabled={!papers.length}
              className="w-full h-10 rounded-xl bg-azota-canvas hover:bg-azota-pill border border-azota-border text-xs font-medium text-azota-text inline-flex items-center justify-center gap-2 disabled:opacity-50"
            >
              <Printer className="w-4 h-4 text-blue-700 dark:text-blue-300" /> In mã đề đang xem
            </button>
          </aside>
        </div>
      </div>
    </AppShell>
  );
}
