"use client";

import { Check, Folder, Loader2, Shuffle, X } from "lucide-react";
import React, { useEffect, useMemo, useState } from "react";
import { RichSegments } from "@/components/exam/RichContent";
import { serializeGroupsToDsl } from "@/lib/exam/dsl";
import type { ExamDTO, QuestionDTO } from "@/lib/types";

interface ExamListItem {
  id: string;
  code: string;
  title: string;
  total_questions: number;
  folder_id?: string | null;
}

interface FolderItem {
  id: string;
  name: string;
  exam_count: number;
}

export function PersonalBankModal({
  onClose,
  onInsertDsl,
}: {
  onClose: () => void;
  onInsertDsl: (snippet: string) => void;
}) {
  const [folders, setFolders] = useState<FolderItem[]>([]);
  const [exams, setExams] = useState<ExamListItem[]>([]);
  const [activeFolderId, setActiveFolderId] = useState<string>("all");
  const [selectedExamId, setSelectedExamId] = useState<string | null>(null);
  const [loadedExam, setLoadedExam] = useState<ExamDTO | null>(null);
  const [loadingExam, setLoadingExam] = useState(false);

  const [typeFilter, setTypeFilter] = useState<string>("all");
  const [levelFilter, setLevelFilter] = useState<string>("all");
  const [checkedIds, setCheckedIds] = useState<Set<string>>(new Set());
  const [randomCount, setRandomCount] = useState<number>(0);

  useEffect(() => {
    Promise.all([
      fetch("/api/folders").then((r) => r.json()).catch(() => ({ folders: [] })),
      fetch("/api/exams?scope=mine").then((r) => r.json()).catch(() => ({ exams: [] })),
    ]).then(([fd, ed]) => {
      setFolders(fd.folders || []);
      setExams(ed.exams || []);
    });
  }, []);

  const openExam = async (id: string) => {
    setSelectedExamId(id);
    setCheckedIds(new Set());
    setRandomCount(0);
    setLoadingExam(true);
    try {
      const res = await fetch(`/api/exams/${id}?edit=1`);
      const data = await res.json();
      setLoadedExam(res.ok ? data.exam || null : null);
    } finally {
      setLoadingExam(false);
    }
  };

  const visibleExams = useMemo(() => {
    if (activeFolderId === "all") return exams;
    if (activeFolderId === "root") return exams.filter((e) => !e.folder_id);
    return exams.filter((e) => e.folder_id === activeFolderId);
  }, [exams, activeFolderId]);

  const allQuestions = useMemo(() => {
    if (!loadedExam) return [] as QuestionDTO[];
    return loadedExam.groups.flatMap((g) => g.questions || []);
  }, [loadedExam]);

  const filteredQuestions = useMemo(() => {
    return allQuestions.filter((q) => {
      if (typeFilter !== "all" && q.type !== typeFilter) return false;
      if (levelFilter !== "all" && (q.cognitive_level || "") !== levelFilter) return false;
      return true;
    });
  }, [allQuestions, typeFilter, levelFilter]);

  const toggleCheck = (qid: string) => {
    setCheckedIds((prev) => {
      const next = new Set(prev);
      if (next.has(qid)) next.delete(qid);
      else next.add(qid);
      return next;
    });
  };

  const toggleAll = () => {
    if (checkedIds.size === filteredQuestions.length) {
      setCheckedIds(new Set());
    } else {
      setCheckedIds(new Set(filteredQuestions.map((q) => q.id)));
    }
  };

  const pickRandom = () => {
    const n = Math.max(0, Math.min(filteredQuestions.length, randomCount));
    if (n === 0) return;
    const pool = [...filteredQuestions];
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    setCheckedIds(new Set(pool.slice(0, n).map((q) => q.id)));
  };

  const handleInsert = () => {
    const picked = filteredQuestions.filter((q) => checkedIds.has(q.id));
    if (!picked.length || !loadedExam) return;
    const { dsl } = serializeGroupsToDsl(
      [
        {
          id: "picked",
          order_index: 1,
          title: `Câu hỏi chọn từ: ${loadedExam.title}`,
          subtitle: "",
          passage_text: "",
          passage_segments: [],
          passage_tables: [],
          question_type_hint: null,
          fixed_order: false,
          questions: picked,
        },
      ],
      loadedExam.tables_manifest || {}
    );
    onInsertDsl(`\n\n${dsl}\n`);
    onClose();
  };

  return (
    <div role="presentation"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-5xl h-[82vh] rounded-3xl bg-azota-card border border-azota-border shadow-2xl flex flex-col overflow-hidden"
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-azota-borderSubtle flex items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-bold text-azota-text">Chọn từ ngân hàng cá nhân</h2>
            <p className="text-xs text-azota-muted mt-0.5">
              Mở thư mục, chọn đề rồi tick câu cần chèn hoặc nhập số câu lấy ngẫu nhiên.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-xl text-azota-muted hover:text-azota-text hover:bg-white/5"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 min-h-0 grid grid-cols-1 md:grid-cols-[270px_minmax(0,1fr)]">
          {/* Left: folders & exams */}
          <div className="border-b md:border-b-0 md:border-r border-azota-borderSubtle overflow-y-auto p-3 space-y-3 bg-azota-canvas/40">
            <div className="space-y-1">
              <button
                type="button"
                onClick={() => setActiveFolderId("all")}
                className={`w-full flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-medium transition ${
                  activeFolderId === "all"
                    ? "bg-azota-purple/20 text-purple-700 dark:text-purple-200 border border-azota-purple/40"
                    : "text-azota-muted hover:bg-azota-cardHover border border-transparent"
                }`}
              >
                <Folder className="w-3.5 h-3.5" /> Tất cả đề ({exams.length})
              </button>
              <button
                type="button"
                onClick={() => setActiveFolderId("root")}
                className={`w-full flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-medium transition ${
                  activeFolderId === "root"
                    ? "bg-azota-purple/20 text-purple-700 dark:text-purple-200 border border-azota-purple/40"
                    : "text-azota-muted hover:bg-azota-cardHover border border-transparent"
                }`}
              >
                <Folder className="w-3.5 h-3.5 text-slate-400" /> Ngoài thư mục
              </button>
              {folders.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setActiveFolderId(f.id)}
                  className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-xs font-medium transition ${
                    activeFolderId === f.id
                      ? "bg-azota-purple/20 text-purple-700 dark:text-purple-200 border border-azota-purple/40"
                      : "text-azota-muted hover:bg-azota-cardHover border border-transparent"
                  }`}
                >
                  <span className="inline-flex items-center gap-2 truncate">
                    <Folder className="w-3.5 h-3.5 text-purple-400 shrink-0" />
                    <span className="truncate">{f.name}</span>
                  </span>
                  <span className="text-[10px] text-azota-muted">{f.exam_count}</span>
                </button>
              ))}
            </div>

            <div className="border-t border-azota-borderSubtle pt-2.5 space-y-1">
              <div className="px-2 text-[10px] font-bold  text-azota-muted">
                Đề thi ({visibleExams.length})
              </div>
              {visibleExams.length === 0 ? (
                <div className="px-2 py-4 text-xs text-azota-muted text-center">Chưa có đề nào.</div>
              ) : (
                visibleExams.map((ex) => (
                  <button
                    key={ex.id}
                    type="button"
                    onClick={() => openExam(ex.id)}
                    className={`w-full text-left px-3 py-2 rounded-xl text-xs transition border ${
                      selectedExamId === ex.id
                        ? "bg-azota-card border-azota-purple text-azota-text"
                        : "border-transparent text-azota-muted hover:bg-azota-cardHover"
                    }`}
                  >
                    <div className="font-medium truncate">{ex.title}</div>
                    <div className="text-[10px] text-azota-muted font-mono">
                      {ex.code} · {ex.total_questions} câu
                    </div>
                  </button>
                ))
              )}
            </div>
          </div>

          {/* Right: questions list */}
          <div className="overflow-y-auto p-4 space-y-3">
            {!selectedExamId ? (
              <div className="h-full flex flex-col items-center justify-center text-center p-8 space-y-2">
                <div className="w-12 h-12 rounded-2xl bg-azota-purple/15 text-purple-700 dark:text-purple-300 flex items-center justify-center">
                  <Folder className="w-6 h-6" />
                </div>
                <div className="text-sm font-semibold text-azota-text">Chọn một đề để xem câu hỏi</div>
                <div className="text-xs text-azota-muted max-w-sm">
                  Bấm vào thư mục bên trái, chọn đề thi để duyệt từng câu hoặc lấy ngẫu nhiên.
                </div>
              </div>
            ) : loadingExam ? (
              <div className="h-full flex items-center justify-center text-sm text-azota-muted gap-2">
                <Loader2 className="w-4 h-4 animate-spin" /> Đang tải câu hỏi...
              </div>
            ) : (
              <>
                <div className="flex items-center justify-between gap-2 pb-2 border-b border-azota-borderSubtle">
                  <span className="text-xs font-semibold text-azota-text">
                    {filteredQuestions.length} câu khớp bộ lọc · Đã chọn {checkedIds.size}
                  </span>
                  <button
                    type="button"
                    onClick={toggleAll}
                    className="text-xs text-purple-700 dark:text-purple-300 hover:underline"
                  >
                    {checkedIds.size === filteredQuestions.length && filteredQuestions.length > 0
                      ? "Bỏ chọn tất cả"
                      : "Chọn tất cả"}
                  </button>
                </div>
                <div className="space-y-2">
                  {filteredQuestions.map((q) => {
                    const checked = checkedIds.has(q.id);
                    return (
                      <button
                        key={q.id}
                        type="button"
                        onClick={() => toggleCheck(q.id)}
                        className={`w-full text-left rounded-2xl border p-3.5 flex items-start gap-3 transition ${
                          checked
                            ? "bg-azota-purple/15 border-azota-purple"
                            : "bg-azota-canvas border-azota-borderSubtle hover:border-azota-border"
                        }`}
                      >
                        <span
                          className={`mt-0.5 w-4 h-4 rounded-md border flex items-center justify-center shrink-0 ${
                            checked
                              ? "bg-azota-purple border-azota-purple text-white"
                              : "border-slate-500"
                          }`}
                        >
                          {checked && <Check className="w-3 h-3" />}
                        </span>
                        <div className="min-w-0 flex-1 space-y-1 text-xs">
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-azota-text">Câu {q.display_number}.</span>
                            <span className="px-1.5 py-0.5 rounded bg-azota-pill text-[10px] text-azota-muted">
                              {q.type}
                            </span>
                            {q.cognitive_level && (
                              <span className="px-1.5 py-0.5 rounded bg-blue-500/20 text-[10px] text-blue-700 dark:text-blue-300">
                                {q.cognitive_level}
                              </span>
                            )}
                          </div>
                          <div className="text-azota-text line-clamp-2">
                            <RichSegments segments={q.stem_segments} fallbackText={q.stem_text} />
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </>
            )}
          </div>
        </div>

        {/* Footer filter & random pick bar */}
        <div className="px-5 py-3.5 border-t border-azota-borderSubtle bg-azota-canvas/60 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="text-azota-muted font-medium">Bộ lọc</span>
            <select
              value={levelFilter}
              onChange={(e) => setLevelFilter(e.target.value)}
              className="h-9 rounded-xl bg-azota-card border border-azota-border px-2.5 text-azota-text"
            >
              <option value="all">Mọi độ khó</option>
              <option value="NB">Nhận biết (NB)</option>
              <option value="TH">Thông hiểu (TH)</option>
              <option value="VD">Vận dụng (VD)</option>
              <option value="VDC">Vận dụng cao (VDC)</option>
            </select>
            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
              className="h-9 rounded-xl bg-azota-card border border-azota-border px-2.5 text-azota-text"
            >
              <option value="all">Mọi loại câu</option>
              <option value="mcq">Trắc nghiệm</option>
              <option value="true_false">Đúng / Sai</option>
              <option value="short_answer">Trả lời ngắn</option>
              <option value="essay">Tự luận</option>
            </select>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="text-azota-muted">Lấy ngẫu nhiên</span>
            <input
              type="number"
              min={0}
              max={filteredQuestions.length || 100}
              value={randomCount}
              onChange={(e) => setRandomCount(Math.max(0, Number(e.target.value) || 0))}
              className="w-16 h-9 rounded-xl bg-azota-card border border-azota-border px-2 text-center text-azota-text"
            />
            <button
              type="button"
              onClick={pickRandom}
              disabled={!filteredQuestions.length || randomCount <= 0}
              className="h-9 px-3 rounded-xl bg-azota-pill hover:bg-azota-cardHover border border-azota-border text-azota-text inline-flex items-center gap-1 disabled:opacity-40"
            >
              <Shuffle className="w-3.5 h-3.5" /> Chọn
            </button>
            <button
              type="button"
              onClick={handleInsert}
              disabled={checkedIds.size === 0}
              className="h-9 px-5 rounded-xl bg-azota-purple hover:bg-azota-purpleHover text-white font-semibold shadow-glowPurple disabled:opacity-40"
            >
              Chèn ({checkedIds.size})
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
