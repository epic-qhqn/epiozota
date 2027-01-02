"use client";

import {
  AlertTriangle,
  ArrowLeft,
  ArrowUp,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Clock,
  EyeOff,
  HelpCircle,
  Lock,
  Monitor,
  Printer,
  RotateCcw,
  Save,
  Bot,
  Trophy,
  User,
  X,
  XCircle,
} from "lucide-react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import React, { Suspense, useEffect, useMemo, useState } from "react";
import { RichSegments, RichTableView } from "@/components/exam/RichContent";
import { AppShell } from "@/components/layout/AppShell";
import { computeResultBreakdown } from "@/lib/exam/resultAnalytics";
import type { GroupDTO, QuestionDTO } from "@/lib/types";

const AiRubricPanel = dynamic(
  () => import("@/components/ai/AiRubricPanel").then((m) => m.AiRubricPanel),
  { ssr: false }
);

interface GradeDetail {
  question_id: string;
  type: string;
  earned: number | null;
  max_points: number;
  is_correct: boolean | null;
  correct_sub_count?: number;
  total_sub_count?: number;
  user_answer?: unknown;
  expected?: unknown;
  explanation_text?: string;
  teacher_note?: string;
  answer_hidden_for_retry?: boolean;
}

interface AttemptData {
  id: string;
  exam_code: string;
  exam_title: string;
  participant_name: string;
  score: number | null;
  max_score: number;
  can_show_score: boolean;
  can_show_answers: boolean;
  can_show_transcript?: boolean;
  duration_seconds: number | null;
  correct_count: number | null;
  total_questions: number;
  reset_numbering_per_group: boolean;
  hide_leaderboard?: boolean;
  lab_mode?: boolean;
  groups: GroupDTO[];
  violation_count: number;
  teacher_comment?: string;
  graded_at?: string | null;
  has_ungraded_essay?: boolean;
  submitted_at: string;
  details: GradeDetail[];
  is_owner: boolean;
}

type AnswerFilter = "all" | "correct" | "wrong" | "unanswered";

function formatDurationVi(sec: number | null): string {
  if (sec === null || !Number.isFinite(sec) || sec < 0) return "Chưa rõ";
  const mins = Math.floor(sec / 60);
  const rem = sec % 60;
  if (mins === 0) return `${rem} giây`;
  return `${mins} phút ${rem} giây`;
}

function toRoman(num: number): string {
  const pairs: Array<[number, string]> = [
    [10, "X"],
    [9, "IX"],
    [5, "V"],
    [4, "IV"],
    [1, "I"],
  ];
  let n = Math.max(1, num);
  let out = "";
  for (const [val, sym] of pairs) {
    while (n >= val) {
      out += sym;
      n -= val;
    }
  }
  return out;
}

function isDetailUnanswered(d?: GradeDetail): boolean {
  if (!d) return true;
  if (d.type === "mcq") return !d.user_answer;
  if (d.type === "true_false") {
    const obj = (d.user_answer && typeof d.user_answer === "object"
      ? (d.user_answer as Record<string, unknown>)
      : {}) as Record<string, unknown>;
    return !Object.values(obj).some((v) => v === true || v === false);
  }
  return !(typeof d.user_answer === "string" && d.user_answer.trim().length > 0);
}

function ResultPageInner() {
  const params = useParams<{ code: string; attemptId: string }>();
  const router = useRouter();
  const searchParams = useSearchParams();
  const [attempt, setAttempt] = useState<AttemptData | null>(null);
  const [error, setError] = useState("");
  const [viewMode, setViewMode] = useState<"summary" | "answers">("summary");
  const [filter, setFilter] = useState<AnswerFilter>("all");
  const [activeGroupIdx, setActiveGroupIdx] = useState(0);
  const [expandedGroupBanner, setExpandedGroupBanner] = useState(false);

  // Teacher manual grading state
  const [gradeInputs, setGradeInputs] = useState<Record<string, string>>({});
  const [noteInputs, setNoteInputs] = useState<Record<string, string>>({});
  const [teacherComment, setTeacherComment] = useState("");
  const [savingGrade, setSavingGrade] = useState(false);
  const [gradeToast, setGradeToast] = useState("");
  const [nextUngradedId, setNextUngradedId] = useState<string | null>(null);
  const [showPracticeModal, setShowPracticeModal] = useState(false);
  const [practiceIdx, setPracticeIdx] = useState(0);
  const [practicePick, setPracticePick] = useState<string>("");
  const [practiceTf, setPracticeTf] = useState<Record<string, boolean>>({});
  const [practiceChecked, setPracticeChecked] = useState(false);
  const [practiceSolvedIds, setPracticeSolvedIds] = useState<string[]>([]);
  const [leaderboard, setLeaderboard] = useState<
    { rank: number; attempt_id: string; participant_name: string; score: number; max_score: number; duration_seconds: number | null }[]
  >([]);

  useEffect(() => {
    fetch(`/api/attempts/${params.attemptId}`)
      .then(async (r) => {
        const d = await r.json();
        if (!r.ok) throw new Error(d.error || "Không tải được kết quả.");
        const att = d.attempt as AttemptData;
        setAttempt(att);
        setTeacherComment(att.teacher_comment || "");
        const gInit: Record<string, string> = {};
        const nInit: Record<string, string> = {};
        for (const det of att.details || []) {
          gInit[det.question_id] = String(det.earned ?? 0);
          nInit[det.question_id] = det.teacher_note || "";
        }
        setGradeInputs(gInit);
        setNoteInputs(nInit);
        if (att.is_owner && searchParams.get("grade") === "1") {
          setViewMode("answers");
        }
        if (att.is_owner) {
          fetch(`/api/exams/${att.exam_code}/attempts`)
            .then((ar) => (ar.ok ? ar.json() : null))
            .then((ad) => {
              if (ad && Array.isArray(ad.attempts)) {
                const next = ad.attempts.find(
                  (x: { id: string; needs_grading?: boolean }) =>
                    x.needs_grading && x.id !== att.id
                );
                setNextUngradedId(next ? next.id : null);
              }
            })
            .catch(() => {});
        }
        if ((!att.hide_leaderboard || att.is_owner) && att.can_show_score) {
          fetch(`/api/exams/${att.exam_code}/leaderboard`)
            .then(async (lr) => {
              if (!lr.ok) return;
              const ld = await lr.json();
              setLeaderboard(Array.isArray(ld.leaderboard) ? ld.leaderboard.slice(0, 10) : []);
            })
            .catch(() => {});
        }
      })
      .catch((e) => setError(e.message));
  }, [params.attemptId, searchParams]);

  const handleSaveGrades = async (goNext = false) => {
    if (!attempt || !attempt.is_owner) return;
    setSavingGrade(true);
    setGradeToast("");
    setError("");
    try {
      const grades = attempt.details.map((d) => ({
        question_id: d.question_id,
        earned: Number(gradeInputs[d.question_id] ?? d.earned ?? 0),
        teacher_note: noteInputs[d.question_id] ?? "",
      }));
      const res = await fetch(`/api/attempts/${attempt.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ grades, teacher_comment: teacherComment }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Không lưu được điểm chấm.");
        return;
      }
      setAttempt((prev) =>
        prev
          ? {
              ...prev,
              score: data.score,
              teacher_comment: data.teacher_comment,
              graded_at: data.graded_at,
              has_ungraded_essay: false,
              details: data.details,
            }
          : prev
      );
      if (goNext && nextUngradedId) {
        router.push(`/exam/${attempt.exam_code}/result/${nextUngradedId}?grade=1`);
        return;
      }
      setGradeToast("Đã lưu điểm chấm và nhận xét thành công.");
      setTimeout(() => setGradeToast(""), 3000);
    } finally {
      setSavingGrade(false);
    }
  };

  const detailById = useMemo(() => {
    const map = new Map<string, GradeDetail>();
    if (attempt) {
      for (const d of attempt.details) map.set(d.question_id, d);
    }
    return map;
  }, [attempt]);

  const groupMeta = useMemo(() => {
    if (!attempt || !attempt.groups?.length) return [];
    let running = 0;
    return attempt.groups.map((g, gIdx) => {
      const numbers = g.questions.map((_, qi) => {
        running += 1;
        return attempt.reset_numbering_per_group ? qi + 1 : running;
      });
      const startNum = numbers[0] ?? 1;
      const endNum = numbers[numbers.length - 1] ?? startNum;
      return {
        group: g,
        index: gIdx,
        roman: toRoman(gIdx + 1),
        rangeLabel: startNum === endNum ? `Câu ${startNum}` : `Câu ${startNum} - ${endNum}`,
        numbers,
      };
    });
  }, [attempt]);

  const counts = useMemo(() => {
    if (!attempt) return { all: 0, correct: 0, wrong: 0, unanswered: 0 };
    let correct = 0;
    let wrong = 0;
    let unanswered = 0;
    for (const d of attempt.details) {
      if (isDetailUnanswered(d)) unanswered += 1;
      else if (d.is_correct === true) correct += 1;
      else if (d.is_correct === false) wrong += 1;
    }
    return { all: attempt.details.length, correct, wrong, unanswered };
  }, [attempt]);

  const breakdown = useMemo(() => {
    if (!attempt) return { byGroup: [], byLevel: [], practiceQuestionIds: [] };
    return computeResultBreakdown(attempt.groups, attempt.details);
  }, [attempt]);

  const practiceQuestions = useMemo(() => {
    if (!attempt || !attempt.can_show_answers) return [];
    const allowedSet = new Set(breakdown.practiceQuestionIds);
    return attempt.groups.flatMap((g) => g.questions.filter((q) => allowedSet.has(q.id)));
  }, [attempt, breakdown.practiceQuestionIds]);

  const openPracticeModal = () => {
    setPracticeIdx(0);
    setPracticePick("");
    setPracticeTf({});
    setPracticeChecked(false);
    setPracticeSolvedIds([]);
    setShowPracticeModal(true);
  };

  const evaluatePracticeCurrent = () => {
    const q = practiceQuestions[practiceIdx];
    if (!q) return;
    const d = detailById.get(q.id);
    if (!d || d.answer_hidden_for_retry) return;
    let ok = false;
    if (q.type === "mcq") {
      ok = typeof d.expected === "string" && practicePick === d.expected;
    } else if (q.type === "true_false") {
      const exp = (d.expected && typeof d.expected === "object"
        ? d.expected
        : {}) as Record<string, boolean | null>;
      ok = q.sub_items.every(
        (si) => exp[si.key] === null || exp[si.key] === undefined || practiceTf[si.key] === exp[si.key]
      );
    } else if (q.type === "short_answer") {
      const expList = Array.isArray(d.expected)
        ? d.expected.map((x) => String(x).trim().toLowerCase().replace(",", "."))
        : [];
      const userVal = practicePick.trim().toLowerCase().replace(",", ".");
      ok = Boolean(userVal && expList.includes(userVal));
    }
    setPracticeChecked(true);
    if (ok && !practiceSolvedIds.includes(q.id)) {
      setPracticeSolvedIds((prev) => [...prev, q.id]);
    }
  };

  useEffect(() => {
    if (viewMode !== "answers" || !groupMeta.length) return;
    const onScroll = () => {
      const threshold = 150;
      let current = 0;
      for (let i = 0; i < groupMeta.length; i++) {
        const el = document.getElementById(`ans-g-${groupMeta[i].group.id}`);
        if (!el) continue;
        if (el.getBoundingClientRect().top <= threshold) current = i;
      }
      setActiveGroupIdx((prev) => {
        if (prev !== current) setExpandedGroupBanner(false);
        return current;
      });
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    onScroll();
    return () => window.removeEventListener("scroll", onScroll);
  }, [viewMode, groupMeta]);

  const matchesFilter = (d?: GradeDetail): boolean => {
    if (filter === "all") return true;
    if (filter === "unanswered") return isDetailUnanswered(d);
    if (filter === "correct") return d?.is_correct === true;
    if (filter === "wrong") return d?.is_correct === false && !isDetailUnanswered(d);
    return true;
  };

  const renderMcqReview = (q: QuestionDTO, d?: GradeDetail) => {
    const userChoice = typeof d?.user_answer === "string" ? d.user_answer : null;
    const expectedKey = typeof d?.expected === "string" ? d.expected : null;
    const isCorrect = d?.is_correct === true;
    const isHidden = Boolean(d?.answer_hidden_for_retry);
    const shortOpts = q.options.every((o) => (o.text || "").length < 48);

    return (
      <div className="space-y-4">
        <div className={`grid gap-2.5 ${shortOpts ? "grid-cols-1 sm:grid-cols-2" : "grid-cols-1"}`}>
          {q.options.map((opt, optIdx) => {
            const isUserPick = userChoice === opt.key;
            const isExpected = !isHidden && expectedKey === opt.key;
            let optCls = "text-azota-text";
            if (isExpected && !isUserPick) optCls = "text-emerald-600 dark:text-emerald-400 font-medium";
            if (isUserPick && isCorrect) optCls = "text-emerald-600 dark:text-emerald-400 font-semibold";
            if (isUserPick && d?.is_correct === false) optCls = "text-rose-600 dark:text-rose-400 font-semibold";
            return (
              <div key={`${opt.key}-${optIdx}`} className={`text-[14px] leading-snug ${optCls}`}>
                <span className="font-bold mr-1.5">{opt.key}.</span>
                <RichSegments segments={opt.segments} fallbackText={opt.text} />
              </div>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center justify-end gap-3 pt-1">
          {isHidden ? (
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-600 dark:text-amber-300">
              <EyeOff className="w-3.5 h-3.5" /> Đã ẩn đáp án đúng để tự làm lại
            </span>
          ) : expectedKey ? (
            <span
              className={`text-xs sm:text-sm font-bold ${
                isCorrect ? "text-emerald-600 dark:text-emerald-400" : "text-rose-600 dark:text-rose-400"
              }`}
            >
              Đáp án đúng: {expectedKey}
            </span>
          ) : null}

          <div
            className={`inline-flex items-center gap-3 px-4 py-2 rounded-lg border bg-azota-card text-xs sm:text-sm font-semibold ${
              isCorrect
                ? "border-emerald-500"
                : d?.is_correct === false
                ? "border-rose-500"
                : "border-azota-border"
            }`}
          >
            {q.options.map((opt) => {
              const picked = userChoice === opt.key;
              return (
                <span
                  key={opt.key}
                  className="inline-flex items-center gap-1 text-azota-text"
                >
                  {picked && isCorrect && (
                    <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                  )}
                  {picked && d?.is_correct === false && (
                    <X className="w-4 h-4 text-rose-500 stroke-[2.5] shrink-0" />
                  )}
                  <span>{opt.key}</span>
                </span>
              );
            })}
          </div>
        </div>
      </div>
    );
  };

  const renderTrueFalseReview = (q: QuestionDTO, d?: GradeDetail) => {
    const userMap = (d?.user_answer && typeof d.user_answer === "object"
      ? (d.user_answer as Record<string, boolean>)
      : {}) as Record<string, boolean>;
    const expectedMap = (d?.expected && typeof d.expected === "object"
      ? (d.expected as Record<string, boolean | null>)
      : {}) as Record<string, boolean | null>;
    const isHidden = Boolean(d?.answer_hidden_for_retry);

    return (
      <div className="space-y-2">
        {q.sub_items.map((si) => {
          const picked = userMap[si.key];
          const exp = isHidden ? null : expectedMap[si.key];
          const right = exp !== null && exp !== undefined && picked === exp;
          const wrong = exp !== null && exp !== undefined && picked !== undefined && picked !== exp;
          return (
            <div
              key={si.key}
              className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-azota-borderSubtle bg-azota-canvas/40 px-3.5 py-2.5 text-[13px]"
            >
              <div className="text-azota-text min-w-0 flex-1">
                <span className="font-semibold mr-1.5">{si.key})</span>
                <RichSegments segments={si.segments} fallbackText={si.text} />
              </div>
              <div className="flex items-center gap-2 shrink-0 text-xs">
                <span
                  className={`px-2 py-0.5 rounded-full font-medium ${
                    right
                      ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-300"
                      : wrong
                      ? "bg-rose-500/15 text-rose-600 dark:text-rose-300"
                      : "bg-azota-pill text-azota-muted"
                  }`}
                >
                  Bạn chọn: {picked === true ? "Đúng" : picked === false ? "Sai" : "Bỏ trống"}
                </span>
                {!isHidden && exp !== null && exp !== undefined && (
                  <span className="px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 font-semibold">
                    ĐA: {exp ? "Đúng" : "Sai"}
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </div>
    );
  };

  const renderTextReview = (d?: GradeDetail) => {
    const userText = typeof d?.user_answer === "string" ? d.user_answer : "";
    const isHidden = Boolean(d?.answer_hidden_for_retry);
    const expList = Array.isArray(d?.expected)
      ? d!.expected.map(String)
      : typeof d?.expected === "string"
      ? [d.expected]
      : [];

    return (
      <div className="space-y-2 text-xs sm:text-sm">
        <div className="rounded-lg bg-azota-canvas border border-azota-borderSubtle p-3">
          <div className="text-[11px] font-semibold text-azota-muted mb-1">Bài làm của bạn</div>
          <div className="text-azota-text whitespace-pre-wrap">
            {userText.trim() ? userText : <span className="italic text-azota-muted">Chưa trả lời</span>}
          </div>
        </div>
        {isHidden ? (
          <div className="text-xs text-amber-600 dark:text-amber-300 inline-flex items-center gap-1">
            <EyeOff className="w-3.5 h-3.5" /> Đã ẩn đáp án đúng để tự làm lại
          </div>
        ) : expList.length > 0 ? (
          <div className="rounded-lg bg-emerald-500/10 border border-emerald-500/25 p-3">
            <div className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 mb-0.5">
              Đáp án đúng
            </div>
            <div className="font-semibold text-emerald-700 dark:text-emerald-300">
              {expList.join(" | ")}
            </div>
          </div>
        ) : null}
      </div>
    );
  };

  const activeGroupMeta = groupMeta[activeGroupIdx];

  return (
    <AppShell backHref={`/exam/${params.code}`} backLabel="Quay lại">
      <div className="max-w-4xl mx-auto px-4 sm:px-6 py-8 space-y-6">
        {error ? (
          <div className="rounded-2xl bg-azota-card border border-azota-border p-8 text-center text-rose-500 text-sm shadow-sm">
            {error}
          </div>
        ) : !attempt ? (
          <div className="text-center text-azota-muted text-sm py-12">Đang tải kết quả...</div>
        ) : viewMode === "summary" ? (
          <div className="max-w-[560px] mx-auto space-y-4">
            {searchParams.get("lab_logout") === "1" && (
              <div className="rounded-xl bg-amber-500/10 border border-amber-500/30 px-4 py-3 text-xs text-amber-600 dark:text-amber-300 flex items-center gap-2">
                <Monitor className="w-4 h-4 shrink-0" />
                <span>Đã tự động đăng xuất tài khoản theo chế độ phòng máy.</span>
              </div>
            )}
            <div className="rounded-2xl bg-azota-card border border-azota-borderSubtle shadow-md overflow-hidden">
              <div className="p-7 text-center space-y-3 border-b border-azota-borderSubtle">
                <h1 className="text-[17px] font-bold text-azota-text">
                  Bài làm của bạn đã được gửi đi
                </h1>

                {attempt.can_show_score && attempt.score !== null ? (
                  <div className="flex items-baseline justify-center gap-2 pt-1">
                    <span className="text-sm text-azota-muted">Điểm của bạn:</span>
                    <span className="text-3xl font-bold text-azota-text tracking-tight">
                      {attempt.score}/{attempt.max_score}
                    </span>
                  </div>
                ) : (
                  <div className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-azota-canvas border border-azota-border text-xs text-azota-muted">
                    <Lock className="w-4 h-4 text-amber-500 shrink-0" />
                    <span>Chủ đề hiện chưa mở xem điểm.</span>
                  </div>
                )}

                {attempt.violation_count > 0 && (
                  <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-500/15 text-amber-600 dark:text-amber-300 text-xs">
                    <AlertTriangle className="w-3.5 h-3.5" />
                    Ghi nhận rời màn hình: {attempt.violation_count} lần
                  </div>
                )}
              </div>

              <div className="p-7 space-y-5">
                <div className="text-center text-sm font-bold text-azota-text">
                  {attempt.exam_title}
                </div>

                <div className="space-y-3.5 text-sm">
                  <div className="flex items-center justify-between gap-4">
                    <span className="inline-flex items-center gap-2.5 text-azota-muted">
                      <User className="w-4 h-4" />
                      Thí sinh
                    </span>
                    <span className="font-bold text-azota-text">{attempt.participant_name}</span>
                  </div>

                  <div className="flex items-center justify-between gap-4">
                    <span className="inline-flex items-center gap-2.5 text-azota-muted">
                      <Clock className="w-4 h-4" />
                      Thời gian làm bài
                    </span>
                    <span className="font-bold text-azota-text">
                      {formatDurationVi(attempt.duration_seconds)}
                    </span>
                  </div>

                  {attempt.correct_count !== null && (
                    <div className="flex items-center justify-between gap-4">
                      <span className="inline-flex items-center gap-2.5 text-azota-muted">
                        <CheckCircle2 className="w-4 h-4" />
                        Số câu đúng
                      </span>
                      <span className="font-bold text-azota-text">
                        {attempt.correct_count}/{attempt.total_questions}
                      </span>
                    </div>
                  )}
                </div>

                {attempt.teacher_comment && (
                  <div className="rounded-xl bg-blue-500/10 border border-blue-500/25 p-3.5 text-xs text-azota-text space-y-1">
                    <div className="font-bold text-blue-600 dark:text-blue-300">
                      Nhận xét của giáo viên
                    </div>
                    <p className="whitespace-pre-wrap">{attempt.teacher_comment}</p>
                  </div>
                )}

                {attempt.can_show_answers ? (
                  <div className="space-y-2.5 print:hidden">
                    <button
                      type="button"
                      onClick={() => setViewMode("answers")}
                      className="w-full h-11 rounded-lg border border-blue-600 bg-azota-card hover:bg-blue-500/10 text-blue-600 dark:text-blue-400 font-semibold text-sm flex items-center justify-center gap-1.5 transition"
                    >
                      <span>Xem đáp án</span>
                      <ChevronRight className="w-4 h-4" />
                    </button>
                    {practiceQuestions.length > 0 && (
                      <button
                        type="button"
                        onClick={openPracticeModal}
                        className="w-full h-10 rounded-lg bg-azota-purple hover:bg-azota-purpleHover font-semibold text-xs sm:text-sm flex items-center justify-center gap-1.5 transition"
                        style={{ color: "#ffffff" }}
                      >
                        <Bot className="w-4 h-4" />
                        <span>Luyện lại {practiceQuestions.length} câu làm sai / bỏ trống</span>
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="rounded-lg bg-azota-canvas border border-azota-borderSubtle p-3 text-center text-xs text-azota-muted">
                    Đáp án và lời giải chi tiết hiện đang được ẩn theo cấu hình của đề thi.
                  </div>
                )}
              </div>
            </div>

            {/* Group & cognitive level accuracy breakdown */}
            {attempt.can_show_score &&
              (breakdown.byGroup.length > 1 || breakdown.byLevel.length > 0) && (
                <div className="rounded-2xl bg-azota-card border border-azota-borderSubtle p-5 shadow-sm space-y-4">
                  <div className="text-sm font-bold text-azota-text">Phân tích kết quả</div>
                  {breakdown.byGroup.length > 1 && (
                    <div className="space-y-2.5">
                      <div className="text-[11px] font-semibold  text-azota-muted">
                        Theo nhóm câu hỏi
                      </div>
                      {breakdown.byGroup.map((g) => (
                        <div key={g.groupId} className="space-y-1">
                          <div className="flex items-center justify-between gap-2 text-xs">
                            <span className="text-azota-text truncate">{g.title}</span>
                            <span className="text-azota-muted shrink-0 font-semibold">
                              {g.correct}/{g.total} ({g.pct}%)
                            </span>
                          </div>
                          <div className="h-2 rounded-full bg-azota-canvas overflow-hidden">
                            <div
                              className={`h-full rounded-full transition-[width] ${
                                g.pct >= 80
                                  ? "bg-emerald-500"
                                  : g.pct >= 50
                                  ? "bg-amber-500"
                                  : "bg-rose-500"
                              }`}
                              style={{ width: `${g.pct}%` }}
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                  {breakdown.byLevel.length > 0 && (
                    <div className="space-y-2 pt-2 border-t border-azota-borderSubtle">
                      <div className="text-[11px] font-semibold  text-azota-muted">
                        Theo mức độ nhận thức
                      </div>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                        {breakdown.byLevel.map((lv) => (
                          <div
                            key={lv.level}
                            className="rounded-xl bg-azota-canvas border border-azota-borderSubtle p-2.5 text-center"
                          >
                            <div className="text-[11px] font-bold text-azota-purple">{lv.level}</div>
                            <div className="text-sm font-bold text-azota-text mt-0.5">
                              {lv.correct}/{lv.total}
                            </div>
                            <div className="text-[10px] text-azota-muted">{lv.pct}% đúng</div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}

            <div className="flex flex-wrap justify-center gap-3 print:hidden">
              <Link
                href={`/exam/${attempt.exam_code}/take`}
                className="h-10 px-5 rounded-lg bg-azota-orange hover:bg-azota-orangeHover text-sm font-semibold inline-flex items-center gap-1.5 shadow-sm transition"
                style={{ color: "#ffffff" }}
              >
                <RotateCcw className="w-4 h-4" style={{ color: "#ffffff" }} />
                <span style={{ color: "#ffffff" }}>Làm lại</span>
              </Link>
              <button
                type="button"
                onClick={() => window.print()}
                className="h-10 px-4 rounded-lg bg-azota-card hover:bg-azota-cardHover border border-azota-border text-sm font-medium text-azota-text inline-flex items-center gap-1.5 shadow-sm transition"
              >
                <Printer className="w-4 h-4" /> In / Lưu PDF
              </button>
              <Link
                href="/history"
                className="h-10 px-5 rounded-lg bg-azota-card hover:bg-azota-cardHover border border-azota-border text-sm font-medium text-azota-text inline-flex items-center gap-1.5 shadow-sm transition"
              >
                <ArrowLeft className="w-4 h-4" /> Lịch sử làm bài
              </Link>
            </div>

            {leaderboard.length > 0 && (
              <div className="rounded-2xl bg-azota-card border border-azota-borderSubtle p-5 shadow-sm space-y-3">
                <div className="flex items-center gap-2 text-sm font-bold text-azota-text">
                  <Trophy className="w-4 h-4 text-amber-500" />
                  <span>Bảng xếp hạng (Top 10)</span>
                </div>
                <div className="divide-y divide-azota-borderSubtle text-xs">
                  {leaderboard.map((item) => (
                    <div
                      key={item.attempt_id}
                      className={`py-2 flex items-center justify-between gap-3 ${
                        item.attempt_id === attempt.id ? "text-azota-orange font-semibold" : ""
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="w-6 h-6 rounded-full bg-azota-canvas flex items-center justify-center font-bold shrink-0">
                          {item.rank}
                        </span>
                        <span className="truncate">{item.participant_name}</span>
                      </div>
                      <div className="flex items-center gap-3 shrink-0">
                        <span className="text-azota-muted">
                          {formatDurationVi(item.duration_seconds)}
                        </span>
                        <span className="font-bold">
                          {item.score}/{item.max_score}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-azota-card border border-azota-borderSubtle p-3.5 shadow-sm">
              <button
                type="button"
                onClick={() => setViewMode("summary")}
                className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg bg-azota-pill hover:bg-azota-cardHover border border-azota-border text-xs font-medium text-azota-text"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Quay lại kết quả</span>
              </button>

              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    { key: "all", label: `Tất cả (${counts.all})` },
                    { key: "correct", label: `Đúng (${counts.correct})` },
                    { key: "wrong", label: `Sai (${counts.wrong})` },
                    { key: "unanswered", label: `Chưa làm (${counts.unanswered})` },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => setFilter(item.key)}
                    className={`h-8 px-3 rounded-full text-xs font-medium border transition ${
                      filter === item.key
                        ? "bg-[#1D4ED8] border-[#1D4ED8]"
                        : "bg-azota-canvas border-azota-borderSubtle text-azota-text hover:border-blue-400"
                    }`}
                    style={filter === item.key ? { color: "#ffffff" } : undefined}
                  >
                    {item.label}
                  </button>
                ))}
              </div>

              {attempt.can_show_score && attempt.score !== null && (
                <div className="text-xs font-bold text-azota-text">
                  Điểm: <span className="text-azota-orange">{attempt.score}/{attempt.max_score}</span>
                </div>
              )}
            </div>

            {activeGroupMeta && (
              <div className="sticky top-[62px] z-20 rounded-xl bg-azota-card border border-azota-borderSubtle border-l-4 border-l-azota-blue shadow-sm px-4 py-2.5">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="shrink-0 inline-flex items-center px-2.5 py-0.5 rounded-full bg-blue-500/15 text-blue-600 dark:text-blue-300 text-xs font-bold">
                      Nhóm {activeGroupMeta.roman}
                    </span>
                    <span className="shrink-0 text-xs font-semibold text-azota-muted">
                      {activeGroupMeta.rangeLabel}
                    </span>
                    <span className="text-xs text-azota-text truncate">
                      {activeGroupMeta.group.subtitle || activeGroupMeta.group.title}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => setExpandedGroupBanner((v) => !v)}
                      className="inline-flex items-center gap-1 h-7 px-2.5 rounded-lg bg-azota-pill hover:bg-azota-cardHover text-xs font-medium text-blue-600 dark:text-blue-300"
                    >
                      <span>{expandedGroupBanner ? "Thu gọn" : "Xem"}</span>
                      {expandedGroupBanner ? (
                        <ChevronUp className="w-3.5 h-3.5" />
                      ) : (
                        <ChevronDown className="w-3.5 h-3.5" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        document
                          .getElementById(`ans-g-${activeGroupMeta.group.id}`)
                          ?.scrollIntoView({ behavior: "smooth", block: "start" })
                      }
                      title="Lên đầu nhóm"
                      className="w-9 h-9 rounded-lg bg-azota-pill hover:bg-azota-cardHover border border-azota-borderSubtle inline-flex items-center justify-center text-azota-muted hover:text-azota-text"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
                {expandedGroupBanner && (
                  <div className="mt-3 pt-3 border-t border-azota-borderSubtle space-y-2 text-xs text-azota-text">
                    <div className="font-bold text-sm">{activeGroupMeta.group.title}</div>
                    {activeGroupMeta.group.subtitle && (
                      <div className="italic text-azota-muted">{activeGroupMeta.group.subtitle}</div>
                    )}
                    {activeGroupMeta.group.passage_text && (
                      <div className="rounded-lg bg-azota-canvas border border-azota-borderSubtle p-3 whitespace-pre-wrap max-h-56 overflow-y-auto">
                        <RichSegments
                          segments={activeGroupMeta.group.passage_segments}
                          fallbackText={activeGroupMeta.group.passage_text}
                        />
                      </div>
                    )}
                    {attempt.can_show_transcript && activeGroupMeta.group.transcript && (
                      <details className="rounded-lg bg-sky-500/10 border border-sky-500/25 p-3">
                        <summary className="cursor-pointer font-semibold text-sky-700 dark:text-sky-300">
                          Lời thoại bài nghe (Transcript)
                        </summary>
                        <div className="mt-2 whitespace-pre-wrap text-azota-text leading-relaxed">
                          {activeGroupMeta.group.transcript}
                        </div>
                      </details>
                    )}
                  </div>
                )}
              </div>
            )}

            {groupMeta.length > 0 ? (
              <div className="space-y-4">
                {groupMeta.map(({ group: g, numbers }) => {
                  const visibleQuestions = g.questions
                    .map((q, qi) => ({ q, num: numbers[qi], d: detailById.get(q.id) }))
                    .filter((item) => matchesFilter(item.d));
                  if (visibleQuestions.length === 0) return null;

                  return (
                    <div key={g.id} id={`ans-g-${g.id}`} className="space-y-4 scroll-mt-[126px]">
                      {attempt.can_show_transcript && g.transcript && (
                        <details className="rounded-xl bg-sky-500/10 border border-sky-500/25 p-4 text-xs">
                          <summary className="cursor-pointer font-semibold text-sky-700 dark:text-sky-300">
                            Lời thoại bài nghe (Transcript) - {g.title}
                          </summary>
                          <div className="mt-2 whitespace-pre-wrap text-azota-text leading-relaxed">
                            {g.transcript}
                          </div>
                        </details>
                      )}
                      {visibleQuestions.map(({ q, num, d }) => (
                        <article
                          key={q.id}
                          className="rounded-xl bg-azota-card border border-azota-borderSubtle p-5 space-y-4 shadow-sm"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <span className="font-bold text-[15px] text-azota-text">Câu {num}</span>
                              <span className="px-2 py-0.5 rounded bg-azota-canvas border border-azota-borderSubtle text-[10px] font-mono text-azota-muted">
                                ID:{q.id.slice(0, 8)}
                              </span>
                            </div>
                            {d?.earned !== null && d?.earned !== undefined && (
                              <span
                                className={`text-xs font-bold ${
                                  d.is_correct === true
                                    ? "text-emerald-600 dark:text-emerald-400"
                                    : d.is_correct === false
                                    ? "text-rose-600 dark:text-rose-400"
                                    : "text-blue-600 dark:text-blue-300"
                                }`}
                              >
                                +{d.earned}/{d.max_points}đ
                              </span>
                            )}
                          </div>

                          <div className="text-[14px] leading-relaxed text-azota-text">
                            <RichSegments segments={q.stem_segments} fallbackText={q.stem_text} />
                          </div>
                          {q.stem_tables?.map((tbl, ti) => (
                            <RichTableView key={ti} table={tbl} />
                          ))}

                          {q.type === "mcq"
                            ? renderMcqReview(q, d)
                            : q.type === "true_false"
                            ? renderTrueFalseReview(q, d)
                            : renderTextReview(d)}

                          {d?.explanation_text && (
                            <div className="rounded-lg bg-blue-500/10 border border-blue-500/20 p-3 text-xs text-azota-text">
                              <strong className="text-blue-600 dark:text-blue-300">Lời giải: </strong>
                              {d.explanation_text}
                            </div>
                          )}

                          {attempt.can_show_transcript && q.transcript && (
                            <details className="rounded-lg bg-sky-500/10 border border-sky-500/25 p-3 text-xs">
                              <summary className="cursor-pointer font-semibold text-sky-700 dark:text-sky-300">
                                Lời thoại bài nghe (Transcript)
                              </summary>
                              <div className="mt-2 whitespace-pre-wrap text-azota-text leading-relaxed">
                                {q.transcript}
                              </div>
                            </details>
                          )}

                          {!attempt.is_owner && d?.teacher_note && (
                            <div className="rounded-lg bg-amber-500/10 border border-amber-500/25 p-3 text-xs text-azota-text">
                              <strong className="text-amber-600 dark:text-amber-300">Nhận xét GV: </strong>
                              {d.teacher_note}
                            </div>
                          )}

                          {attempt.is_owner && d && (
                            <div className="space-y-3">
                              <div className="rounded-xl bg-azota-canvas border border-azota-borderSubtle p-3 flex flex-wrap items-center gap-3">
                                <label className="inline-flex items-center gap-2 text-xs font-semibold text-azota-text">
                                  <span>Điểm:</span>
                                  <input
                                    type="number"
                                    step={0.25}
                                    min={0}
                                    max={d.max_points}
                                    value={gradeInputs[q.id] ?? String(d.earned ?? 0)}
                                    onChange={(e) =>
                                      setGradeInputs((prev) => ({ ...prev, [q.id]: e.target.value }))
                                    }
                                    className="w-20 h-9 rounded-lg bg-azota-card border border-azota-border px-2 text-xs text-azota-text focus:outline-none focus:border-azota-purple"
                                  />
                                  <span className="text-azota-muted font-normal">/ {d.max_points}đ</span>
                                </label>
                                <input
                                  value={noteInputs[q.id] ?? ""}
                                  onChange={(e) =>
                                    setNoteInputs((prev) => ({ ...prev, [q.id]: e.target.value }))
                                  }
                                  placeholder="Nhận xét riêng cho câu này..."
                                  className="flex-1 min-w-[200px] h-9 rounded-lg bg-azota-card border border-azota-border px-3 text-xs text-azota-text placeholder:text-azota-muted focus:outline-none focus:border-azota-purple"
                                />
                              </div>

                              {(q.type === "essay" || q.type === "short_answer") && (
                                <AiRubricPanel
                                  rubricTargetType="exam_question"
                                  rubricTargetId={q.id}
                                  draftTargetType="exam_attempt_question"
                                  draftTargetId={`${attempt.id}:${q.id}`}
                                  attemptId={attempt.id}
                                  questionId={q.id}
                                  maxPoints={d.max_points || 1}
                                  questionStem={q.stem_text}
                                  onApplySuggestion={(score, comment) => {
                                    setGradeInputs((prev) => ({ ...prev, [q.id]: String(score) }));
                                    setNoteInputs((prev) => ({ ...prev, [q.id]: comment }));
                                  }}
                                />
                              )}
                            </div>
                          )}
                        </article>
                      ))}
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="rounded-2xl bg-azota-card border border-azota-borderSubtle p-6 space-y-3 shadow-sm">
                <h2 className="text-sm font-semibold text-azota-text">Chi tiết từng câu</h2>
                <div className="divide-y divide-azota-borderSubtle">
                  {attempt.details
                    .map((d, idx) => ({ d, idx }))
                    .filter((item) => matchesFilter(item.d))
                    .map(({ d, idx }) => (
                      <div key={d.question_id} className="py-3 space-y-1">
                        <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
                          <div className="flex items-center gap-2.5">
                            {d.is_correct === true ? (
                              <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                            ) : d.is_correct === false ? (
                              <XCircle className="w-4 h-4 text-rose-500 shrink-0" />
                            ) : (
                              <HelpCircle className="w-4 h-4 text-amber-500 shrink-0" />
                            )}
                            <span className="font-medium text-azota-text">Câu {idx + 1}</span>
                          </div>
                          {d.earned !== null && (
                            <span className="text-xs font-semibold text-blue-600 dark:text-blue-300">
                              +{d.earned}/{d.max_points}đ
                            </span>
                          )}
                        </div>
                        {d.explanation_text && (
                          <div className="pl-6 text-xs text-azota-muted">
                            <strong>Lời giải:</strong> {d.explanation_text}
                          </div>
                        )}
                      </div>
                    ))}
                </div>
              </div>
            )}

            {attempt.is_owner && (
              <div className="rounded-2xl bg-azota-card border border-azota-border p-5 space-y-3 shadow-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-sm font-bold text-azota-text">
                    Chấm điểm &amp; Nhận xét chung của giáo viên
                  </h2>
                  {attempt.graded_at && (
                    <span className="text-[11px] text-azota-muted">
                      Cập nhật lần cuối: {new Date(attempt.graded_at).toLocaleString("vi-VN")}
                    </span>
                  )}
                </div>
                <textarea
                  rows={3}
                  value={teacherComment}
                  onChange={(e) => setTeacherComment(e.target.value)}
                  placeholder="Nhập lời phê hoặc nhận xét chung cho bài làm của thí sinh..."
                  className="w-full rounded-xl bg-azota-canvas border border-azota-border px-3 py-2 text-xs text-azota-text placeholder:text-azota-muted focus:outline-none focus:border-azota-purple"
                />
                {gradeToast && (
                  <div className="rounded-lg bg-emerald-500/15 border border-emerald-500/30 px-3 py-2 text-xs text-emerald-500 font-medium">
                    {gradeToast}
                  </div>
                )}
                <div className="flex flex-wrap items-center justify-end gap-3">
                  <button
                    type="button"
                    disabled={savingGrade}
                    onClick={() => void handleSaveGrades(false)}
                    className="h-9 px-4 rounded-xl bg-azota-purple hover:bg-azota-purpleHover disabled:opacity-60 text-xs font-semibold text-white inline-flex items-center gap-1.5"
                    style={{ color: "#ffffff" }}
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>{savingGrade ? "Đang lưu..." : "Lưu điểm chấm"}</span>
                  </button>
                  {nextUngradedId && (
                    <button
                      type="button"
                      disabled={savingGrade}
                      onClick={() => void handleSaveGrades(true)}
                      className="h-9 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-xs font-semibold inline-flex items-center gap-1.5"
                      style={{ color: "#ffffff" }}
                    >
                      <span>Lưu &amp; Chấm bài tiếp theo</span>
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Wrong-answer interactive retry modal (only when can_show_answers is true) */}
      {showPracticeModal && practiceQuestions[practiceIdx] && (() => {
        const pq = practiceQuestions[practiceIdx];
        const pd = detailById.get(pq.id);
        const solvedCount = practiceSolvedIds.length;
        const expText = Array.isArray(pd?.expected)
          ? pd!.expected.map(String).join(" | ")
          : typeof pd?.expected === "string"
          ? pd.expected
          : "";

        return (
          <div role="presentation"
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-sm p-4 print:hidden"
            onClick={() => setShowPracticeModal(false)}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-xl max-h-[88vh] rounded-2xl bg-azota-card border border-azota-border flex flex-col overflow-hidden shadow-2xl"
            >
              <div className="px-5 py-3.5 border-b border-azota-borderSubtle flex items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-azota-text flex items-center gap-1.5">
                    <Bot className="w-4 h-4 text-azota-purple" />
                    <span>
                      Luyện lại câu sai ({practiceIdx + 1}/{practiceQuestions.length})
                    </span>
                  </h3>
                  <p className="text-[11px] text-azota-muted">
                    Đã sửa đúng {solvedCount}/{practiceQuestions.length} câu (không đổi điểm đã nộp)
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowPracticeModal(false)}
                  className="p-1 text-azota-muted hover:text-azota-text"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-5 overflow-y-auto space-y-4">
                <div className="text-sm text-azota-text leading-relaxed">
                  <RichSegments segments={pq.stem_segments} fallbackText={pq.stem_text} />
                </div>

                {pq.type === "mcq" && (
                  <div className="space-y-2">
                    {pq.options.map((opt) => {
                      const picked = practicePick === opt.key;
                      const isExp = practiceChecked && pd?.expected === opt.key;
                      const isWrongPick = practiceChecked && picked && pd?.expected !== opt.key;
                      return (
                        <button
                          key={opt.key}
                          type="button"
                          disabled={practiceChecked}
                          onClick={() => setPracticePick(opt.key)}
                          className={`w-full text-left px-3.5 py-2.5 rounded-xl border text-xs sm:text-sm flex items-center gap-2.5 transition ${
                            isExp
                              ? "bg-emerald-500/15 border-emerald-500 text-azota-text"
                              : isWrongPick
                              ? "bg-rose-500/15 border-rose-500 text-azota-text"
                              : picked
                              ? "bg-azota-purple/15 border-azota-purple text-azota-text"
                              : "bg-azota-canvas border-azota-border text-azota-text"
                          }`}
                        >
                          <span className="font-bold shrink-0">{opt.key}.</span>
                          <RichSegments segments={opt.segments} fallbackText={opt.text} />
                        </button>
                      );
                    })}
                  </div>
                )}

                {pq.type === "true_false" && (
                  <div className="space-y-2">
                    {pq.sub_items.map((si) => {
                      const cur = practiceTf[si.key];
                      return (
                        <div
                          key={si.key}
                          className="rounded-xl bg-azota-canvas border border-azota-borderSubtle p-3 flex flex-wrap items-center justify-between gap-2 text-xs"
                        >
                          <span className="text-azota-text flex-1 min-w-0">
                            <strong>{si.key})</strong>{" "}
                            <RichSegments segments={si.segments} fallbackText={si.text} />
                          </span>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={practiceChecked}
                              onClick={() => setPracticeTf((p) => ({ ...p, [si.key]: true }))}
                              className={`h-7 px-2.5 rounded-lg border font-semibold ${
                                cur === true
                                  ? "bg-azota-purple border-azota-purple"
                                  : "bg-azota-card border-azota-border text-azota-text"
                              }`}
                              style={cur === true ? { color: "#ffffff" } : undefined}
                            >
                              Đúng
                            </button>
                            <button
                              type="button"
                              disabled={practiceChecked}
                              onClick={() => setPracticeTf((p) => ({ ...p, [si.key]: false }))}
                              className={`h-7 px-2.5 rounded-lg border font-semibold ${
                                cur === false
                                  ? "bg-azota-purple border-azota-purple"
                                  : "bg-azota-card border-azota-border text-azota-text"
                              }`}
                              style={cur === false ? { color: "#ffffff" } : undefined}
                            >
                              Sai
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                {pq.type === "short_answer" && (
                  <input
                    value={practicePick}
                    disabled={practiceChecked}
                    onChange={(e) => setPracticePick(e.target.value)}
                    placeholder="Nhập đáp án ngắn..."
                    className="w-full h-10 rounded-xl bg-azota-canvas border border-azota-border px-3 text-sm text-azota-text"
                  />
                )}

                {practiceChecked && (
                  <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/30 p-3 text-xs space-y-1">
                    <div className="font-bold text-emerald-500">
                      {practiceSolvedIds.includes(pq.id)
                        ? "Chính xác! Bạn đã làm đúng câu này."
                        : "Chưa chính xác. Hãy xem lại đáp án bên dưới."}
                    </div>
                    {expText && (
                      <div className="text-azota-text">
                        Đáp án đúng: <strong>{expText}</strong>
                      </div>
                    )}
                    {pq.explanation_text && (
                      <div className="text-azota-muted pt-1">{pq.explanation_text}</div>
                    )}
                  </div>
                )}
              </div>

              <div className="px-5 py-3 border-t border-azota-borderSubtle flex items-center justify-between gap-2">
                <button
                  type="button"
                  disabled={practiceIdx === 0}
                  onClick={() => {
                    setPracticeIdx((i) => Math.max(0, i - 1));
                    setPracticePick("");
                    setPracticeTf({});
                    setPracticeChecked(false);
                  }}
                  className="h-9 px-3 rounded-lg bg-azota-pill border border-azota-border text-xs text-azota-text disabled:opacity-40"
                >
                  Câu trước
                </button>
                <div className="flex items-center gap-2">
                  {!practiceChecked ? (
                    <button
                      type="button"
                      onClick={evaluatePracticeCurrent}
                      className="h-9 px-4 rounded-lg bg-azota-purple hover:bg-azota-purpleHover text-xs font-semibold"
                      style={{ color: "#ffffff" }}
                    >
                      Kiểm tra
                    </button>
                  ) : practiceIdx < practiceQuestions.length - 1 ? (
                    <button
                      type="button"
                      onClick={() => {
                        setPracticeIdx((i) => i + 1);
                        setPracticePick("");
                        setPracticeTf({});
                        setPracticeChecked(false);
                      }}
                      className="h-9 px-4 rounded-lg bg-azota-purple hover:bg-azota-purpleHover text-xs font-semibold"
                      style={{ color: "#ffffff" }}
                    >
                      Câu tiếp theo
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setShowPracticeModal(false)}
                      className="h-9 px-4 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-xs font-semibold"
                      style={{ color: "#ffffff" }}
                    >
                      Hoàn thành
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        );
      })()}
    </AppShell>
  );
}

export default function ResultPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center text-sm text-azota-muted">
          Đang tải kết quả...
        </div>
      }
    >
      <ResultPageInner />
    </Suspense>
  );
}
