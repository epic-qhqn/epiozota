"use client";

import {
  AlertTriangle,
  ArrowUp,
  Bold,
  Calculator,
  ChevronDown,
  ChevronLeft,
  ChevronUp,
  Clock,
  Eye,
  FileCheck2,
  Flag,
  Italic,
  List,
  ListOrdered,
  Lock,
  Maximize2,
  Minimize2,
  Monitor,
  Send,
  Sigma,
  Strikethrough,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Drawer } from "vaul";
import { MathFormulaModal } from "@/components/editor/MathFormulaModal";
import { RichSegments, RichTableView } from "@/components/exam/RichContent";
import { FloatingCasioWidget } from "@/components/tools/FloatingCasioWidget";
import { buildShuffledExamGroups } from "@/lib/exam/shuffle";
import type { AttemptAnswerMap, ExamDTO, GroupDTO, QuestionDTO, ViolationLogEntry } from "@/lib/types";

const MATH_SYMBOLS = ["π", "√", "²", "³", "±", "×", "÷", "≤", "≥", "≠", "°", "→", "α", "β", "Δ"];

function formatTime(sec: number): string {
  const s = Math.max(0, sec);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  return [h, m, r].map((v) => String(v).padStart(2, "0")).join(" : ");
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

function getAnswerState(q: QuestionDTO, ans?: AttemptAnswerMap[string]): "empty" | "partial" | "done" {
  if (!ans) return "empty";
  if (ans.type === "mcq") return ans.choice ? "done" : "empty";
  if (ans.type === "true_false") {
    const total = q.sub_items.length || 4;
    const filled = Object.values(ans.choices).filter((v) => v !== null && v !== undefined).length;
    if (filled === 0) return "empty";
    if (filled < total) return "partial";
    return "done";
  }
  return ans.value && ans.value.trim().length > 0 ? "done" : "empty";
}

function isAnswered(q: QuestionDTO, ans?: AttemptAnswerMap[string]): boolean {
  return getAnswerState(q, ans) !== "empty";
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
  const [eliminated, setEliminated] = useState<Record<string, string[]>>({});
  const [paletteFilter, setPaletteFilter] = useState<"all" | "unanswered" | "flagged">("all");
  const [activeQId, setActiveQId] = useState<string | null>(null);
  const [activeGroupIdx, setActiveGroupIdx] = useState(0);
  const [expandedGroupBanner, setExpandedGroupBanner] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [hasTimer, setHasTimer] = useState(true);
  const [zoom, setZoom] = useState(100);
  const [showSidebar, setShowSidebar] = useState(true);
  const [mobileSheetOpen, setMobileSheetOpen] = useState(false);
  const [showCalc, setShowCalc] = useState(false);
  const [showSubmitModal, setShowSubmitModal] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [violations, setViolations] = useState<ViolationLogEntry[]>([]);
  const [draftRestored, setDraftRestored] = useState(false);
  const [formulaTargetQ, setFormulaTargetQ] = useState<{
    id: string;
    type: "short_answer" | "essay";
  } | null>(null);
  const [richPreviewIds, setRichPreviewIds] = useState<Set<string>>(new Set());
  const [attemptSeed, setAttemptSeed] = useState(() => Math.floor(Math.random() * 1_000_000));
  const startedAtRef = useRef<string>(new Date().toISOString());
  const draftHydratedRef = useRef(false);

  const draftKey = exam ? `epiozota-draft-${exam.code}` : "";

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
        const ownerFlag = Boolean(d.is_owner);
        if (!ownerFlag && e.config.max_attempts > 0 && (e.my_attempt_count ?? 0) >= e.config.max_attempts) {
          throw new Error(`Bạn đã hết ${e.config.max_attempts} lượt làm đề này.`);
        }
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

        try {
          const savedZoom = Number(localStorage.getItem("epio_exam_zoom"));
          if (Number.isFinite(savedZoom) && savedZoom >= 80 && savedZoom <= 140) {
            setZoom(savedZoom);
          }
        } catch {}

        // Restore saved draft (including shuffle seed & start time) if available
        try {
          const raw = localStorage.getItem(`epiozota-draft-${e.code}`);
          if (raw) {
            const parsed = JSON.parse(raw) as {
              seed?: number;
              startedAt?: string;
              answers?: AttemptAnswerMap;
              flagged?: string[];
              eliminated?: Record<string, string[]>;
            };
            if (typeof parsed.seed === "number" && Number.isFinite(parsed.seed)) {
              setAttemptSeed(parsed.seed);
            }
            if (typeof parsed.startedAt === "string" && !Number.isNaN(Date.parse(parsed.startedAt))) {
              startedAtRef.current = parsed.startedAt;
            }
            const validIds = new Set(e.groups.flatMap((g) => g.questions.map((q) => q.id)));
            if (parsed.answers && typeof parsed.answers === "object") {
              const filtered: AttemptAnswerMap = {};
              for (const [k, v] of Object.entries(parsed.answers)) {
                if (validIds.has(k)) filtered[k] = v;
              }
              if (Object.keys(filtered).length > 0) {
                setAnswers(filtered);
                setDraftRestored(true);
              }
            }
            if (Array.isArray(parsed.flagged)) {
              setFlagged(new Set(parsed.flagged.filter((id) => validIds.has(id))));
            }
            if (parsed.eliminated && typeof parsed.eliminated === "object") {
              const cleanElim: Record<string, string[]> = {};
              for (const [k, v] of Object.entries(parsed.eliminated)) {
                if (validIds.has(k) && Array.isArray(v)) {
                  cleanElim[k] = v.filter((x) => typeof x === "string");
                }
              }
              setEliminated(cleanElim);
            }
          }
        } catch {
          // Ignore invalid localStorage draft
        } finally {
          draftHydratedRef.current = true;
        }
      })
      .catch((e) => setError(e.message));
  }, [params.code]);

  // Persist draft (and shuffle seed) automatically to localStorage so F5 keeps exact order
  useEffect(() => {
    if (!draftKey || !exam || !draftHydratedRef.current) return;
    try {
      localStorage.setItem(
        draftKey,
        JSON.stringify({
          seed: attemptSeed,
          startedAt: startedAtRef.current,
          answers,
          flagged: Array.from(flagged),
          eliminated,
          updatedAt: Date.now(),
        })
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [draftKey, exam, attemptSeed, answers, flagged, eliminated]);

  useEffect(() => {
    try {
      localStorage.setItem("epio_exam_zoom", String(zoom));
    } catch {}
  }, [zoom]);

  // Apply deterministic shuffle once per attempt
  const displayGroups: GroupDTO[] = useMemo(() => {
    if (!exam) return [];
    return buildShuffledExamGroups(exam.groups, exam.config, attemptSeed);
  }, [exam, attemptSeed]);

  // Compute display numbering & ranges for each group
  const groupMeta = useMemo(() => {
    let running = 0;
    return displayGroups.map((g, gIdx) => {
      const numbers = g.questions.map((_, qi) => {
        running += 1;
        return exam?.config.reset_numbering_per_group ? qi + 1 : running;
      });
      const startNum = numbers[0] ?? 1;
      const endNum = numbers[numbers.length - 1] ?? startNum;
      return {
        group: g,
        index: gIdx,
        roman: toRoman(gIdx + 1),
        rangeLabel: startNum === endNum ? `Câu ${startNum}` : `Câu ${startNum} - ${endNum}`,
        numbers,
        firstQuestionId: g.questions[0]?.id ?? null,
      };
    });
  }, [displayGroups, exam]);

  // Summary counts for sidebar and submit modal
  const progressStats = useMemo(() => {
    const unanswered: Array<{ q: QuestionDTO; label: string }> = [];
    let answeredCount = 0;
    let totalCount = 0;

    groupMeta.forEach((gm) => {
      gm.group.questions.forEach((q, qi) => {
        totalCount += 1;
        const label = exam?.config.reset_numbering_per_group
          ? `N${gm.index + 1}-${String(gm.numbers[qi]).padStart(2, "0")}`
          : String(gm.numbers[qi]).padStart(2, "0");
        if (isAnswered(q, answers[q.id])) {
          answeredCount += 1;
        } else {
          unanswered.push({ q, label });
        }
      });
    });

    return { totalCount, answeredCount, unanswered };
  }, [groupMeta, answers, exam]);

  // Track which group is currently visible for sticky group banner
  useEffect(() => {
    if (!gateUnlocked || displayGroups.length === 0) return;
    const onScroll = () => {
      const threshold = 150;
      let current = 0;
      for (let i = 0; i < displayGroups.length; i++) {
        const el = document.getElementById(`g-block-${displayGroups[i].id}`);
        if (!el) continue;
        const top = el.getBoundingClientRect().top;
        if (top <= threshold) {
          current = i;
        }
      }
      setActiveGroupIdx((prev) => {
        if (prev !== current) {
          setExpandedGroupBanner(false);
        }
        return current;
      });
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    onScroll();
    return () => window.removeEventListener("scroll", onScroll);
  }, [gateUnlocked, displayGroups]);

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

  const performSubmit = useCallback(async () => {
    if (!exam || submitting) return;
    setSubmitting(true);
    setShowSubmitModal(false);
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
      try {
        localStorage.removeItem(`epiozota-draft-${exam.code}`);
      } catch {
        // Ignore storage error
      }
      if (exam.config.lab_mode) {
        await fetch("/api/auth/logout", { method: "POST" }).catch(() => {});
      }
      router.push(
        `/exam/${exam.code}/result/${data.attempt_id}${data.lab_logged_out ? "?lab_logout=1" : ""}`
      );
    } catch {
      setError("Lỗi kết nối khi nộp bài.");
      setSubmitting(false);
    }
  }, [exam, submitting, participantName, studentClass, passwordInput, answers, attemptSeed, violations, router]);

  // Countdown timer
  useEffect(() => {
    if (!exam || !gateUnlocked || !hasTimer || secondsLeft <= 0) return;
    const t = setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          clearInterval(t);
          void performSubmit();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(t);
  }, [exam, gateUnlocked, hasTimer, secondsLeft > 0, performSubmit]);

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().catch(() => {});
      setIsFullscreen(true);
    } else {
      document.exitFullscreen?.().catch(() => {});
      setIsFullscreen(false);
    }
  };

  const toggleFlag = (qid: string) => {
    setFlagged((prev) => {
      const next = new Set(prev);
      if (next.has(qid)) next.delete(qid);
      else next.add(qid);
      return next;
    });
  };

  const toggleFlagCurrent = () => {
    if (!activeQId) return;
    toggleFlag(activeQId);
  };

  const toggleEliminate = (qid: string, optKey: string) => {
    setEliminated((prev) => {
      const cur = prev[qid] || [];
      const next = cur.includes(optKey) ? cur.filter((k) => k !== optKey) : [...cur, optKey];
      return { ...prev, [qid]: next };
    });
  };

  const setMcq = (qid: string, choice: string) => {
    setActiveQId(qid);
    setEliminated((prev) => {
      const cur = prev[qid];
      if (!cur || !cur.includes(choice)) return prev;
      return { ...prev, [qid]: cur.filter((k) => k !== choice) };
    });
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

  const scrollToActiveGroupTop = () => {
    const gm = groupMeta[activeGroupIdx];
    if (!gm) return;
    const el = document.getElementById(`g-block-${gm.group.id}`);
    if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const flatQuestions = useMemo(
    () => groupMeta.flatMap((gm) => gm.group.questions),
    [groupMeta]
  );

  const jumpToNextUnanswered = useCallback(() => {
    if (!flatQuestions.length) return;
    const startIdx = activeQId
      ? flatQuestions.findIndex((q) => q.id === activeQId)
      : -1;
    for (let step = 1; step <= flatQuestions.length; step++) {
      const idx = (startIdx + step + flatQuestions.length) % flatQuestions.length;
      const cand = flatQuestions[idx];
      if (!isAnswered(cand, answers[cand.id])) {
        scrollToQ(cand);
        return;
      }
    }
  }, [flatQuestions, activeQId, answers]);

  // Exam room keyboard shortcuts (disabled inside text inputs / modals)
  useEffect(() => {
    if (!exam || !gateUnlocked || showSubmitModal || formulaTargetQ) return;
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return;
      }
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const key = e.key.toLowerCase();
      if (key === "c") {
        e.preventDefault();
        setShowCalc((v) => !v);
        return;
      }
      if (!flatQuestions.length) return;
      const curIdx = activeQId ? flatQuestions.findIndex((q) => q.id === activeQId) : 0;
      const safeIdx = curIdx >= 0 ? curIdx : 0;
      const curQ = flatQuestions[safeIdx];

      if (e.key === "ArrowRight") {
        e.preventDefault();
        const nextQ = flatQuestions[Math.min(flatQuestions.length - 1, safeIdx + 1)];
        if (nextQ) scrollToQ(nextQ);
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        const prevQ = flatQuestions[Math.max(0, safeIdx - 1)];
        if (prevQ) scrollToQ(prevQ);
      } else if (key === "f") {
        e.preventDefault();
        if (curQ) toggleFlag(curQ.id);
      } else if (curQ && curQ.type === "mcq") {
        const idxMap: Record<string, number> = {
          a: 0,
          "1": 0,
          b: 1,
          "2": 1,
          c: 2,
          "3": 2,
          d: 3,
          "4": 3,
        };
        if (key in idxMap) {
          const pickedOpt = curQ.options[idxMap[key]];
          if (pickedOpt) {
            e.preventDefault();
            setMcq(curQ.id, pickedOpt.key);
          }
        }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [exam, gateUnlocked, showSubmitModal, formulaTargetQ, flatQuestions, activeQId]);

  if (error) {
    return (
      <div className="min-h-screen bg-azota-canvas flex flex-col items-center justify-center p-6 gap-4 text-center">
        <div className="text-rose-500 text-sm">{error}</div>
        <Link href={`/exam/${params.code}`} className="text-xs text-blue-500 hover:underline">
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
            <div className="w-11 h-11 rounded-xl bg-azota-blue/15 text-blue-500 flex items-center justify-center mx-auto mb-2">
              <Lock className="w-5 h-5" />
            </div>
            <h1 className="font-bold text-azota-text text-base">{exam.title}</h1>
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
                  className="w-full h-10 rounded-lg bg-azota-canvas border border-azota-border px-3 text-sm text-azota-text"
                />
              </div>
              <div>
                <label className="block text-xs text-azota-muted mb-1">Lớp (không bắt buộc)</label>
                <input
                  value={studentClass}
                  onChange={(e) => setStudentClass(e.target.value)}
                  placeholder="VD: 12A5"
                  className="w-full h-10 rounded-lg bg-azota-canvas border border-azota-border px-3 text-sm text-azota-text"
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
                className="w-full h-10 rounded-lg bg-azota-canvas border border-azota-border px-3 text-sm text-azota-text"
              />
            </div>
          )}

          {gateError && (
            <div className="rounded-lg bg-rose-500/15 border border-rose-500/30 px-3 py-2 text-xs text-rose-500">
              {gateError}
            </div>
          )}

          <button
            type="submit"
            disabled={checkingGate}
            className="w-full h-11 rounded-lg bg-azota-orange hover:bg-azota-orangeHover text-sm font-semibold transition"
            style={{ color: "#ffffff" }}
          >
            {checkingGate ? "Đang kiểm tra..." : "Vào phòng thi"}
          </button>
        </form>
      </div>
    );
  }

  const activeGroupMeta = groupMeta[activeGroupIdx];
  const isTimeLow = hasTimer && secondsLeft > 0 && secondsLeft < 300;
  const pct =
    progressStats.totalCount > 0
      ? Math.round((progressStats.answeredCount / progressStats.totalCount) * 100)
      : 0;

  return (
    <div className="min-h-screen bg-azota-canvas text-azota-text flex flex-col">
      <header className="h-[58px] shrink-0 px-2.5 sm:px-4 bg-azota-card border-b border-azota-borderSubtle flex items-center justify-between gap-1.5 sm:gap-3 sticky top-0 z-30">
        <Link
          href={`/exam/${exam.code}`}
          onClick={(e) => {
            if (progressStats.answeredCount > 0) {
              const ok = window.confirm("Bạn đang làm dở bài thi (nháp đã được lưu tự động). Vẫn quay lại?");
              if (!ok) e.preventDefault();
            }
          }}
          className="inline-flex items-center justify-center gap-1 h-9 px-2 sm:px-3 rounded-lg bg-azota-pill hover:bg-azota-cardHover border border-azota-border text-xs font-medium text-azota-text shrink-0"
          title="Quay lại"
        >
          <ChevronLeft className="w-4 h-4" />
          <span className="hidden sm:inline">Quay lại</span>
        </Link>

        <div className="hidden md:flex items-center gap-2 text-sm text-azota-muted truncate">
          <span>Thí sinh:</span>
          <strong className="text-azota-text">{participantName}</strong>
          {draftRestored && (
            <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-300 text-[11px] font-medium">
              Đã khôi phục nháp
            </span>
          )}
          {exam.config.lab_mode && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-600 dark:text-amber-300 text-[11px] font-medium">
              <Monitor className="w-3 h-3" /> Phòng máy
            </span>
          )}
          {violations.length > 0 && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-600 dark:text-amber-300 text-[11px]">
              <AlertTriangle className="w-3 h-3" /> Rời màn hình: {violations.length}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <div
            className={`inline-flex items-center gap-1 sm:gap-1.5 px-1 sm:px-2.5 h-9 text-xs sm:text-sm font-mono font-semibold whitespace-nowrap ${
              isTimeLow ? "text-rose-500" : "text-azota-text"
            }`}
          >
            <Clock className={`w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0 ${isTimeLow ? "text-rose-500" : "text-azota-muted"}`} />
            <span>{hasTimer ? formatTime(secondsLeft) : "Không giới hạn"}</span>
          </div>

          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(80, z - 10))}
            title={`Thu nhỏ (${zoom}%)`}
            className="hidden sm:inline-flex w-9 h-9 rounded-lg bg-azota-pill hover:bg-azota-cardHover border border-azota-border items-center justify-center text-azota-muted hover:text-azota-text"
          >
            <ZoomOut className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(140, z + 10))}
            title={`Phóng to (${zoom}%)`}
            className="hidden sm:inline-flex w-9 h-9 rounded-lg bg-azota-pill hover:bg-azota-cardHover border border-azota-border items-center justify-center text-azota-muted hover:text-azota-text"
          >
            <ZoomIn className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => setShowCalc((v) => !v)}
            className={`inline-flex items-center justify-center gap-1.5 h-9 w-9 sm:w-auto sm:px-3 rounded-lg border text-xs font-medium transition ${
              showCalc
                ? "bg-azota-purple border-azota-purple"
                : "bg-azota-pill hover:bg-azota-cardHover border-azota-border text-azota-text"
            }`}
            style={showCalc ? { color: "#ffffff" } : undefined}
            title="Mở máy tính Casio online"
          >
            <Calculator className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Máy tính</span>
          </button>

          <button
            type="button"
            onClick={toggleFlagCurrent}
            className={`hidden md:inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border text-xs font-medium transition ${
              activeQId && flagged.has(activeQId)
                ? "bg-amber-400/25 border-amber-400 text-amber-700 dark:text-amber-200"
                : "bg-azota-pill hover:bg-azota-cardHover border-azota-border text-azota-text"
            }`}
          >
            <Flag className="w-3.5 h-3.5" />
            <span>Đánh dấu</span>
          </button>

          <button
            type="button"
            onClick={() => {
              if (typeof window !== "undefined" && window.innerWidth < 1024) {
                setMobileSheetOpen(true);
              } else {
                setShowSidebar((v) => !v);
              }
            }}
            title="Ẩn/hiện danh sách câu hỏi"
            className="w-9 h-9 rounded-lg bg-azota-pill hover:bg-azota-cardHover border border-azota-border inline-flex items-center justify-center text-azota-muted hover:text-azota-text"
          >
            <List className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={toggleFullscreen}
            title={isFullscreen ? "Thoát toàn màn hình" : "Toàn màn hình"}
            className="hidden sm:inline-flex items-center gap-1.5 h-9 px-3 rounded-lg bg-azota-pill hover:bg-azota-cardHover border border-azota-border text-xs font-medium text-azota-text"
          >
            {isFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
            <span className="hidden xl:inline">Toàn màn hình</span>
          </button>

          <button
            type="button"
            onClick={() => setShowSubmitModal(true)}
            disabled={submitting}
            className="inline-flex items-center gap-1 sm:gap-1.5 h-9 px-2.5 sm:px-4 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] text-xs font-semibold transition disabled:opacity-60 whitespace-nowrap"
            style={{ color: "#ffffff" }}
          >
            <Send className="w-3.5 h-3.5 shrink-0" style={{ color: "#ffffff" }} />
            <span style={{ color: "#ffffff" }}>{submitting ? "Đang nộp..." : "Nộp bài"}</span>
          </button>
        </div>
      </header>

      <div
        className={`flex-1 max-w-[1600px] w-full mx-auto px-4 py-4 grid gap-4 items-start ${
          showSidebar ? "grid-cols-1 lg:grid-cols-[minmax(0,1fr)_290px]" : "grid-cols-1"
        }`}
      >
        <div className="space-y-4 min-w-0">
          {activeGroupMeta && (
            <div className="sticky top-[66px] z-20 rounded-xl bg-azota-card border border-azota-borderSubtle border-l-4 border-l-azota-blue shadow-sm px-4 py-2.5">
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
                    onClick={scrollToActiveGroupTop}
                    title="Lên đầu nhóm"
                    className="w-7 h-7 rounded-lg bg-azota-pill hover:bg-azota-cardHover border border-azota-borderSubtle inline-flex items-center justify-center text-azota-muted hover:text-azota-text"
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
                  {(activeGroupMeta.group.passage_text ||
                    activeGroupMeta.group.passage_segments?.length > 0) && (
                    <div className="rounded-lg bg-azota-canvas border border-azota-borderSubtle p-3 text-[13px] leading-relaxed whitespace-pre-wrap max-h-60 overflow-y-auto">
                      <RichSegments
                        segments={activeGroupMeta.group.passage_segments}
                        fallbackText={activeGroupMeta.group.passage_text}
                      />
                      {activeGroupMeta.group.passage_tables?.map((t, ti) => (
                        <RichTableView key={ti} table={t} />
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          <div className="space-y-4" style={{ fontSize: `${zoom}%` }}>
            {groupMeta.map(({ group: g, numbers }) => (
              <div key={g.id} id={`g-block-${g.id}`} className="space-y-4 scroll-mt-[132px]">
                {g.questions.map((q, qIdx) => {
                  const displayIdx = numbers[qIdx];
                  const ans = answers[q.id];
                  const isFirstInGroup = qIdx === 0;
                  const showMathKb = exam.config.input_keyboards.includes("math_fx");
                  const isFlagged = flagged.has(q.id);

                  return (
                    <article
                      id={`q-card-${q.id}`}
                      key={q.id}
                      onClick={() => setActiveQId(q.id)}
                      className={`rounded-xl bg-azota-card border p-5 space-y-4 scroll-mt-[132px] transition shadow-sm ${
                        activeQId === q.id ? "border-azota-blue/60" : "border-azota-borderSubtle"
                      }`}
                    >
                      {isFirstInGroup && (!exam.config.hide_group_titles || g.passage_text) && (
                        <div className="space-y-1 pb-2">
                          {!exam.config.hide_group_titles && (
                            <>
                              <div className="font-bold text-[15px] text-azota-text">{g.title}</div>
                              {g.subtitle && (
                                <div className="text-[13px] italic text-azota-muted">{g.subtitle}</div>
                              )}
                            </>
                          )}
                          {(g.passage_text || g.passage_segments?.length > 0) && (
                            <div className="mt-2 rounded-lg bg-azota-canvas/70 border border-azota-borderSubtle p-4 text-[14px] leading-relaxed text-azota-text whitespace-pre-wrap">
                              <RichSegments segments={g.passage_segments} fallbackText={g.passage_text} />
                              {g.passage_tables?.map((t, ti) => (
                                <RichTableView key={ti} table={t} />
                              ))}
                            </div>
                          )}
                        </div>
                      )}

                      <div className="space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 font-bold text-azota-text text-[14px]">
                            <span>Câu {displayIdx}</span>
                            {isFlagged && (
                              <span className="px-2 py-0.5 rounded-full bg-amber-400/25 text-amber-700 dark:text-amber-200 text-[10px] font-semibold">
                                Đánh dấu
                              </span>
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              toggleFlag(q.id);
                            }}
                            title={isFlagged ? "Bỏ đánh dấu câu này" : "Đánh dấu câu này"}
                            className={`inline-flex items-center justify-center w-7 h-7 rounded-lg border transition ${
                              isFlagged
                                ? "bg-amber-400/25 border-amber-400 text-amber-600 dark:text-amber-300"
                                : "border-transparent hover:bg-azota-pill text-azota-muted hover:text-azota-text"
                            }`}
                          >
                            <Flag className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        <div className="text-[14px] leading-relaxed text-azota-text">
                          {q.points != null && (
                            <span className="italic text-azota-muted mr-1.5">
                              ({String(q.points).replace(".", ",")} điểm)
                            </span>
                          )}
                          <RichSegments segments={q.stem_segments} fallbackText={q.stem_text} />
                        </div>
                        {q.stem_tables?.map((tbl, ti) => (
                          <RichTableView key={ti} table={tbl} />
                        ))}
                      </div>

                      <div className="flex items-center gap-3 text-xs text-azota-muted">
                        <div className="flex-1 h-px bg-azota-borderSubtle" />
                        <span>
                          {q.type === "mcq"
                            ? "Chọn một đáp án đúng"
                            : q.type === "true_false"
                            ? "Chọn đúng hoặc sai"
                            : "Nhập đáp án"}
                        </span>
                        <div className="flex-1 h-px bg-azota-borderSubtle" />
                      </div>

                      {q.type === "mcq" && (
                        <div className="space-y-2.5">
                          {q.options.map((opt, optIdx) => {
                            const displayLetter = exam.config.shuffle_options
                              ? String.fromCharCode(65 + optIdx)
                              : opt.key;
                            const selected = ans?.type === "mcq" && ans.choice === opt.key;
                            const isElim = (eliminated[q.id] || []).includes(opt.key);
                            return (
                              <div
                                key={`${opt.key}-${optIdx}`}
                                onContextMenu={(e) => {
                                  e.preventDefault();
                                  toggleEliminate(q.id, opt.key);
                                }}
                                className="flex items-center gap-2 group"
                              >
                                <button
                                  type="button"
                                  onClick={() => setMcq(q.id, opt.key)}
                                  className="flex-1 min-w-0 text-left flex items-center gap-3"
                                >
                                  <span
                                    className={`w-9 h-9 rounded-full shrink-0 flex items-center justify-center text-xs font-bold border transition ${
                                      selected
                                        ? "bg-[#1D4ED8] border-[#1D4ED8]"
                                        : isElim
                                        ? "bg-azota-canvas border-azota-borderSubtle text-azota-muted opacity-50"
                                        : "bg-azota-card border-azota-border text-azota-text group-hover:border-blue-400"
                                    }`}
                                    style={selected ? { color: "#ffffff" } : undefined}
                                  >
                                    {displayLetter}
                                  </span>
                                  <span
                                    className={`px-4 py-2.5 rounded-lg border text-[14px] transition max-w-full ${
                                      selected
                                        ? "bg-blue-500/10 border-blue-400/70 text-azota-text font-medium"
                                        : isElim
                                        ? "bg-azota-canvas/20 border-azota-borderSubtle text-azota-muted line-through opacity-45"
                                        : "bg-azota-canvas/40 border-azota-borderSubtle text-azota-text group-hover:bg-azota-cardHover"
                                    }`}
                                  >
                                    <RichSegments segments={opt.segments} fallbackText={opt.text} />
                                  </span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => toggleEliminate(q.id, opt.key)}
                                  title={isElim ? "Bỏ gạch loại trừ" : "Gạch loại trừ đáp án (chuột phải)"}
                                  className={`w-7 h-7 rounded-lg inline-flex items-center justify-center shrink-0 transition ${
                                    isElim
                                      ? "bg-rose-500/15 text-rose-400 opacity-100"
                                      : "text-azota-muted opacity-40 hover:opacity-100 hover:bg-azota-pill"
                                  }`}
                                >
                                  <Strikethrough className="w-3.5 h-3.5" />
                                </button>
                              </div>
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
                                <div className="px-4 py-2.5 rounded-lg bg-azota-canvas/40 border border-azota-borderSubtle text-[14px] text-azota-text leading-snug max-w-full">
                                  <span className="font-semibold mr-1.5">{si.key})</span>
                                  <RichSegments segments={si.segments} fallbackText={si.text} />
                                </div>
                                <button
                                  type="button"
                                  onClick={() => setTf(q.id, si.key, true)}
                                  className={`w-10 h-10 rounded-full shrink-0 text-[11px] font-semibold border transition ${
                                    curVal === true
                                      ? "bg-[#EA8C16] border-[#EA8C16] font-bold"
                                      : "bg-azota-card border-azota-border text-azota-text hover:border-[#EA8C16]"
                                  }`}
                                  style={curVal === true ? { color: "#ffffff" } : undefined}
                                >
                                  Đúng
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setTf(q.id, si.key, false)}
                                  className={`w-10 h-10 rounded-full shrink-0 text-[11px] font-semibold border transition ${
                                    curVal === false
                                      ? "bg-[#EA8C16] border-[#EA8C16] font-bold"
                                      : "bg-azota-card border-azota-border text-azota-text hover:border-[#EA8C16]"
                                  }`}
                                  style={curVal === false ? { color: "#ffffff" } : undefined}
                                >
                                  Sai
                                </button>
                              </div>
                            );
                          })}
                        </div>
                      )}

                      {(q.type === "short_answer" || q.type === "essay") && (() => {
                        const showRichKb = exam.config.input_keyboards.includes("rich_text");
                        const currentVal =
                          ans && (ans.type === "short_answer" || ans.type === "essay")
                            ? ans.value
                            : "";
                        const appendText = (snippet: string) => {
                          setTextAns(
                            q.id,
                            q.type as "short_answer" | "essay",
                            currentVal + snippet
                          );
                        };
                        const isPreviewing = richPreviewIds.has(q.id);
                        return (
                          <div className="space-y-2">
                            {(showMathKb || showRichKb) && (
                              <div className="flex flex-wrap items-center gap-1.5">
                                {showRichKb && (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() => appendText("**chữ đậm**")}
                                      className="h-7 px-2 rounded bg-azota-pill hover:bg-azota-cardHover border border-azota-border text-xs text-azota-text inline-flex items-center gap-1"
                                      title="Chữ đậm"
                                    >
                                      <Bold className="w-3.5 h-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => appendText("*chữ nghiêng*")}
                                      className="h-7 px-2 rounded bg-azota-pill hover:bg-azota-cardHover border border-azota-border text-xs text-azota-text inline-flex items-center gap-1"
                                      title="Chữ nghiêng"
                                    >
                                      <Italic className="w-3.5 h-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => appendText("\n- ")}
                                      className="h-7 px-2 rounded bg-azota-pill hover:bg-azota-cardHover border border-azota-border text-xs text-azota-text inline-flex items-center gap-1"
                                      title="Danh sách gạch đầu dòng"
                                    >
                                      <List className="w-3.5 h-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => appendText("\n1. ")}
                                      className="h-7 px-2 rounded bg-azota-pill hover:bg-azota-cardHover border border-azota-border text-xs text-azota-text inline-flex items-center gap-1"
                                      title="Danh sách đánh số"
                                    >
                                      <ListOrdered className="w-3.5 h-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => appendText("$x^{2}$")}
                                      className="h-7 px-2 rounded bg-azota-pill hover:bg-azota-cardHover border border-azota-border text-xs text-azota-text"
                                      title="Số mũ"
                                    >
                                      x²
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => appendText("$x_{1}$")}
                                      className="h-7 px-2 rounded bg-azota-pill hover:bg-azota-cardHover border border-azota-border text-xs text-azota-text"
                                      title="Chỉ số dưới"
                                    >
                                      x₁
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setRichPreviewIds((prev) => {
                                          const next = new Set(prev);
                                          if (next.has(q.id)) next.delete(q.id);
                                          else next.add(q.id);
                                          return next;
                                        })
                                      }
                                      className={`h-7 px-2.5 rounded border text-xs inline-flex items-center gap-1 ${
                                        isPreviewing
                                          ? "bg-azota-purple border-azota-purple text-white"
                                          : "bg-azota-pill hover:bg-azota-cardHover border-azota-border text-azota-text"
                                      }`}
                                    >
                                      <Eye className="w-3 h-3" />
                                      <span>Xem trước</span>
                                    </button>
                                  </>
                                )}
                                {showMathKb && (
                                  <>
                                    {MATH_SYMBOLS.map((sym) => (
                                      <button
                                        key={sym}
                                        type="button"
                                        onClick={() => appendText(sym)}
                                        className="w-8 h-7 rounded bg-azota-pill hover:bg-azota-cardHover border border-azota-border text-xs text-azota-text"
                                      >
                                        {sym}
                                      </button>
                                    ))}
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setFormulaTargetQ({
                                          id: q.id,
                                          type: q.type as "short_answer" | "essay",
                                        })
                                      }
                                      className="h-7 px-2.5 rounded bg-azota-purple/15 hover:bg-azota-purple/25 border border-azota-purple/40 text-xs font-medium text-purple-300 inline-flex items-center gap-1"
                                    >
                                      <Sigma className="w-3 h-3" />
                                      <span>Công thức</span>
                                    </button>
                                  </>
                                )}
                              </div>
                            )}
                            <textarea
                              value={currentVal}
                              onChange={(e) =>
                                setTextAns(
                                  q.id,
                                  q.type as "short_answer" | "essay",
                                  e.target.value
                                )
                              }
                              rows={q.type === "essay" ? 4 : 3}
                              placeholder="Đáp án của bạn"
                              className="w-full rounded-lg bg-azota-canvas border border-azota-borderSubtle px-3.5 py-2.5 text-[14px] text-azota-text placeholder:text-azota-muted focus:outline-none focus:border-azota-blue resize-y"
                            />
                            {isPreviewing && currentVal.trim() && (
                              <div className="rounded-lg bg-azota-canvas/70 border border-azota-borderSubtle p-3 text-sm text-azota-text whitespace-pre-wrap">
                                <RichSegments segments={[]} fallbackText={currentVal} />
                              </div>
                            )}
                          </div>
                        );
                      })()}
                    </article>
                  );
                })}
              </div>
            ))}
          </div>
        </div>

        {showSidebar && (
          <aside className="hidden lg:block lg:sticky lg:top-[74px] rounded-xl bg-azota-card border border-azota-borderSubtle p-4 space-y-4 shadow-sm">
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-azota-text">Danh sách câu hỏi</h2>
                <span className="text-xs font-medium text-azota-muted">
                  Đã làm {progressStats.answeredCount}/{progressStats.totalCount}
                </span>
              </div>
              <div className="w-full h-1.5 rounded-full bg-azota-canvas overflow-hidden">
                <div
                  className="h-full bg-azota-blue transition-all duration-300"
                  style={{ width: `${pct}%` }}
                />
              </div>
              <div className="grid grid-cols-3 gap-1 rounded-lg bg-azota-canvas p-0.5 border border-azota-borderSubtle text-[10px]">
                {(
                  [
                    { id: "all", label: "Tất cả" },
                    { id: "unanswered", label: `Chưa (${progressStats.unanswered.length})` },
                    { id: "flagged", label: `Cờ (${flagged.size})` },
                  ] as const
                ).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setPaletteFilter(f.id)}
                    className={`py-1 rounded-md font-semibold transition ${
                      paletteFilter === f.id
                        ? "bg-azota-card text-azota-text shadow-sm"
                        : "text-azota-muted hover:text-azota-text"
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
              {progressStats.unanswered.length > 0 && (
                <button
                  type="button"
                  onClick={jumpToNextUnanswered}
                  className="w-full h-7 rounded-lg bg-azota-pill hover:bg-azota-cardHover border border-azota-border text-[11px] font-medium text-azota-text transition"
                >
                  Câu chưa làm tiếp
                </button>
              )}
            </div>

            <div className="space-y-4 max-h-[calc(100vh-280px)] overflow-y-auto pr-1">
              {groupMeta.map(({ group: g, index: gIdx, numbers }) => {
                const visibleQs = g.questions
                  .map((q, qi) => ({ q, labelNum: numbers[qi] }))
                  .filter(({ q }) => {
                    if (paletteFilter === "unanswered") return !isAnswered(q, answers[q.id]);
                    if (paletteFilter === "flagged") return flagged.has(q.id);
                    return true;
                  });
                if (visibleQs.length === 0) return null;
                return (
                <div key={g.id} className="space-y-2">
                  <div className="text-xs font-semibold text-azota-muted">Nhóm {gIdx + 1}</div>
                  <div className="grid grid-cols-5 gap-1.5">
                    {visibleQs.map(({ q, labelNum }) => {
                      const state = getAnswerState(q, answers[q.id]);
                      const isFlag = flagged.has(q.id);
                      const isActive = activeQId === q.id;
                      let cls =
                        "bg-azota-card border-azota-borderSubtle text-azota-text hover:border-blue-400";
                      if (isFlag) {
                        cls =
                          "bg-amber-400/25 border-amber-400 text-amber-700 dark:text-amber-200 font-semibold";
                      } else if (state === "done") {
                        cls =
                          "bg-blue-500/20 border-blue-400/60 text-blue-600 dark:text-blue-200 font-semibold";
                      } else if (state === "partial") {
                        cls =
                          "bg-blue-500/10 border-dashed border-amber-400/80 text-azota-text font-semibold";
                      } else if (isActive) {
                        cls = "bg-azota-pill border-azota-blue text-azota-text font-semibold";
                      }
                      return (
                        <button
                          key={q.id}
                          type="button"
                          onClick={() => scrollToQ(q)}
                          className={`relative h-8 rounded-md border text-xs transition ${cls}`}
                        >
                          {String(labelNum).padStart(2, "0")}
                          {isFlag && (
                            <span className="absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full bg-[#EA8C16]" />
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
                );
              })}
            </div>
          </aside>
        )}
      </div>

      {/* Mobile floating quick-open question sheet pill */}
      {!showCalc && (
        <button
          type="button"
          onClick={() => setMobileSheetOpen(true)}
          className="lg:hidden fixed bottom-4 right-4 z-30 h-11 px-4 rounded-full bg-azota-blue shadow-xl inline-flex items-center gap-2 text-xs font-bold"
          style={{ color: "#ffffff" }}
        >
          <List className="w-4 h-4" />
          <span>
            {progressStats.answeredCount}/{progressStats.totalCount} câu
          </span>
        </button>
      )}

      {/* Mobile Vaul Question Sheet Bottom Drawer */}
      <Drawer.Root open={mobileSheetOpen} onOpenChange={setMobileSheetOpen}>
        <Drawer.Portal>
          <Drawer.Overlay className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs" />
          <Drawer.Content className="fixed inset-x-0 bottom-0 z-50 max-h-[78vh] rounded-t-3xl bg-azota-card border-t border-azota-border flex flex-col outline-none shadow-2xl">
            <div className="mx-auto mt-3 mb-1 h-1.5 w-12 rounded-full bg-azota-border" />
            <div className="px-5 py-2.5 border-b border-azota-borderSubtle flex items-center justify-between">
              <Drawer.Title className="text-sm font-bold text-azota-text">
                Danh sách câu hỏi ({progressStats.answeredCount}/{progressStats.totalCount})
              </Drawer.Title>
              <button
                type="button"
                onClick={() => setMobileSheetOpen(false)}
                className="p-1.5 rounded-lg text-azota-muted hover:text-azota-text hover:bg-azota-pill"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="overflow-y-auto px-5 py-4 space-y-4">
              <div className="w-full h-2 rounded-full bg-azota-canvas overflow-hidden">
                <div className="h-full bg-azota-blue transition-all" style={{ width: `${pct}%` }} />
              </div>
              <div className="grid grid-cols-3 gap-1 rounded-lg bg-azota-canvas p-0.5 border border-azota-borderSubtle text-[11px]">
                {(
                  [
                    { id: "all", label: "Tất cả" },
                    { id: "unanswered", label: `Chưa (${progressStats.unanswered.length})` },
                    { id: "flagged", label: `Cờ (${flagged.size})` },
                  ] as const
                ).map((f) => (
                  <button
                    key={`m-${f.id}`}
                    type="button"
                    onClick={() => setPaletteFilter(f.id)}
                    className={`py-1.5 rounded-md font-semibold transition ${
                      paletteFilter === f.id
                        ? "bg-azota-card text-azota-text shadow-sm"
                        : "text-azota-muted"
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
              {groupMeta.map(({ group: g, index: gIdx, numbers }) => {
                const visibleQs = g.questions
                  .map((q, qi) => ({ q, labelNum: numbers[qi] }))
                  .filter(({ q }) => {
                    if (paletteFilter === "unanswered") return !isAnswered(q, answers[q.id]);
                    if (paletteFilter === "flagged") return flagged.has(q.id);
                    return true;
                  });
                if (visibleQs.length === 0) return null;
                return (
                <div key={`mob-g-${g.id}`} className="space-y-2">
                  <div className="text-xs font-semibold text-azota-muted">Nhóm {gIdx + 1}</div>
                  <div className="grid grid-cols-5 gap-2">
                    {visibleQs.map(({ q, labelNum }) => {
                      const state = getAnswerState(q, answers[q.id]);
                      const isFlag = flagged.has(q.id);
                      const isActive = activeQId === q.id;
                      let cls =
                        "bg-azota-canvas border-azota-borderSubtle text-azota-text";
                      if (isFlag) {
                        cls = "bg-amber-400/25 border-amber-400 text-amber-700 dark:text-amber-200 font-semibold";
                      } else if (state === "done") {
                        cls = "bg-blue-500/20 border-blue-400/60 text-blue-600 dark:text-blue-200 font-semibold";
                      } else if (state === "partial") {
                        cls = "bg-blue-500/10 border-dashed border-amber-400/80 text-azota-text font-semibold";
                      } else if (isActive) {
                        cls = "bg-azota-pill border-azota-blue text-azota-text font-semibold";
                      }
                      return (
                        <button
                          key={`mob-q-${q.id}`}
                          type="button"
                          onClick={() => {
                            setMobileSheetOpen(false);
                            setTimeout(() => scrollToQ(q), 80);
                          }}
                          className={`relative h-10 rounded-xl border text-xs transition ${cls}`}
                        >
                          {String(labelNum).padStart(2, "0")}
                          {isFlag && (
                            <span className="absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full bg-[#EA8C16]" />
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
                );
              })}
            </div>
          </Drawer.Content>
        </Drawer.Portal>
      </Drawer.Root>

      {/* Floating draggable & minimizable Casio calculator */}
      {showCalc && <FloatingCasioWidget onClose={() => setShowCalc(false)} />}

      {/* Math Formula modal when math_fx keyboard is enabled */}
      {formulaTargetQ && (
        <MathFormulaModal
          initialValue=""
          onClose={() => setFormulaTargetQ(null)}
          onInsert={(tex) => {
            const cur = answers[formulaTargetQ.id];
            const prevVal =
              cur && (cur.type === "short_answer" || cur.type === "essay") ? cur.value : "";
            setTextAns(formulaTargetQ.id, formulaTargetQ.type, `${prevVal}$${tex}$`);
            setFormulaTargetQ(null);
          }}
        />
      )}

      {/* Azota-style Submit Confirmation Modal */}
      {showSubmitModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
          onClick={() => setShowSubmitModal(false)}
        >
          <div
            className="w-full max-w-[460px] rounded-2xl bg-azota-card border border-azota-border p-6 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <FileCheck2 className="w-5 h-5 text-emerald-500 shrink-0" />
                <h3 className="text-[16px] font-bold text-azota-text">
                  Bạn có chắc chắn muốn nộp bài ?
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowSubmitModal(false)}
                className="text-azota-muted hover:text-azota-text p-1 rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="text-sm text-azota-text">
              Thời gian làm bài của bạn còn:{" "}
              <strong className="font-mono">
                {hasTimer ? formatTime(secondsLeft) : "Không giới hạn"}
              </strong>
            </div>

            {progressStats.unanswered.length > 0 && (
              <div className="rounded-xl bg-amber-500/10 border border-amber-500/30 p-3 space-y-2">
                <div className="text-xs font-semibold text-amber-700 dark:text-amber-300">
                  Bạn còn {progressStats.unanswered.length} câu chưa làm
                </div>
                <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto">
                  {progressStats.unanswered.map(({ q, label }) => (
                    <button
                      key={q.id}
                      type="button"
                      onClick={() => {
                        setShowSubmitModal(false);
                        scrollToQ(q);
                      }}
                      className="px-2 py-0.5 rounded-md bg-azota-card border border-amber-400/50 text-xs font-medium text-azota-text hover:border-amber-500"
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <p className="text-xs text-azota-muted leading-relaxed">
              Khi xác nhận nhấn nộp bài, bạn sẽ không thể sửa lại bài thi của mình. Hãy chắc chắn bạn đã
              xem lại tất cả các đáp án. Chúc bạn may mắn!
            </p>

            <div className="grid grid-cols-2 gap-3 pt-2">
              <button
                type="button"
                onClick={() => setShowSubmitModal(false)}
                className="h-10 rounded-lg bg-azota-pill hover:bg-azota-cardHover border border-azota-border text-sm font-medium text-azota-text transition"
              >
                Hủy
              </button>
              <button
                type="button"
                onClick={() => void performSubmit()}
                disabled={submitting}
                className="h-10 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] text-sm font-semibold transition disabled:opacity-60"
                style={{ color: "#ffffff" }}
              >
                {submitting ? "Đang nộp..." : "Nộp bài"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
