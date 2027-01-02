"use client";

import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  ChevronRight,
  Clock,
  HelpCircle,
  KeyRound,
  Lightbulb,
  Play,
  RotateCcw,
  Sparkles,
  Trophy,
  X,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import React, { useEffect, useMemo, useState } from "react";
import type { UserDTO } from "@/lib/types";

interface StudentExamSummary {
  id: string;
  code: string;
  title: string;
  subject: string;
  duration_min: number;
  total_questions: number;
  updated_at: string;
  owner_name: string | null;
}

interface StudentAttemptSummary {
  id: string;
  exam_id: string;
  exam_code: string;
  exam_title: string;
  subject: string;
  score: number | null;
  max_score: number | null;
  submitted_at: string | null;
  status: string;
}

interface StudentDashboardData {
  user_role: string | null;
  pending_exams: StudentExamSummary[];
  completed_exams: StudentExamSummary[];
  submitted_attempts: StudentAttemptSummary[];
  all_exams: StudentExamSummary[];
}

interface IqQuestion {
  q: string;
  options: string[];
  answer: number;
  explain: string;
}

const IQ_QUESTIONS: IqQuestion[] = [
  {
    q: "Tìm số tiếp theo trong dãy: 2, 6, 12, 20, 30, ?",
    options: ["38", "40", "42", "44"],
    answer: 2,
    explain: "Hiệu giữa hai số liên tiếp lần lượt là 4, 6, 8, 10, nên tiếp theo là +12: 30 + 12 = 42.",
  },
  {
    q: "Nếu 5 máy mất 5 phút để tạo ra 5 sản phẩm, thì 100 máy mất bao lâu để tạo ra 100 sản phẩm?",
    options: ["5 phút", "20 phút", "100 phút", "500 phút"],
    answer: 0,
    explain: "Mỗi máy làm 1 sản phẩm trong 5 phút. Vậy 100 máy chạy cùng lúc cũng chỉ mất 5 phút để làm 100 sản phẩm.",
  },
  {
    q: "Một người đang nhìn vào một bức ảnh và nói: 'Tôi không có anh chị em nào, nhưng cha của người trong ảnh là con trai của cha tôi.' Người trong ảnh là ai?",
    options: ["Chính người đó", "Con của người đó", "Cha của người đó", "Cháu của người đó"],
    answer: 1,
    explain: "Vì không có anh chị em nên 'con trai của cha tôi' chính là tôi. Vậy cha của người trong ảnh là tôi, tức người trong ảnh là con của tôi.",
  },
  {
    q: "Một con ốc sên leo giếng sâu 10m. Ban ngày leo lên 3m, ban đêm tụt xuống 2m. Hỏi sau bao nhiêu ngày thì ốc sên lên tới miệng giếng?",
    options: ["7 ngày", "8 ngày", "9 ngày", "10 ngày"],
    answer: 1,
    explain: "Sau 7 ngày đêm, ốc sên ở độ cao 7m. Sang ngày thứ 8, nó leo thêm 3m là chạm đúng 10m miệng giếng và không bị tụt nữa.",
  },
  {
    q: "Trong một cuộc đua, bạn vừa vượt qua người đang chạy ở vị trí thứ hai. Hiện tại bạn đang ở vị trí thứ mấy?",
    options: ["Thứ nhất", "Thứ hai", "Thứ ba", "Không xác định"],
    answer: 1,
    explain: "Khi bạn vượt qua người thứ hai, bạn thế chỗ của họ nên bạn đang ở vị trí thứ hai.",
  },
];

const SELF_STUDY_SUBJECTS = [
  "Tất cả",
  "Toán",
  "Vật lí",
  "Hóa học",
  "Tiếng Anh",
  "Lịch sử",
  "Tin học",
  "Tổng hợp",
];

function getVietnameseDateLabel(date: Date): string {
  const days = ["Chủ Nhật", "Thứ Hai", "Thứ Ba", "Thứ Tư", "Thứ Năm", "Thứ Sáu", "Thứ Bảy"];
  const dayName = days[date.getDay()];
  const dd = String(date.getDate()).padStart(2, "0");
  const mm = String(date.getMonth() + 1).padStart(2, "0");
  return `${dayName}, ${dd}/${mm}`;
}

export function StudentHomeDashboard({ user }: { user: UserDTO }) {
  const router = useRouter();
  const [data, setData] = useState<StudentDashboardData>({
    user_role: "student",
    pending_exams: [],
    completed_exams: [],
    submitted_attempts: [],
    all_exams: [],
  });
  const [loading, setLoading] = useState(true);
  const [festiveMode, setFestiveMode] = useState(false);
  const [examCode, setExamCode] = useState("");

  // Self-study 30s modal state
  const [showSelfStudy, setShowSelfStudy] = useState(false);
  const [selectedSubject, setSelectedSubject] = useState("Tất cả");

  // IQ Quiz modal state
  const [showIqModal, setShowIqModal] = useState(false);
  const [iqIndex, setIqIndex] = useState(0);
  const [iqSelected, setIqSelected] = useState<number | null>(null);
  const [iqScore, setIqScore] = useState(0);
  const [iqFinished, setIqFinished] = useState(false);

  useEffect(() => {
    fetch("/api/student/dashboard")
      .then((r) => r.json())
      .then((d) => {
        setData({
          user_role: d.user_role || "student",
          pending_exams: d.pending_exams || [],
          completed_exams: d.completed_exams || [],
          submitted_attempts: d.submitted_attempts || [],
          all_exams: d.all_exams || [],
        });
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    try {
      setFestiveMode(localStorage.getItem("epio_ui_festive") === "1");
    } catch {}
    const onFestive = (ev: Event) => {
      const custom = ev as CustomEvent<boolean>;
      setFestiveMode(Boolean(custom.detail));
    };
    window.addEventListener("epiozota:festive-change", onFestive);
    return () => window.removeEventListener("epiozota:festive-change", onFestive);
  }, []);

  const firstName = useMemo(() => {
    const parts = (user.display_name || "").trim().split(/\s+/).filter(Boolean);
    return parts.length > 0 ? parts[parts.length - 1] : "bạn";
  }, [user.display_name]);

  const dateLabel = useMemo(() => getVietnameseDateLabel(new Date()), []);

  const pendingCount = data.pending_exams.length;
  const recentAttempts = useMemo(
    () => data.submitted_attempts.filter((a) => a.status === "submitted").slice(0, 3),
    [data.submitted_attempts]
  );

  const filteredStudyExams = useMemo(() => {
    if (selectedSubject === "Tất cả") return data.all_exams;
    const lower = selectedSubject.toLowerCase();
    const matched = data.all_exams.filter((e) => (e.subject || "").toLowerCase().includes(lower));
    return matched.length > 0 ? matched : data.all_exams;
  }, [data.all_exams, selectedSubject]);

  const handleJoinCode = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = examCode.trim();
    if (!clean) return;
    router.push(`/exam/${encodeURIComponent(clean)}`);
  };

  const resetIqQuiz = () => {
    setIqIndex(0);
    setIqSelected(null);
    setIqScore(0);
    setIqFinished(false);
  };

  const handleSelectIqOption = (idx: number) => {
    if (iqSelected !== null) return;
    setIqSelected(idx);
    if (idx === IQ_QUESTIONS[iqIndex].answer) {
      setIqScore((s) => s + 1);
    }
  };

  const handleNextIq = () => {
    if (iqIndex + 1 >= IQ_QUESTIONS.length) {
      setIqFinished(true);
    } else {
      setIqIndex((i) => i + 1);
      setIqSelected(null);
    }
  };

  const currentIq = IQ_QUESTIONS[iqIndex];

  return (
    <div className="max-w-6xl mx-auto px-3.5 sm:px-6 py-5 sm:py-7 space-y-5 sm:space-y-6">
      {/* Greeting Header matching Azota Student Home */}
      <header className="space-y-1">
        <h1 className="text-2xl font-bold tracking-tight text-azota-text">
          {festiveMode ? `Giáng sinh an lành, ${firstName}` : `Xin chào, ${firstName}`}
        </h1>
        <p className="text-sm text-azota-muted">
          {dateLabel} ·{" "}
          {pendingCount === 0
            ? "Bạn đã xong hết bài, giải trí một chút nhé"
            : `Bạn còn ${pendingCount} bài cần hoàn thành`}
        </p>
      </header>

      {/* Main 2-column layout matching Azota Student Home */}
      <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_308px] gap-5 items-start">
        {/* Left column */}
        <div className="space-y-5 min-w-0">
          {/* Top row: Hôm nay cần làm + Tự học thôi! */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {/* Card 1: Hôm nay cần làm */}
            <section className="rounded-2xl bg-azota-card border border-azota-border p-5 shadow-card flex flex-col justify-between min-h-[260px]">
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <h2 className="text-[15px] font-bold text-azota-text whitespace-nowrap shrink-0">
                      Hôm nay cần làm
                    </h2>
                    {!loading && pendingCount === 0 ? (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-[11px] font-semibold text-emerald-500 shrink-0">
                        <CheckCircle2 className="w-3 h-3" />
                        Đã xong
                      </span>
                    ) : !loading ? (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-500/15 border border-amber-500/30 text-[11px] font-semibold text-amber-500 shrink-0">
                        Còn {pendingCount} bài
                      </span>
                    ) : null}
                  </div>
                  <Link
                    href="/student/assigned?tab=submitted"
                    className="inline-flex items-center gap-0.5 text-xs font-semibold text-azota-purple hover:underline shrink-0"
                  >
                    <span>Đã nộp</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </Link>
                </div>

                {loading ? (
                  <div className="text-xs text-azota-muted py-6">Đang tải danh sách bài...</div>
                ) : pendingCount === 0 ? (
                  <div className="text-sm text-azota-muted py-2">
                    Bạn đã làm hết bài được giao
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {data.pending_exams.slice(0, 3).map((exam) => (
                      <div
                        key={exam.id}
                        className="rounded-xl bg-azota-canvas border border-azota-borderSubtle p-3 flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0 space-y-0.5">
                          <div className="text-xs font-semibold text-azota-text truncate">
                            {exam.title}
                          </div>
                          <div className="text-[11px] text-azota-muted flex items-center gap-2">
                            <span className="truncate">{exam.subject}</span>
                            <span className="inline-flex items-center gap-0.5 shrink-0">
                              <Clock className="w-3 h-3" />
                              {exam.duration_min}p
                            </span>
                          </div>
                        </div>
                        <Link
                          href={`/exam/${encodeURIComponent(exam.code)}`}
                          className="h-7 px-3 rounded-lg bg-azota-purple hover:bg-azota-purpleHover text-[11px] font-semibold inline-flex items-center shrink-0 transition"
                          style={{ color: "#ffffff" }}
                        >
                          Làm ngay
                        </Link>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {!loading && pendingCount > 3 && (
                <div className="pt-3 mt-3 border-t border-azota-borderSubtle flex justify-end">
                  <Link
                    href="/student/assigned"
                    className="inline-flex items-center gap-1 text-xs font-semibold text-azota-purple hover:underline"
                  >
                    Xem tất cả ({pendingCount}) <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                </div>
              )}
            </section>

            {/* Card 2: Tự học thôi! */}
            <section className="relative overflow-hidden rounded-2xl bg-azota-card border border-azota-border p-5 shadow-card flex flex-col justify-between min-h-[260px]">
              {/* Decorative soft circle in top-right */}
              <div
                className="pointer-events-none absolute -top-10 -right-10 w-36 h-36 rounded-full"
                style={{ backgroundColor: "rgb(var(--az-purple) / 0.14)" }}
              />

              <div className="relative z-10 space-y-4">
                <div>
                  <h2 className="text-[15px] font-bold text-azota-text">Tự học thôi!</h2>
                  <p className="text-xs text-azota-muted mt-0.5">
                    Tạo khoá ôn tập riêng cho bạn trong 30 giây
                  </p>
                </div>

                <div className="flex items-center justify-between gap-3">
                  <ol className="space-y-2.5 flex-1 min-w-0">
                    {[
                      { num: 1, title: "Chọn môn", desc: "Các môn theo khối bạn đang học" },
                      { num: 2, title: "Chọn bài", desc: "Theo mục lục sách giáo khoa" },
                      { num: 3, title: "Có đề ngay", desc: "Epiozota tạo bộ đề để bạn luyện" },
                    ].map((step) => (
                      <li key={step.num} className="flex items-start gap-2.5">
                        <span
                          className="w-6 h-6 rounded-full text-[11px] font-bold flex items-center justify-center shrink-0 mt-0.5"
                          style={{
                            backgroundColor: "rgb(var(--az-purple) / 0.14)",
                            color: "rgb(var(--az-purple))",
                          }}
                        >
                          {step.num}
                        </span>
                        <div className="min-w-0 leading-tight">
                          <div className="text-xs font-semibold text-azota-text">{step.title}</div>
                          <div className="text-[11px] text-azota-muted mt-0.5">{step.desc}</div>
                        </div>
                      </li>
                    ))}
                  </ol>

                  {/* Clean inline SVG illustration (stacked books + checklist paper + pencil) */}
                  <svg
                    viewBox="0 0 110 110"
                    className="w-24 h-24 shrink-0 hidden sm:block"
                    fill="none"
                    aria-hidden="true"
                  >
                    {/* Checklist paper */}
                    <rect x="44" y="16" width="44" height="58" rx="6" fill="#ffffff" stroke="#cbd5e1" strokeWidth="1.5" />
                    <rect x="52" y="26" width="24" height="4" rx="2" fill="#94a3b8" />
                    <rect x="52" y="36" width="28" height="3.5" rx="1.75" fill="#cbd5e1" />
                    <rect x="52" y="45" width="20" height="3.5" rx="1.75" fill="#cbd5e1" />
                    <rect x="52" y="54" width="26" height="3.5" rx="1.75" fill="#cbd5e1" />
                    {/* Stacked books */}
                    <rect x="14" y="76" width="54" height="12" rx="3" fill="#2563eb" />
                    <rect x="19" y="79" width="44" height="6" rx="1.5" fill="#eff6ff" />
                    <rect x="18" y="64" width="48" height="12" rx="3" fill="#f97316" />
                    <rect x="23" y="67" width="38" height="6" rx="1.5" fill="#fff7ed" />
                    <rect x="14" y="52" width="50" height="12" rx="3" fill="#10b981" />
                    <rect x="19" y="55" width="40" height="6" rx="1.5" fill="#ecfdf5" />
                    {/* Checkmark badge */}
                    <circle cx="80" cy="68" r="10" fill="#22c55e" />
                    <path d="M75.5 68L78.5 71L84.5 65" stroke="#ffffff" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
                    {/* Pencil */}
                    <g transform="rotate(-38 82 88)">
                      <rect x="70" y="84" width="26" height="7" rx="2" fill="#facc15" />
                      <polygon points="96,84 103,87.5 96,91" fill="#fde68a" />
                      <polygon points="100.5,86.2 103,87.5 100.5,88.8" fill="#334155" />
                    </g>
                  </svg>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setShowSelfStudy(true)}
                className="relative z-10 mt-5 w-full h-10 rounded-xl bg-azota-purple hover:bg-azota-purpleHover text-sm font-semibold transition shadow-glowPurple"
                style={{ color: "#ffffff" }}
              >
                Bắt đầu
              </button>
            </section>
          </div>

          {/* Bottom row: Tiếp tục học */}
          <section className="rounded-2xl bg-azota-card border border-azota-border p-5 shadow-card space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-[15px] font-bold text-azota-text">Tiếp tục học</h2>
              <Link
                href="/courses"
                className="inline-flex items-center gap-0.5 text-xs font-semibold text-azota-purple hover:underline shrink-0"
              >
                <span>Tất cả khóa học</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </Link>
            </div>

            {recentAttempts.length > 0 ? (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {recentAttempts.map((a) => (
                  <div
                    key={a.id}
                    className="rounded-xl bg-azota-canvas border border-azota-borderSubtle p-3.5 flex flex-col justify-between gap-3"
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="text-xs font-semibold text-azota-text truncate">
                        {a.exam_title}
                      </div>
                      <div className="text-[11px] text-azota-muted truncate">{a.subject}</div>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-azota-orange">
                        {a.score ?? 0} / {a.max_score ?? 10}
                      </span>
                      <Link
                        href={`/exam/${encodeURIComponent(a.exam_code)}/result/${encodeURIComponent(a.id)}`}
                        className="text-xs font-semibold text-azota-purple hover:underline"
                      >
                        Xem lại
                      </Link>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="py-7 flex flex-wrap items-center justify-center gap-3 text-sm text-azota-muted">
                <span>Chưa có khóa học nào</span>
                <Link
                  href="/student/assigned"
                  className="h-8 px-3.5 rounded-lg bg-azota-purple hover:bg-azota-purpleHover text-xs font-semibold inline-flex items-center gap-1.5 transition"
                  style={{ color: "#ffffff" }}
                >
                  <BookOpen className="w-3.5 h-3.5" />
                  <span>Khám phá bài luyện tập</span>
                </Link>
              </div>
            )}
          </section>
        </div>

        {/* Right sidebar column */}
        <aside className="space-y-4">
          {/* IQ Quiz Banner Card matching Azota Student Home */}
          <div
            className="relative overflow-hidden rounded-2xl p-5 shadow-card border border-white/10"
            style={{
              background: "linear-gradient(135deg, #2d1438 0%, #4a1c3b 50%, #3b172c 100%)",
            }}
          >
            {/* Subtle decorative pine silhouettes at bottom (only in festive mode) */}
            {festiveMode && (
              <svg
                viewBox="0 0 308 46"
                className="pointer-events-none absolute bottom-0 left-0 right-0 w-full h-11 opacity-30"
                fill="none"
                aria-hidden="true"
              >
                <polygon points="18,46 28,20 38,46" fill="#1e0b24" />
                <polygon points="48,46 60,14 72,46" fill="#1e0b24" />
                <polygon points="102,46 112,24 122,46" fill="#1e0b24" />
                <polygon points="168,46 178,22 188,46" fill="#1e0b24" />
                <polygon points="214,46 226,12 238,46" fill="#1e0b24" />
                <polygon points="262,46 274,18 286,46" fill="#1e0b24" />
              </svg>
            )}

            {/* Decorative tilted ? and lightbulb badges */}
            <div className="pointer-events-none absolute top-4 right-4 flex items-center gap-1">
              <div
                className="w-9 h-9 rounded-xl flex items-center justify-center shadow-lg -rotate-12"
                style={{ backgroundColor: "#f59e0b", color: "#1e1b4b" }}
              >
                <HelpCircle className="w-5 h-5" strokeWidth={2.5} />
              </div>
              <div
                className="w-8 h-8 rounded-xl flex items-center justify-center shadow-lg rotate-12 mt-4 -ml-2"
                style={{ backgroundColor: "#6366f1", color: "#ffffff" }}
              >
                <Lightbulb className="w-4 h-4" strokeWidth={2.3} />
              </div>
            </div>

            <div className="relative z-10 space-y-2.5 pr-14">
              <div
                className="inline-flex items-center gap-1 text-[11px] font-bold"
                style={{ color: "#fbbf24" }}
              >
                <Trophy className="w-3.5 h-3.5" />
                <span>Xong hết bài hôm nay!</span>
              </div>
              <h3
                className="text-base font-bold leading-snug"
                style={{ color: "#ffffff" }}
              >
                Thưởng một ván IQ Quiz!
              </h3>
              <p
                className="text-[11px] leading-relaxed"
                style={{ color: "rgba(255,255,255,0.8)" }}
              >
                Thử thách trí tuệ · nhiều bài đố vui
              </p>
              <button
                type="button"
                onClick={() => {
                  resetIqQuiz();
                  setShowIqModal(true);
                }}
                className="mt-1 inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-amber-400 hover:bg-amber-300 text-xs font-bold transition shadow"
                style={{ color: "#0f172a" }}
              >
                <Play className="w-3.5 h-3.5 fill-current" />
                <span>Chơi game ngay</span>
              </button>
            </div>
          </div>

          {/* Quick Nhập mã đề Card */}
          <section className="rounded-2xl bg-azota-card border border-azota-border p-4 shadow-card space-y-3">
            <div className="space-y-0.5">
              <div className="flex items-center gap-1.5 text-sm font-bold text-azota-text">
                <KeyRound className="w-4 h-4 text-azota-purple" />
                <span>Nhập mã đề thi</span>
              </div>
              <p className="text-xs text-azota-muted">
                Chưa tự tin thì luyện tập thêm nhé
              </p>
            </div>
            <form onSubmit={handleJoinCode} className="flex items-center gap-2">
              <input
                value={examCode}
                onChange={(e) => setExamCode(e.target.value)}
                placeholder="Nhập mã đề..."
                className="flex-1 min-w-0 h-9 px-3 rounded-xl bg-azota-canvas border border-azota-border text-xs text-azota-text placeholder:text-azota-muted focus:outline-none focus:border-azota-purple"
              />
              <button
                type="submit"
                className="h-9 px-3.5 rounded-xl bg-azota-purple hover:bg-azota-purpleHover text-xs font-semibold shrink-0 transition"
                style={{ color: "#ffffff" }}
              >
                Vào thi
              </button>
            </form>
          </section>
        </aside>
      </div>

      {/* Modal: Tự học 30 giây */}
      {showSelfStudy && (
        <div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setShowSelfStudy(false)}
        >
          <div
            className="w-full max-w-xl rounded-2xl bg-azota-card border border-azota-border p-6 shadow-2xl space-y-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-azota-text inline-flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-azota-purple" />
                  Tự học 30 giây
                </h3>
                <p className="text-xs text-azota-muted mt-0.5">
                  Chọn môn học bạn muốn ôn tập để bắt đầu làm đề ngay.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowSelfStudy(false)}
                className="p-1.5 rounded-lg text-azota-muted hover:text-azota-text hover:bg-azota-pill"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex flex-wrap gap-2">
              {SELF_STUDY_SUBJECTS.map((subj) => (
                <button
                  key={subj}
                  type="button"
                  onClick={() => setSelectedSubject(subj)}
                  className={`px-3 py-1.5 rounded-full text-xs font-semibold transition border ${
                    selectedSubject === subj
                      ? "bg-azota-purple border-azota-purple"
                      : "bg-azota-canvas border-azota-border text-azota-muted hover:text-azota-text"
                  }`}
                  style={selectedSubject === subj ? { color: "#ffffff" } : undefined}
                >
                  {subj}
                </button>
              ))}
            </div>

            <div className="max-h-72 overflow-y-auto space-y-2.5 pr-1">
              {filteredStudyExams.length === 0 ? (
                <div className="rounded-xl bg-azota-canvas border border-azota-borderSubtle p-6 text-center text-xs text-azota-muted">
                  Hiện chưa có đề công khai nào. Hãy nhập mã đề do giáo viên cung cấp nhé.
                </div>
              ) : (
                filteredStudyExams.slice(0, 12).map((exam) => (
                  <div
                    key={exam.id}
                    className="rounded-xl bg-azota-canvas border border-azota-borderSubtle p-3.5 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="text-sm font-semibold text-azota-text truncate">
                        {exam.title}
                      </div>
                      <div className="text-[11px] text-azota-muted">
                        {exam.subject} · {exam.total_questions} câu · {exam.duration_min} phút
                      </div>
                    </div>
                    <Link
                      href={`/exam/${encodeURIComponent(exam.code)}`}
                      onClick={() => setShowSelfStudy(false)}
                      className="h-8 px-3.5 rounded-lg bg-azota-purple hover:bg-azota-purpleHover text-xs font-semibold inline-flex items-center shrink-0 transition"
                      style={{ color: "#ffffff" }}
                    >
                      Luyện ngay
                    </Link>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Modal: IQ Quiz mini-game */}
      {showIqModal && (
        <div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setShowIqModal(false)}
        >
          <div
            className="w-full max-w-lg rounded-2xl bg-azota-card border border-azota-border p-6 shadow-2xl space-y-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3">
              <div className="inline-flex items-center gap-2 text-sm font-bold text-azota-text">
                <Trophy className="w-4 h-4 text-amber-400" />
                <span>IQ Quiz - Thử thách trí tuệ</span>
              </div>
              <button
                type="button"
                onClick={() => setShowIqModal(false)}
                className="p-1.5 rounded-lg text-azota-muted hover:text-azota-text hover:bg-azota-pill"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {iqFinished ? (
              <div className="py-4 text-center space-y-4">
                <div className="w-16 h-16 rounded-full bg-amber-400/20 border border-amber-400/40 text-amber-400 flex items-center justify-center mx-auto">
                  <Trophy className="w-8 h-8" />
                </div>
                <div className="space-y-1">
                  <div className="text-xl font-bold text-azota-text">
                    Bạn đạt {iqScore} / {IQ_QUESTIONS.length} điểm!
                  </div>
                  <p className="text-xs text-azota-muted">
                    {iqScore >= 4
                      ? "Xuất sắc! Tư duy logic của bạn rất nhạy bén."
                      : iqScore >= 2
                        ? "Khá lắm! Thử chơi lại để đạt điểm tuyệt đối nhé."
                        : "Cố lên nhé! Đọc kỹ giải thích rồi thử lại nha."}
                  </p>
                </div>
                <div className="flex items-center justify-center gap-3 pt-1">
                  <button
                    type="button"
                    onClick={resetIqQuiz}
                    className="h-9 px-4 rounded-xl bg-azota-purple hover:bg-azota-purpleHover text-xs font-semibold inline-flex items-center gap-1.5 transition"
                    style={{ color: "#ffffff" }}
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Chơi lại
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowIqModal(false)}
                    className="h-9 px-4 rounded-xl bg-azota-pill hover:bg-azota-cardHover border border-azota-border text-xs font-semibold text-azota-text"
                  >
                    Đóng
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                {/* Progress bar */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-[11px] text-azota-muted">
                    <span>
                      Câu {iqIndex + 1} / {IQ_QUESTIONS.length}
                    </span>
                    <span>Điểm: {iqScore}</span>
                  </div>
                  <div className="h-1.5 rounded-full bg-azota-canvas overflow-hidden">
                    <div
                      className="h-full bg-azota-purple transition-all"
                      style={{ width: `${((iqIndex + 1) / IQ_QUESTIONS.length) * 100}%` }}
                    />
                  </div>
                </div>

                <div className="text-sm font-semibold text-azota-text leading-relaxed">
                  {currentIq.q}
                </div>

                <div className="grid grid-cols-1 gap-2">
                  {currentIq.options.map((opt, idx) => {
                    const isChosen = iqSelected === idx;
                    const isCorrect = idx === currentIq.answer;
                    let cls =
                      "bg-azota-canvas border-azota-border text-azota-text hover:border-azota-purple";
                    if (iqSelected !== null) {
                      if (isCorrect) {
                        cls = "bg-emerald-500/15 border-emerald-500 text-emerald-500";
                      } else if (isChosen) {
                        cls = "bg-rose-500/15 border-rose-500 text-rose-500";
                      } else {
                        cls = "bg-azota-canvas border-azota-borderSubtle text-azota-muted opacity-70";
                      }
                    }
                    return (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => handleSelectIqOption(idx)}
                        disabled={iqSelected !== null}
                        className={`w-full text-left px-4 py-2.5 rounded-xl border text-xs font-medium transition ${cls}`}
                      >
                        <span className="font-bold mr-2">
                          {String.fromCharCode(65 + idx)}.
                        </span>
                        {opt}
                      </button>
                    );
                  })}
                </div>

                {iqSelected !== null && (
                  <div className="rounded-xl bg-azota-canvas border border-azota-borderSubtle p-3 text-xs text-azota-muted leading-relaxed">
                    <span className="font-semibold text-azota-text">Giải thích: </span>
                    {currentIq.explain}
                  </div>
                )}

                <div className="flex justify-end pt-1">
                  <button
                    type="button"
                    disabled={iqSelected === null}
                    onClick={handleNextIq}
                    className="h-9 px-5 rounded-xl bg-azota-purple hover:bg-azota-purpleHover disabled:opacity-40 text-xs font-semibold transition"
                    style={{ color: "#ffffff" }}
                  >
                    {iqIndex + 1 >= IQ_QUESTIONS.length ? "Xem kết quả" : "Câu tiếp theo"}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
