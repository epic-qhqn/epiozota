"use client";

import {
  AlertTriangle,
  Calculator,
  ChevronLeft,
  Clock,
  Flag,
  List,
  Lock,
  Maximize2,
  Minimize2,
  Send,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { RichSegments, RichTableView } from "@/components/exam/RichContent";
import { FloatingCasioWidget } from "@/components/tools/FloatingCasioWidget";
import { seededShuffle } from "@/lib/exam/shuffle";
import type { AttemptAnswerMap, ExamDTO, GroupDTO, QuestionDTO, ViolationLogEntry } from "@/lib/types";

const MATH_SYMBOLS = ["π", "√", "²", "³", "±", "×", "÷", "≤", "≥", "≠", "°", "→", "α", "β", "Δ"];

function formatTime(sec: number): string {
  const s = Math.max(0, sec);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  return [h, m, r].map((v) => String(v).padStart(2, "0")).join(" : ");
}

function isAnswered(q: QuestionDTO, ans?: AttemptAnswerMap[string]): boolean {
  if (!ans) return false;
  if (ans.type === "mcq") return Boolean(ans.choice);
  if (ans.type === "true_false") {
    return Object.values(ans.choices).some((v) => v !== null && v !== undefined);
  }
  return Boolean(ans.value && ans.value.trim().length > 0);
}

export default function ExamTakePage() {
  const params = useParams<{ code: string }>();
  const router = useRouter();
  const [exam, setExam] = useState<ExamDTO | null>(null);
  const [participantName, setParticipantName] = useState("Thí sinh");
  const [studentClass, setStudentClass] = useState("");
  const [passwordInput, setPasswordInput] = useState("");
  const [gateUnlocked, setGateUnlocked] = useState(false);
  const [gateError, setGateError] = useState("");
  const [checkingGate, setCheckingGate] = useState(false);

  const [answers, setAnswers] = useState<AttemptAnswerMap>({});
  const [flagged, setFlagged] = useState<Set<string>>(new Set());
  const [activeQId, setActiveQId] = useState<string | null>(null);
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [hasTimer, setHasTimer] = useState(true);
  const [zoom, setZoom] = useState(100);
  const [showSidebar, setShowSidebar] = useState(true);
  const [showCalc, setShowCalc] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [violations, setViolations] = useState<ViolationLogEntry[]>([]);
  const [attemptSeed] = useState(() => Math.floor(Math.random() * 1_000_000));
  const startedAtRef = useRef<string>(new Date().toISOString());

  useEffect(() => {
    fetch("/api/auth/me")
      .then((r) => r.json())
      .then((d) => {
        if (d.user?.display_name) setParticipantName(d.user.display_name);
      })
      .catch(() => {});

    fetch(`/api/exams/${params.code}`)
      .then(async (r) => {
        const d = await r.json();
        if (!r.ok) throw new Error(d.error || "Không tải được đề thi.");
        const e: ExamDTO = d.exam;
        setExam(e);
        if (e.duration_min === 0) {
          setHasTimer(false);
          setSecondsLeft(0);
        } else {
          setHasTimer(true);
          setSecondsLeft(e.duration_min * 60);
        }
        if (!e.config.has_password && !e.config.require_student_info) {
          setGateUnlocked(true);
        }
        const firstQ = e.groups?.[0]?.questions?.[0];
        if (firstQ) setActiveQId(firstQ.id);
      })
      .catch((e) => setError(e.message));
  }, [params.code]);

  // Apply deterministic shuffle once per attempt
  const displayGroups: GroupDTO[] = useMemo(() => {
    if (!exam) return [];
    const cfg = exam.config;
    let groups = exam.groups.map((g, gi) => {
      let qs = g.questions.map((q, qi) => ({
        ...q,
        options:
          cfg.shuffle_options && q.type === "mcq"
            ? seededShuffle(q.options, attemptSeed + gi * 1000 + qi * 37)
            : q.options,
      }));
      if (cfg.shuffle_questions && !g.fixed_order) {
        qs = seededShuffle(qs, attemptSeed + gi * 997);
      }
      return { ...g, questions: qs };
    });
    if (cfg.shuffle_groups_mode === "all") {
      groups = seededShuffle(groups, attemptSeed + 7919);
    }
    return groups;
  }, [exam, attemptSeed]);

  // Anti-cheat tab switch / blur monitoring
  useEffect(() => {
    if (!exam || !gateUnlocked || !exam.config.anti_cheat_tab_switch) return;
    const onVis = () => {
      if (document.hidden) {
        setViolations((prev) => [
          ...prev,
          { at: new Date().toISOString(), reason: "Rời khỏi tab trình duyệt" },
        ]);
      }
    };
    const onFs = () => {
      const fs = Boolean(document.fullscreenElement);
      setIsFullscreen(fs);
      if (!fs) {
        setViolations((prev) => [
          ...prev,
          { at: new Date().toISOString(), reason: "Thoát chế độ toàn màn hình" },
        ]);
      }
    };
    document.addEventListener("visibilitychange", onVis);
    document.addEventListener("fullscreenchange", onFs);
    return () => {
      document.removeEventListener("visibilitychange", onVis);
      document.removeEventListener("fullscreenchange", onFs);
    };
  }, [exam, gateUnlocked]);

  const handleUnlockGate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!exam) return;
    setGateError("");
    if (exam.config.require_student_info && !participantName.trim()) {
      setGateError("Vui lòng nhập họ và tên.");
      return;
    }
    if (exam.config.has_password) {
      setCheckingGate(true);
      try {
        const res = await fetch(`/api/exams/${exam.code}/verify-password`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ password: passwordInput }),
        });
        const data = await res.json();
        if (!res.ok) {
          setGateError(data.error || "Mật khẩu không đúng.");
          return;
        }
      } finally {
        setCheckingGate(false);
      }
    }
    startedAtRef.current = new Date().toISOString();
    setGateUnlocked(true);
  };

  const handleSubmit = useCallback(
    async (auto = false) => {
      if (!exam || submitting) return;
      if (!auto && !confirm("Bạn chắc chắn muốn nộp bài?")) return;
      setSubmitting(true);
      try {
        const res = await fetch(`/api/exams/${exam.code}/attempts`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            participant_name: participantName,
            participant_meta: studentClass ? { class: studentClass } : undefined,
            password: passwordInput || undefined,
            answers,
            started_at: startedAtRef.current,
            seed: attemptSeed,
            violations,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          setError(data.error || "Nộp bài thất bại.");
          setSubmitting(false);
          return;
        }
        if (exam.config.lab_mode) {
          await fetch("/api/auth/logout", { method: "POST" }).catch(() => {});
        }
        router.push(`/exam/${exam.code}/result/${data.attempt_id}`);
      } catch {
        setError("Lỗi kết nối khi nộp bài.");
        setSubmitting(false);
      }
    },
    [exam, submitting, participantName, studentClass, passwordInput, answers, attemptSeed, violations, router]
  );

  // Countdown timer
  useEffect(() => {
    if (!exam || !gateUnlocked || !hasTimer || secondsLeft <= 0) return;
    const t = setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          clearInterval(t);
          handleSubmit(true);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(t);
  }, [exam, gateUnlocked, hasTimer, secondsLeft > 0, handleSubmit]);

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().catch(() => {});
      setIsFullscreen(true);
    } else {
      document.exitFullscreen?.().catch(() => {});
      setIsFullscreen(false);
    }
  };

  const toggleFlagCurrent = () => {
    if (!activeQId) return;
    setFlagged((prev) => {
      const next = new Set(prev);
      if (next.has(activeQId)) next.delete(activeQId);
      else next.add(activeQId);
      return next;
    });
  };

  const setMcq = (qid: string, choice: string) => {
    setActiveQId(qid);
    setAnswers((prev) => ({ ...prev, [qid]: { type: "mcq", choice } }));
  };

  const setTf = (qid: string, key: string, val: boolean) => {
    setActiveQId(qid);
    setAnswers((prev) => {
      const cur = prev[qid];
      const existing = cur && cur.type === "true_false" ? cur.choices : {};
      return { ...prev, [qid]: { type: "true_false", choices: { ...existing, [key]: val } } };
    });
  };

  const setTextAns = (qid: string, type: "short_answer" | "essay", value: string) => {
    setActiveQId(qid);
    setAnswers((prev) => ({ ...prev, [qid]: { type, value } }));
  };

  const scrollToQ = (q: QuestionDTO) => {
    setActiveQId(q.id);
    document.getElementById(`q-card-${q.id}`)?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  if (error) {
    return (
      <div className="min-h-screen bg-azota-canvas flex flex-col items-center justify-center p-6 gap-4 text-center">
        <div className="text-rose-300 text-sm">{error}</div>
        <Link href={`/exam/${params.code}`} className="text-xs text-blue-400 hover:underline">
          &lt; Quay lại trang đề thi
        </Link>
      </div>
    );
  }

  if (!exam) {
    return (
      <div className="min-h-screen bg-azota-canvas flex items-center justify-center text-sm text-azota-muted">
        Đang chuẩn bị phòng thi...
      </div>
    );
  }

  // Gate screen (password and/or student info verification)
  if (!gateUnlocked) {
    return (
      <div className="min-h-screen bg-azota-canvas flex items-center justify-center p-4">
        <form
          onSubmit={handleUnlockGate}
          className="w-full max-w-md rounded-2xl bg-azota-card border border-azota-border p-7 space-y-4 shadow-2xl"
        >
          <div className="text-center space-y-1">
            <div className="w-11 h-11 rounded-xl bg-azota-blue/20 text-blue-300 flex items-center justify-center mx-auto mb-2">
              <Lock className="w-5 h-5" />
            </div>
            <h1 className="font-bold text-white text-base">{exam.title}</h1>
            <p className="text-xs text-azota-muted">Vui lòng xác nhận thông tin trước khi vào phòng thi</p>
          </div>

          {exam.config.require_student_info && (
            <>
              <div>
                <label className="block text-xs text-azota-muted mb-1">Họ và tên thí sinh</label>
                <input
                  required
                  value={participantName}
                  onChange={(e) => setParticipantName(e.target.value)}
                  className="w-full h-10 rounded-lg bg-azota-canvas border border-azota-border px-3 text-sm text-white"
                />
              </div>
              <div>
                <label className="block text-xs text-azota-muted mb-1">Lớp (không bắt buộc)</label>
                <input
                  value={studentClass}
                  onChange={(e) => setStudentClass(e.target.value)}
                  placeholder="VD: 12A5"
                  className="w-full h-10 rounded-lg bg-azota-canvas border border-azota-border px-3 text-sm text-white"
                />
              </div>
            </>
          )}

          {exam.config.has_password && (
            <div>
              <label className="block text-xs text-azota-muted mb-1">Mật khẩu đề thi</label>
              <input
                required
                type="password"
                value={passwordInput}
                onChange={(e) => setPasswordInput(e.target.value)}
                placeholder="Nhập mật khẩu..."
                className="w-full h-10 rounded-lg bg-azota-canvas border border-azota-border px-3 text-sm text-white"
              />
            </div>
          )}

          {gateError && (
            <div className="rounded-lg bg-rose-500/15 border border-rose-500/30 px-3 py-2 text-xs text-rose-200">
              {gateError}
            </div>
          )}

          <button
            type="submit"
            disabled={checkingGate}
            className="w-full h-11 rounded-lg bg-azota-orange hover:bg-azota-orangeHover text-sm font-semibold text-white transition"
          >
            {checkingGate ? "Đang kiểm tra..." : "Vào phòng thi"}
          </button>
        </form>
      </div>
    );
  }

  let runningGlobal = 0;

  return (
    <div className="min-h-screen bg-azota-canvas text-azota-text flex flex-col">
      <header className="h-[58px] shrink-0 px-4 bg-azota-card border-b border-azota-borderSubtle flex items-center justify-between gap-3 sticky top-0 z-30">
        <Link
          href={`/exam/${exam.code}`}
          className="inline-flex items-center gap-1 h-9 px-3 rounded-lg bg-azota-pill hover:bg-azota-cardHover border border-azota-border text-xs font-medium text-white shrink-0"
        >
          <ChevronLeft className="w-4 h-4" />
          <span>Quay lại</span>
        </Link>

        <div className="hidden md:flex items-center gap-2 text-sm text-slate-300 truncate">
          <span>Thí sinh:</span>
          <strong className="text-white">{participantName}</strong>
          {violations.length > 0 && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 text-[11px]">
              <AlertTriangle className="w-3 h-3" /> Rời màn hình: {violations.length}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <div className="inline-flex items-center gap-1.5 px-2.5 h-9 text-sm font-mono font-semibold text-white">
            <Clock className="w-4 h-4 text-slate-300" />
            <span>{hasTimer ? formatTime(secondsLeft) : "∞"}</span>
          </div>

          <button
            onClick={() => setZoom((z) => Math.max(80, z - 10))}
            className="hidden sm:inline-flex w-9 h-9 rounded-lg bg-azota-pill hover:bg-azota-cardHover border border-azota-border items-center justify-center text-slate-300"
          >
            <ZoomOut className="w-4 h-4" />
          </button>
          <button
            onClick={() => setZoom((z) => Math.min(140, z + 10))}
            className="hidden sm:inline-flex w-9 h-9 rounded-lg bg-azota-pill hover:bg-azota-cardHover border border-azota-border items-center justify-center text-slate-300"
          >
            <ZoomIn className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => setShowCalc((v) => !v)}
            className={`inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border text-xs font-medium transition ${
              showCalc
                ? "bg-azota-purple border-azota-purple text-white"
                : "bg-azota-pill hover:bg-azota-cardHover border-azota-border text-white"
            }`}
            style={showCalc ? { color: "#ffffff" } : undefined}
            title="Mở máy tính Casio fx-580VN X online"
          >
            <Calculator className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Máy tính</span>
          </button>

          <button
            onClick={toggleFlagCurrent}
            className={`inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border text-xs font-medium transition ${
              activeQId && flagged.has(activeQId)
                ? "bg-azota-cream border-amber-300 text-slate-900"
                : "bg-azota-pill hover:bg-azota-cardHover border-azota-border text-white"
            }`}
          >
            <Flag className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Đánh dấu</span>
          </button>

          <button
            onClick={() => setShowSidebar((v) => !v)}
            className="w-9 h-9 rounded-lg bg-azota-pill hover:bg-azota-cardHover border border-azota-border inline-flex items-center justify-center text-slate-300"
          >
            <List className="w-4 h-4" />
          </button>

          <button
            onClick={toggleFullscreen}
            className="hidden sm:inline-flex items-center gap-1.5 h-9 px-3 rounded-lg bg-azota-pill hover:bg-azota-cardHover border border-azota-border text-xs font-medium text-white"
          >
            {isFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
            <span>Toàn màn hình</span>
          </button>

          <button
            onClick={() => handleSubmit(false)}
            disabled={submitting}
            className="inline-flex items-center gap-1.5 h-9 px-4 rounded-lg bg-azota-blue hover:bg-azota-blueHover text-xs font-semibold text-white transition disabled:opacity-60"
          >
            <Send className="w-3.5 h-3.5" />
            <span>{submitting ? "Đang nộp..." : "Nộp bài"}</span>
          </button>
        </div>
      </header>

      <div
        className={`flex-1 max-w-[1600px] w-full mx-auto px-4 py-4 grid gap-4 items-start ${
          showSidebar ? "grid-cols-1 lg:grid-cols-[1fr_290px]" : "grid-cols-1"
        }`}
      >
        <div className="space-y-4 min-w-0" style={{ fontSize: `${zoom}%` }}>
          {displayGroups.map((g) => (
            <div key={g.id} className="space-y-4">
              {g.questions.map((q, qIdx) => {
                runningGlobal += 1;
                const displayIdx = exam.config.reset_numbering_per_group ? qIdx + 1 : runningGlobal;
                const ans = answers[q.id];
                const isFirstInGroup = qIdx === 0;
                const showMathKb = exam.config.input_keyboards.includes("math_fx");

                return (
                  <article
                    id={`q-card-${q.id}`}
                    key={q.id}
                    onClick={() => setActiveQId(q.id)}
                    className={`rounded-xl bg-azota-card border p-5 space-y-4 scroll-mt-[74px] transition ${
                      activeQId === q.id ? "border-azota-blue/60" : "border-azota-borderSubtle"
                    }`}
                  >
                    {isFirstInGroup && (!exam.config.hide_group_titles || g.passage_text) && (
                      <div className="space-y-1 pb-2">
                        {!exam.config.hide_group_titles && (
                          <>
                            <div className="font-bold text-[15px] text-white">{g.title}</div>
                            {g.subtitle && <div className="text-[13px] italic text-slate-300">{g.subtitle}</div>}
                          </>
                        )}
                        {(g.passage_text || g.passage_segments?.length > 0) && (
                          <div className="mt-2 rounded-lg bg-azota-canvas/70 border border-azota-borderSubtle p-4 text-[14px] leading-relaxed text-slate-200 whitespace-pre-wrap">
                            <RichSegments segments={g.passage_segments} fallbackText={g.passage_text} />
                            {g.passage_tables?.map((t, ti) => (
                              <RichTableView key={ti} table={t} />
                            ))}
                          </div>
                        )}
                      </div>
                    )}

                    <div className="space-y-2">
                      <div className="flex items-center gap-2 font-bold text-white text-[14px]">
                        <span>Câu {displayIdx}</span>
                        {flagged.has(q.id) && (
                          <span className="px-1.5 py-0.5 rounded bg-azota-cream text-slate-900 text-[10px] font-semibold">
                            Đánh dấu
                          </span>
                        )}
                      </div>
                      <div className="text-[14px] leading-relaxed text-slate-100">
                        {q.points != null && (
                          <span className="italic text-slate-300 mr-1.5">
                            ({String(q.points).replace(".", ",")} điểm)
                          </span>
                        )}
                        <RichSegments segments={q.stem_segments} fallbackText={q.stem_text} />
                      </div>
                      {q.stem_tables?.map((tbl, ti) => (
                        <RichTableView key={ti} table={tbl} />
                      ))}
                    </div>

                    <div className="flex items-center gap-3 text-xs text-slate-400">
                      <div className="flex-1 h-px bg-slate-500/40" />
                      <span>
                        {q.type === "mcq"
                          ? "Chọn một đáp án đúng"
                          : q.type === "true_false"
                          ? "Chọn đúng hoặc sai"
                          : "Nhập đáp án"}
                      </span>
                      <div className="flex-1 h-px bg-slate-500/40" />
                    </div>

                    {q.type === "mcq" && (
                      <div className="space-y-2.5">
                        {q.options.map((opt, optIdx) => {
                          const displayLetter = exam.config.shuffle_options
                            ? String.fromCharCode(65 + optIdx)
                            : opt.key;
                          const selected = ans?.type === "mcq" && ans.choice === opt.key;
                          return (
                            <button
                              key={`${opt.key}-${optIdx}`}
                              type="button"
                              onClick={() => setMcq(q.id, opt.key)}
                              className="w-full text-left flex items-center gap-3 group"
                            >
                              <span
                                className={`w-8 h-8 rounded-full shrink-0 flex items-center justify-center text-xs font-bold border transition ${
                                  selected
                                    ? "bg-azota-blue border-blue-400 text-white"
                                    : "bg-azota-pill border-azota-border text-slate-200 group-hover:border-blue-400"
                                }`}
                              >
                                {displayLetter}
                              </span>
                              <span
                                className={`px-3.5 py-2 rounded-lg border text-[14px] transition ${
                                  selected
                                    ? "bg-azota-blue/20 border-blue-400/70 text-white"
                                    : "bg-azota-pill/80 border-azota-borderSubtle text-slate-100 group-hover:bg-azota-cardHover"
                                }`}
                              >
                                <RichSegments segments={opt.segments} fallbackText={opt.text} />
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    )}

                    {q.type === "true_false" && (
                      <div className="space-y-2.5">
                        {q.sub_items.map((si, siIdx) => {
                          const curVal = ans?.type === "true_false" ? ans.choices[si.key] : undefined;
                          return (
                            <div key={`${si.key}-${siIdx}`} className="flex flex-wrap items-center gap-2.5">
                              <div className="px-3.5 py-2 rounded-lg bg-azota-pill/80 border border-azota-borderSubtle text-[14px] text-slate-100 leading-snug max-w-full">
                                <span className="font-semibold mr-1.5">{si.key})</span>
                                <RichSegments segments={si.segments} fallbackText={si.text} />
                              </div>
                              <button
                                type="button"
                                onClick={() => setTf(q.id, si.key, true)}
                                className={`w-11 h-11 rounded-full shrink-0 text-[11px] font-semibold border transition ${
                                  curVal === true
                                    ? "bg-azota-blue border-blue-300 text-white"
                                    : "bg-azota-pill border-azota-border text-slate-200 hover:border-blue-400"
                                }`}
                              >
                                Đúng
                              </button>
                              <button
                                type="button"
                                onClick={() => setTf(q.id, si.key, false)}
                                className={`w-11 h-11 rounded-full shrink-0 text-[11px] font-semibold border transition ${
                                  curVal === false
                                    ? "bg-azota-blue border-blue-300 text-white"
                                    : "bg-azota-pill border-azota-border text-slate-200 hover:border-blue-400"
                                }`}
                              >
                                Sai
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {(q.type === "short_answer" || q.type === "essay") && (
                      <div className="space-y-2">
                        {showMathKb && (
                          <div className="flex flex-wrap gap-1.5">
                            {MATH_SYMBOLS.map((sym) => (
                              <button
                                key={sym}
                                type="button"
                                onClick={() => {
                                  const prevVal =
                                    ans && (ans.type === "short_answer" || ans.type === "essay")
                                      ? ans.value
                                      : "";
                                  setTextAns(q.id, q.type as "short_answer" | "essay", prevVal + sym);
                                }}
                                className="w-8 h-7 rounded bg-azota-pill hover:bg-azota-cardHover border border-azota-border text-xs text-slate-200"
                              >
                                {sym}
                              </button>
                            ))}
                          </div>
                        )}
                        <textarea
                          value={
                            ans && (ans.type === "short_answer" || ans.type === "essay")
                              ? ans.value
                              : ""
                          }
                          onChange={(e) => setTextAns(q.id, q.type as "short_answer" | "essay", e.target.value)}
                          rows={3}
                          placeholder="Đáp án của bạn"
                          className="w-full rounded-lg bg-azota-canvas border border-azota-borderSubtle px-3.5 py-2.5 text-[14px] text-white placeholder:text-slate-400 focus:outline-none focus:border-azota-blue resize-y"
                        />
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          ))}
        </div>

        {showSidebar && (
          <aside className="lg:sticky lg:top-[74px] rounded-xl bg-azota-card border border-azota-borderSubtle p-4 space-y-4">
            <h2 className="text-sm font-semibold text-white">Danh sách câu hỏi</h2>
            <div className="space-y-4 max-h-[calc(100vh-160px)] overflow-y-auto pr-1">
              {(() => {
                let sideIdx = 0;
                return displayGroups.map((g, gIdx) => (
                  <div key={g.id} className="space-y-2">
                    <div className="text-xs font-semibold text-slate-200">Nhóm {gIdx + 1}</div>
                    <div className="grid grid-cols-5 gap-1.5">
                      {g.questions.map((q, qi) => {
                        sideIdx += 1;
                        const labelNum = exam.config.reset_numbering_per_group ? qi + 1 : sideIdx;
                        const done = isAnswered(q, answers[q.id]);
                        const isFlag = flagged.has(q.id);
                        const isActive = activeQId === q.id;
                        let cls = "bg-azota-pill/80 border-azota-borderSubtle text-slate-200 hover:border-slate-400";
                        if (isFlag || (isActive && !done)) {
                          cls = "bg-azota-cream border-amber-200 text-slate-900 font-semibold";
                        } else if (done) {
                          cls = "bg-azota-blue border-blue-400/70 text-white font-semibold";
                        }
                        return (
                          <button
                            key={q.id}
                            type="button"
                            onClick={() => scrollToQ(q)}
                            className={`h-8 rounded-md border text-xs transition ${cls}`}
                          >
                            {String(labelNum).padStart(2, "0")}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ));
              })()}
            </div>
          </aside>
        )}
      </div>

      {/* Floating draggable & minimizable Casio fx-580VN X calculator */}
      {showCalc && <FloatingCasioWidget onClose={() => setShowCalc(false)} />}
    </div>
  );
}
