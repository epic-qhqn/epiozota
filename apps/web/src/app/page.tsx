"use client";

import {
  ArrowUpRight,
  BarChart3,
  BookOpen,
  CalendarDays,
  ChevronRight,
  Clock,
  Compass,
  Copy,
  Edit3,
  ExternalLink,
  FilePlus2,
  FolderDown,
  HelpCircle,
  Landmark,
  Layers,
  ListChecks,
  MessageSquare,
  Plus,
  Bot,
  TrendingUp,
  Users,
  Video,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import React, { useEffect, useState } from "react";
import { toast } from "sonner";
import { AppShell } from "@/components/layout/AppShell";
import { StudentHomeDashboard } from "@/components/student/StudentHomeDashboard";
import type { UserDTO } from "@/lib/types";

interface TeacherOverview {
  counts: {
    exams: number;
    published_exams: number;
    classes: number;
    assignments: number;
    banks: number;
    pending_essay_grades: number;
    pending_assignment_grades: number;
  };
  recent_exams: {
    id: string;
    code: string;
    title: string;
    subject: string;
    status: string;
    total_questions: number;
    attempt_count: number;
    updated_at: string;
  }[];
  recent_assignments: {
    id: string;
    code: string;
    title: string;
    subject: string;
    status: string;
    due_at: string | null;
    submission_count: number;
    updated_at: string;
  }[];
}

interface ExamSummary {
  id: string;
  code: string;
  title: string;
  subject: string;
  duration_min: number;
  status: string;
  total_questions: number;
  attempt_count: number;
}

export default function HomePage() {
  const router = useRouter();
  const [code, setCode] = useState("");
  const [publicExams, setPublicExams] = useState<ExamSummary[]>([]);
  const [user, setUser] = useState<UserDTO | null>(null);
  const [authLoaded, setAuthLoaded] = useState(false);
  const [overview, setOverview] = useState<TeacherOverview | null>(null);

  useEffect(() => {
    fetch("/api/auth/me")
      .then((r) => r.json())
      .then((d) => {
        setUser(d.user || null);
        if (d.user && d.user.role !== "student") {
          fetch("/api/teacher/overview", { cache: "no-store" })
            .then((or) => (or.ok ? or.json() : null))
            .then((ov) => ov && setOverview(ov))
            .catch(() => {});
        }
      })
      .catch(() => {})
      .finally(() => setAuthLoaded(true));
    fetch("/api/exams?scope=public")
      .then((r) => r.json())
      .then((d) => setPublicExams(d.exams || []))
      .catch(() => {});
  }, []);

  const handleJoin = (e: React.FormEvent) => {
    e.preventDefault();
    if (!code.trim()) return;
    router.push(`/exam/${encodeURIComponent(code.trim())}`);
  };

  if (!authLoaded) {
    return (
      <AppShell>
        <div className="min-h-[60vh] flex items-center justify-center text-xs text-azota-muted">
          Đang tải trang chủ...
        </div>
      </AppShell>
    );
  }

  if (user?.role === "student") {
    return (
      <AppShell>
        <StudentHomeDashboard user={user} />
      </AppShell>
    );
  }

  return (
    <AppShell>
      <div className="max-w-6xl mx-auto px-3.5 sm:px-6 py-5 sm:py-7 space-y-7">
        {/* Welcome gradient banner dynamically themed by selected color palette */}
        <section className="epio-hero-banner rounded-2xl px-7 py-6 flex flex-col md:flex-row items-start md:items-center justify-between gap-5 shadow-glowPurple border border-white/15">
          <div className="space-y-1.5">
            <h1 className="text-xl md:text-2xl font-bold tracking-tight" style={{ color: "#ffffff" }}>
              Chào mừng bạn đến với Epiozota
            </h1>
            <p className="text-sm" style={{ color: "rgba(255,255,255,0.88)" }}>
              Tạo đề thi từ Word/PDF miễn phí cho mọi tài khoản, tổ chức thi và quản lý kết quả - tất cả ở một nơi.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <form onSubmit={handleJoin} className="flex items-center gap-1.5">
              <input
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="Nhập mã đề thi..."
                className="h-10 w-36 sm:w-44 rounded-xl bg-black/25 border border-white/25 px-3 text-xs placeholder:text-white/80 focus:outline-none focus:border-white/60"
                style={{ color: "#ffffff" }}
              />
              <button
                type="submit"
                className="h-10 px-3 rounded-xl bg-white/15 hover:bg-white/25 border border-white/25 text-xs font-medium transition inline-flex items-center gap-1"
                style={{ color: "#ffffff" }}
              >
                <span>Mở đề</span>
                <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            </form>
            <Link
              href="/exams/new"
              className="h-10 px-4 rounded-xl bg-white hover:bg-slate-100 text-xs font-semibold inline-flex items-center gap-1.5 shadow transition"
              style={{ color: "#0f172a" }}
            >
              <Compass className="w-4 h-4 text-azota-purple" />
              <span>Tạo đề ngay</span>
            </Link>
          </div>
        </section>

        {/* Compact Teacher KPI strip */}
        {overview && (
          <section className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
            <Link
              href="/exams"
              className="rounded-2xl bg-azota-card hover:bg-azota-cardHover border border-azota-border p-4 transition flex items-center justify-between gap-3"
            >
              <div>
                <div className="text-xs text-azota-muted">Đề thi của tôi</div>
                <div className="text-2xl font-bold text-azota-text mt-0.5">
                  {overview.counts.exams}
                </div>
                <div className="text-[11px] text-azota-muted">
                  {overview.counts.published_exams} đã xuất bản
                </div>
              </div>
              <span className="w-10 h-10 rounded-xl bg-azota-purple/15 text-azota-purple flex items-center justify-center shrink-0">
                <FolderDown className="w-5 h-5" />
              </span>
            </Link>
            <Link
              href="/classes"
              className="rounded-2xl bg-azota-card hover:bg-azota-cardHover border border-azota-border p-4 transition flex items-center justify-between gap-3"
            >
              <div>
                <div className="text-xs text-azota-muted">Lớp học</div>
                <div className="text-2xl font-bold text-azota-text mt-0.5">
                  {overview.counts.classes}
                </div>
                <div className="text-[11px] text-azota-muted">Quản lý danh sách lớp</div>
              </div>
              <span className="w-10 h-10 rounded-xl bg-blue-500/15 text-blue-400 flex items-center justify-center shrink-0">
                <Layers className="w-5 h-5" />
              </span>
            </Link>
            <Link
              href="/assignments"
              className="rounded-2xl bg-azota-card hover:bg-azota-cardHover border border-azota-border p-4 transition flex items-center justify-between gap-3"
            >
              <div>
                <div className="text-xs text-azota-muted">Bài tập</div>
                <div className="text-2xl font-bold text-azota-text mt-0.5">
                  {overview.counts.assignments}
                </div>
                <div className="text-[11px] text-azota-muted">
                  {overview.counts.banks} ngân hàng câu hỏi
                </div>
              </div>
              <span className="w-10 h-10 rounded-xl bg-emerald-500/15 text-emerald-400 flex items-center justify-center shrink-0">
                <ListChecks className="w-5 h-5" />
              </span>
            </Link>
            <Link
              href={
                overview.counts.pending_assignment_grades > 0 ? "/assignments" : "/exams"
              }
              className={`rounded-2xl bg-azota-card hover:bg-azota-cardHover border p-4 transition flex items-center justify-between gap-3 ${
                overview.counts.pending_essay_grades +
                  overview.counts.pending_assignment_grades >
                0
                  ? "border-amber-500/50"
                  : "border-azota-border"
              }`}
            >
              <div>
                <div className="text-xs text-azota-muted">Chờ chấm</div>
                <div className="text-2xl font-bold text-amber-400 mt-0.5">
                  {overview.counts.pending_essay_grades +
                    overview.counts.pending_assignment_grades}
                </div>
                <div className="text-[11px] text-azota-muted">
                  {overview.counts.pending_essay_grades} tự luận ·{" "}
                  {overview.counts.pending_assignment_grades} bài tập
                </div>
              </div>
              <span className="w-10 h-10 rounded-xl bg-amber-500/15 text-amber-400 flex items-center justify-center shrink-0">
                <Clock className="w-5 h-5" />
              </span>
            </Link>
          </section>
        )}

        {/* Recent work strip */}
        {overview && overview.recent_exams.length > 0 && (
          <section className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-azota-text">
                Tiếp tục làm việc gần đây
              </h2>
              <div className="flex items-center gap-3">
                <Link href="/analytics" className="text-xs font-medium text-azota-purple hover:underline inline-flex items-center gap-1">
                  <BarChart3 className="w-3.5 h-3.5" /> Thống kê tổng hợp
                </Link>
                <Link href="/exams" className="text-xs font-medium text-azota-purple hover:underline">
                  Xem tất cả đề
                </Link>
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {overview.recent_exams.map((ex) => (
                <div
                  key={ex.id}
                  className="rounded-2xl bg-azota-card border border-azota-border p-4 flex flex-col justify-between gap-3 shadow-card"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10px] font-mono font-semibold text-azota-purple bg-azota-purple/10 px-2 py-0.5 rounded-md">
                        {ex.code}
                      </span>
                      <span
                        className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${
                          ex.status === "published"
                            ? "bg-emerald-500/15 text-emerald-400"
                            : "bg-azota-pill text-azota-muted"
                        }`}
                      >
                        {ex.status === "published" ? "Xuất bản" : "Nháp"}
                      </span>
                    </div>
                    <div className="text-sm font-semibold text-azota-text line-clamp-2 pt-0.5">
                      {ex.title}
                    </div>
                    <div className="text-[11px] text-azota-muted">
                      {ex.total_questions} câu · {ex.attempt_count} lượt thi
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 pt-2 border-t border-azota-borderSubtle">
                    <Link
                      href={`/exams/${ex.id}/edit`}
                      className="flex-1 h-8 rounded-lg bg-azota-pill hover:bg-azota-cardHover border border-azota-border text-[11px] font-medium text-azota-text inline-flex items-center justify-center gap-1"
                    >
                      <Edit3 className="w-3 h-3" /> Sửa
                    </Link>
                    <Link
                      href={`/exams/${ex.id}/attempts`}
                      className="flex-1 h-8 rounded-lg bg-azota-pill hover:bg-azota-cardHover border border-azota-border text-[11px] font-medium text-azota-text inline-flex items-center justify-center gap-1"
                    >
                      <Users className="w-3 h-3" /> Bài thi
                    </Link>
                    <button
                      type="button"
                      title="Sao chép link làm bài"
                      onClick={() => {
                        navigator.clipboard.writeText(`${window.location.origin}/exam/${ex.code}`);
                        toast.success(`Đã sao chép link đề ${ex.code}`);
                      }}
                      className="h-8 w-8 rounded-lg bg-azota-pill hover:bg-azota-cardHover border border-azota-border text-azota-muted hover:text-azota-text inline-flex items-center justify-center shrink-0"
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Bắt đầu ngay section matching Azota teacher dashboard */}
        <section className="space-y-3.5">
          <h2 className="text-sm font-semibold text-azota-text">Bắt đầu ngay</h2>
          <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_340px] gap-4 items-stretch">
            {/* Left 2x2 action cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Link
                href="/exams/new"
                className="group rounded-2xl bg-azota-card hover:bg-azota-cardHover border border-azota-border p-5 flex items-center justify-between gap-4 transition shadow-card"
              >
                <div className="flex items-center gap-4 min-w-0">
                  <span className="w-11 h-11 rounded-xl bg-purple-500/20 border border-purple-400/30 text-purple-700 dark:text-purple-300 flex items-center justify-center shrink-0">
                    <FilePlus2 className="w-5 h-5" />
                  </span>
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-azota-text group-hover:text-purple-200 transition">
                      Tạo bài tập hoặc đề thi
                    </div>
                    <div className="text-xs text-azota-muted truncate">
                      Từ file Word, PDF hoặc soạn trực tiếp
                    </div>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-azota-muted group-hover:text-azota-text shrink-0" />
              </Link>

              <Link
                href="/bank"
                className="group rounded-2xl bg-azota-card hover:bg-azota-cardHover border border-azota-border p-5 flex items-center justify-between gap-4 transition shadow-card"
              >
                <div className="flex items-center gap-4 min-w-0">
                  <span className="w-11 h-11 rounded-xl bg-indigo-500/20 border border-indigo-400/30 text-indigo-700 dark:text-indigo-300 flex items-center justify-center shrink-0">
                    <Landmark className="w-5 h-5" />
                  </span>
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-azota-text group-hover:text-indigo-200 transition">
                      Ngân hàng câu hỏi
                    </div>
                    <div className="text-xs text-azota-muted truncate">
                      Quản lý và tạo đề theo ma trận
                    </div>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-azota-muted group-hover:text-azota-text shrink-0" />
              </Link>

              <Link
                href="/exams"
                className="group rounded-2xl bg-azota-card hover:bg-azota-cardHover border border-azota-border p-5 flex items-center justify-between gap-4 transition shadow-card"
              >
                <div className="flex items-center gap-4 min-w-0">
                  <span className="w-11 h-11 rounded-xl bg-emerald-500/20 border border-emerald-400/30 text-emerald-700 dark:text-emerald-300 flex items-center justify-center shrink-0">
                    <FolderDown className="w-5 h-5" />
                  </span>
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-azota-text group-hover:text-emerald-200 transition">
                      Kho đề thi của tôi
                    </div>
                    <div className="text-xs text-azota-muted truncate">
                      Quản lý thư mục, chia sẻ link &amp; QR
                    </div>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-azota-muted group-hover:text-azota-text shrink-0" />
              </Link>

              <Link
                href="/assignments"
                className="group rounded-2xl bg-azota-card hover:bg-azota-cardHover border border-azota-border p-5 flex items-center justify-between gap-4 transition shadow-card"
              >
                <div className="flex items-center gap-4 min-w-0">
                  <span className="w-11 h-11 rounded-xl bg-amber-500/20 border border-amber-400/30 text-amber-700 dark:text-amber-300 flex items-center justify-center shrink-0">
                    <ListChecks className="w-5 h-5" />
                  </span>
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-azota-text group-hover:text-amber-200 transition">
                      Bài tập &amp; Luyện tập
                    </div>
                    <div className="text-xs text-azota-muted truncate">
                      Giao bài và xem tiến độ làm bài
                    </div>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-azota-muted group-hover:text-azota-text shrink-0" />
              </Link>
            </div>

            {/* Right tall card: Khóa học trực tuyến */}
            <div className="rounded-2xl bg-azota-card border border-azota-border p-5 flex flex-col justify-between gap-4 shadow-card">
              <div className="space-y-3.5">
                <div className="flex items-start gap-3">
                  <span className="w-10 h-10 rounded-xl bg-azota-purple text-white flex items-center justify-center shrink-0">
                    <BookOpen className="w-5 h-5" />
                  </span>
                  <div>
                    <div className="text-sm font-bold text-azota-text">Khóa học trực tuyến</div>
                    <p className="text-xs text-azota-muted mt-0.5 leading-relaxed">
                      Gom bài giảng, tài liệu và đề kiểm tra thành lộ trình học tập rõ ràng.
                    </p>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2.5 text-[11px] text-azota-muted pt-1">
                  <div className="flex items-center gap-1.5">
                    <BookOpen className="w-3.5 h-3.5 text-azota-muted shrink-0" />
                    <span>Chương, bài rõ ràng</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Video className="w-3.5 h-3.5 text-azota-muted shrink-0" />
                    <span>Video, tài liệu, đề</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <CalendarDays className="w-3.5 h-3.5 text-azota-muted shrink-0" />
                    <span>Giao theo lịch</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <TrendingUp className="w-3.5 h-3.5 text-azota-muted shrink-0" />
                    <span>Theo dõi tiến độ</span>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5 pt-2">
                <Link
                  href="/courses"
                  className="h-9 rounded-xl bg-azota-purple hover:bg-azota-purpleHover text-xs font-semibold text-white inline-flex items-center justify-center gap-1 transition"
                >
                  <Plus className="w-3.5 h-3.5" /> Tạo khóa học
                </Link>
                <Link
                  href="/courses"
                  className="h-9 rounded-xl bg-azota-pill hover:bg-azota-cardHover border border-azota-border text-xs font-medium text-azota-text inline-flex items-center justify-center transition"
                >
                  Khóa học của tôi
                </Link>
              </div>
            </div>
          </div>
        </section>

        {/* Hỗ trợ section matching Azota teacher dashboard */}
        <section className="space-y-3.5">
          <h2 className="text-sm font-semibold text-azota-text">Hỗ trợ</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              { href: "/exams/new", icon: HelpCircle, color: "bg-purple-500/20 text-purple-700 dark:text-purple-300", title: "Hướng dẫn", desc: "Quy chuẩn file đề .docx / .pdf", ext: false },
              { href: "/exams/new", icon: Bot, color: "bg-indigo-500/20 text-indigo-700 dark:text-indigo-300", title: "Tính năng mới", desc: "DSL Editor & AI dự phòng rẻ nhất", ext: false },
              { href: "/history", icon: MessageSquare, color: "bg-emerald-500/20 text-emerald-700 dark:text-emerald-300", title: "Lịch sử làm bài", desc: "Xem lại điểm và chi tiết câu", ext: false },
              { href: "/account", icon: ExternalLink, color: "bg-blue-500/20 text-blue-700 dark:text-blue-300", title: "Cài đặt tài khoản", desc: "Hồ sơ, mật khẩu, định dạng ngày", ext: false },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <Link
                  key={item.title}
                  href={item.href}
                  className="rounded-2xl bg-azota-card hover:bg-azota-cardHover border border-azota-border p-4 flex items-center justify-between gap-3 transition"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${item.color}`}>
                      <Icon className="w-4 h-4" />
                    </span>
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-azota-text truncate">{item.title}</div>
                      <div className="text-[11px] text-azota-muted truncate">{item.desc}</div>
                    </div>
                  </div>
                  <ChevronRight className="w-4 h-4 text-azota-muted shrink-0" />
                </Link>
              );
            })}
          </div>
        </section>

        {/* Published community exams */}
        {publicExams.length > 0 && (
          <section className="space-y-3.5">
            <h2 className="text-sm font-semibold text-azota-text">Đề thi đã xuất bản gần đây</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {publicExams.map((ex) => (
                <Link
                  key={ex.id}
                  href={`/exam/${ex.code}`}
                  className="rounded-2xl bg-azota-card hover:bg-azota-cardHover border border-azota-border p-4 space-y-2.5 transition"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="font-semibold text-sm text-azota-text line-clamp-2">{ex.title}</div>
                    <span className="shrink-0 px-2 py-0.5 rounded-md bg-purple-500/20 text-purple-700 dark:text-purple-200 text-[11px] font-mono">
                      {ex.code}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-azota-muted">
                    <span>{ex.total_questions} câu</span>
                    <span>{ex.duration_min} phút</span>
                    <span>{ex.attempt_count} lượt</span>
                  </div>
                </Link>
              ))}
            </div>
          </section>
        )}
      </div>
    </AppShell>
  );
}
