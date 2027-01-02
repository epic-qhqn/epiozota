"use client";

import {
  ArchiveRestore,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Clock,
  GraduationCap,
  Plus,
  Search,
  Trash2,
  X,
} from "lucide-react";
import Link from "next/link";
import React, { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { AppShell } from "@/components/layout/AppShell";
import type { CourseDTO, UserDTO } from "@/lib/types";

interface PracticeExam {
  id: string;
  code: string;
  title: string;
  subject: string;
  duration_min: number;
  total_questions: number;
}

const SUBJECTS = [
  "Tổng hợp",
  "Toán học",
  "Vật lí",
  "Hóa học",
  "Sinh học",
  "Ngữ văn",
  "Tiếng Anh",
  "Lịch sử",
  "Địa lí",
  "Tin học",
];

type CourseTab = "learning" | "completed" | "practice";

export default function CoursesPage() {
  const [user, setUser] = useState<UserDTO | null>(null);
  const [authLoaded, setAuthLoaded] = useState(false);
  const [tab, setTab] = useState<CourseTab>("learning");
  const [showArchived, setShowArchived] = useState(false);
  const [courses, setCourses] = useState<CourseDTO[]>([]);
  const [practiceExams, setPracticeExams] = useState<PracticeExam[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");

  // Teacher create modal
  const [showCreate, setShowCreate] = useState(false);
  const [title, setTitle] = useState("");
  const [subject, setSubject] = useState("Tổng hợp");
  const [gradeLevel, setGradeLevel] = useState("");
  const [description, setDescription] = useState("");
  const [saving, setSaving] = useState(false);

  const loadData = (role?: string) => {
    setLoading(true);
    const scope = role === "student" ? "student" : "mine";
    const reqs: Promise<void>[] = [
      fetch(`/api/courses?scope=${scope}`)
        .then((r) => r.json())
        .then((d) => setCourses(d.courses || []))
        .catch(() => {}),
    ];
    if (role === "student") {
      reqs.push(
        fetch("/api/student/dashboard")
          .then((r) => r.json())
          .then((d) => setPracticeExams(d.all_exams || []))
          .catch(() => {})
      );
    }
    void Promise.all(reqs).finally(() => setLoading(false));
  };

  useEffect(() => {
    fetch("/api/auth/me")
      .then((r) => r.json())
      .then((d) => {
        setUser(d.user || null);
        loadData(d.user?.role || "student");
      })
      .catch(() => loadData("student"))
      .finally(() => setAuthLoaded(true));
  }, []);

  const isStudent = !user || user.role === "student";

  const handleCreateCourse = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    setSaving(true);
    try {
      const res = await fetch("/api/courses", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: title.trim(),
          subject,
          grade_level: gradeLevel.trim(),
          description: description.trim(),
          status: "published",
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Không tạo được khóa học.");
        return;
      }
      toast.success("Đã tạo khóa học mới.");
      setShowCreate(false);
      setTitle("");
      setDescription("");
      loadData(user?.role);
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteCourse = async (c: CourseDTO) => {
    if (!confirm(`Xóa khóa học "${c.title}" và toàn bộ bài giảng bên trong?`)) return;
    const res = await fetch(`/api/courses/${c.id}`, { method: "DELETE" });
    if (res.ok) {
      toast.success("Đã xóa khóa học.");
      setCourses((prev) => prev.filter((x) => x.id !== c.id));
    }
  };

  const toggleArchiveCourse = async (c: CourseDTO) => {
    if (!user) {
      toast.error("Vui lòng đăng nhập để lưu trữ khóa học.");
      window.dispatchEvent(new Event("epiozota:open-auth"));
      return;
    }
    const nextArchived = !c.archived;
    const res = await fetch("/api/student/archives", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ item_type: "course", item_id: c.id, archived: nextArchived }),
    });
    if (res.ok) {
      setCourses((prev) =>
        prev.map((x) => (x.id === c.id ? { ...x, archived: nextArchived } : x))
      );
      toast.success(nextArchived ? "Đã lưu trữ khóa học." : "Đã khôi phục khóa học.");
    }
  };

  const learningCourses = useMemo(
    () => courses.filter((c) => !c.archived && (c.progress_pct ?? 0) < 100),
    [courses]
  );
  const completedCourses = useMemo(
    () => courses.filter((c) => !c.archived && (c.lesson_count ?? 0) > 0 && (c.progress_pct ?? 0) >= 100),
    [courses]
  );
  const archivedCourses = useMemo(() => courses.filter((c) => c.archived), [courses]);

  if (!authLoaded) {
    return (
      <AppShell backHref="/" backLabel="Quay lại">
        <div className="p-16 text-center text-sm text-azota-muted">Đang tải...</div>
      </AppShell>
    );
  }

  if (isStudent) {
    const shownCourses = showArchived
      ? archivedCourses
      : tab === "completed"
      ? completedCourses
      : learningCourses;

    return (
      <AppShell backHref="/" backLabel="Quay lại">
        <div className="max-w-5xl mx-auto px-4 sm:px-3.5 sm:px-6 py-5 sm:py-7 space-y-5">
          <div className="space-y-0.5">
            <h1 className="text-xl font-bold text-azota-text">
              {showArchived ? "Đã lưu trữ" : "Khóa học"}
            </h1>
            <p className="text-xs text-azota-muted">{learningCourses.length} khóa đang học</p>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            {showArchived ? (
              <button
                type="button"
                onClick={() => setShowArchived(false)}
                className="h-9 px-4 rounded-xl bg-azota-card border border-azota-border text-xs font-semibold text-azota-text hover:bg-azota-cardHover"
              >
                Quay lại danh sách khóa học
              </button>
            ) : (
              <div className="inline-flex flex-wrap items-center gap-0.5 rounded-full bg-azota-card border border-azota-border p-1 shadow-card">
                <button
                  type="button"
                  onClick={() => setTab("learning")}
                  className={`h-8 px-4 rounded-full text-xs font-semibold transition inline-flex items-center gap-1.5 ${
                    tab === "learning" ? "bg-azota-purple shadow-sm" : "text-azota-muted hover:text-azota-text"
                  }`}
                  style={tab === "learning" ? { color: "#ffffff" } : undefined}
                >
                  <span>Đang học</span>
                  <span
                    className={`min-w-[18px] h-[18px] px-1 rounded-full text-[10px] font-bold inline-flex items-center justify-center ${
                      tab === "learning" ? "bg-white/25" : "bg-azota-pill text-azota-muted"
                    }`}
                  >
                    {learningCourses.length}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setTab("completed")}
                  className={`h-8 px-4 rounded-full text-xs font-semibold transition ${
                    tab === "completed" ? "bg-azota-purple shadow-sm" : "text-azota-muted hover:text-azota-text"
                  }`}
                  style={tab === "completed" ? { color: "#ffffff" } : undefined}
                >
                  Đã học xong ({completedCourses.length})
                </button>
                <button
                  type="button"
                  onClick={() => setTab("practice")}
                  className={`h-8 px-4 rounded-full text-xs font-semibold transition ${
                    tab === "practice" ? "bg-azota-purple shadow-sm" : "text-azota-muted hover:text-azota-text"
                  }`}
                  style={tab === "practice" ? { color: "#ffffff" } : undefined}
                >
                  Tự luyện
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={() => setShowArchived((v) => !v)}
              className={`h-9 px-3.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 shadow-card ${
                showArchived
                  ? "bg-azota-purple border-azota-purple"
                  : "bg-azota-card border-azota-border text-azota-text hover:bg-azota-cardHover"
              }`}
              style={showArchived ? { color: "#ffffff" } : undefined}
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Đã lưu trữ · {archivedCourses.length}</span>
            </button>
          </div>

          {!showArchived && tab === "practice" ? (
            practiceExams.length > 0 ? (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {practiceExams.map((exam) => (
                  <div
                    key={exam.id}
                    className="rounded-2xl bg-azota-card border border-azota-border p-4 shadow-card flex flex-col justify-between gap-4"
                  >
                    <div className="space-y-1.5 min-w-0">
                      <span className="inline-block px-2 py-0.5 rounded-full bg-azota-pill border border-azota-borderSubtle text-[10px] font-semibold text-azota-muted">
                        {exam.subject || "Tổng hợp"}
                      </span>
                      <div className="text-sm font-bold text-azota-text truncate">{exam.title}</div>
                      <div className="text-[11px] text-azota-muted flex items-center gap-2">
                        <span>{exam.total_questions} câu</span>
                        <span>·</span>
                        <span className="inline-flex items-center gap-0.5">
                          <Clock className="w-3 h-3" /> {exam.duration_min} phút
                        </span>
                      </div>
                    </div>
                    <Link
                      href={`/exam/${encodeURIComponent(exam.code)}`}
                      className="h-8 px-3 rounded-lg bg-azota-purple hover:bg-azota-purpleHover text-xs font-semibold inline-flex items-center justify-center gap-1"
                      style={{ color: "#ffffff" }}
                    >
                      <span>Luyện ngay</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </Link>
                  </div>
                ))}
              </div>
            ) : (
              <div className="rounded-2xl bg-azota-card border border-azota-border py-16 px-6 text-center shadow-card">
                <div className="text-sm font-bold text-azota-text">Chưa có đề tự luyện nào</div>
              </div>
            )
          ) : loading ? (
            <div className="text-center text-sm text-azota-muted py-12">Đang tải...</div>
          ) : shownCourses.length === 0 ? (
            <div className="rounded-2xl bg-azota-card border border-azota-border py-16 px-6 text-center shadow-card">
              <div className="flex flex-col items-center justify-center gap-3">
                <div
                  className="w-12 h-12 rounded-2xl flex items-center justify-center"
                  style={{
                    backgroundColor: "rgb(var(--az-purple) / 0.12)",
                    color: "rgb(var(--az-purple))",
                  }}
                >
                  <BookOpen className="w-6 h-6" strokeWidth={1.8} />
                </div>
                <div className="space-y-1">
                  <div className="text-sm font-bold text-azota-text">
                    {showArchived
                      ? "Chưa có khóa học đã lưu trữ"
                      : tab === "completed"
                      ? "Chưa có khóa học đã hoàn thành"
                      : "Chưa có khóa học đang học"}
                  </div>
                  <p className="text-xs text-azota-muted">
                    Khóa học được giáo viên xuất bản sẽ hiện ở đây.
                  </p>
                </div>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {shownCourses.map((c) => (
                <div
                  key={c.id}
                  className="rounded-2xl bg-azota-card border border-azota-border p-5 shadow-card flex flex-col justify-between gap-4"
                >
                  <div className="space-y-2 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <span className="px-2 py-0.5 rounded-full bg-azota-pill text-[10px] font-semibold text-azota-muted">
                        {c.subject || "Tổng hợp"}
                      </span>
                      {(c.progress_pct ?? 0) >= 100 && (c.lesson_count ?? 0) > 0 && (
                        <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-400">
                          <CheckCircle2 className="w-3 h-3" /> Hoàn thành
                        </span>
                      )}
                    </div>
                    <div className="text-sm font-bold text-azota-text line-clamp-2">{c.title}</div>
                    <div className="text-[11px] text-azota-muted">
                      GV: {c.owner_name || "Giáo viên"} · {c.lesson_count ?? 0} bài học
                    </div>
                    <div className="space-y-1 pt-1">
                      <div className="flex justify-between text-[10px] text-azota-muted">
                        <span>Tiến độ</span>
                        <span className="font-semibold text-azota-text">{c.progress_pct ?? 0}%</span>
                      </div>
                      <div className="h-1.5 rounded-full bg-azota-canvas overflow-hidden">
                        <div
                          className="h-full rounded-full bg-azota-purple transition-[width]"
                          style={{ width: `${c.progress_pct ?? 0}%` }}
                        />
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Link
                      href={`/courses/${c.id}`}
                      className="flex-1 h-9 rounded-xl bg-azota-purple hover:bg-azota-purpleHover text-xs font-semibold inline-flex items-center justify-center gap-1"
                      style={{ color: "#ffffff" }}
                    >
                      <span>{c.enrolled ? "Học tiếp" : "Vào học"}</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </Link>
                    <button
                      type="button"
                      onClick={() => void toggleArchiveCourse(c)}
                      title={c.archived ? "Khôi phục" : "Lưu trữ"}
                      className="h-9 w-9 rounded-xl bg-azota-pill border border-azota-border text-azota-muted hover:text-azota-text flex items-center justify-center"
                    >
                      {c.archived ? (
                        <ArchiveRestore className="w-3.5 h-3.5" />
                      ) : (
                        <Trash2 className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </AppShell>
    );
  }

  // Teacher / Admin view
  const filteredTeacherCourses = courses.filter((c) => {
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return `${c.title} ${c.subject} ${c.grade_level}`.toLowerCase().includes(q);
  });

  return (
    <AppShell backHref="/" backLabel="Quay lại">
      <div className="max-w-6xl mx-auto px-4 sm:px-3.5 sm:px-6 py-5 sm:py-7 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold text-azota-text">Khóa học</h1>
            <p className="text-xs text-azota-muted mt-0.5">{courses.length} khóa học</p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            {courses.length > 0 && (
              <div className="relative w-56">
                <Search className="w-4 h-4 text-azota-muted absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Tìm khóa học..."
                  className="w-full h-9 pl-9 pr-3 rounded-xl bg-azota-card border border-azota-border text-xs text-azota-text"
                />
              </div>
            )}
            <button
              type="button"
              onClick={() => setShowCreate(true)}
              className="h-9 px-4 rounded-xl bg-azota-purple hover:bg-azota-purpleHover text-xs font-semibold inline-flex items-center gap-1.5 shadow-glowPurple"
              style={{ color: "#ffffff" }}
            >
              <Plus className="w-4 h-4" /> Tạo khóa học
            </button>
          </div>
        </div>

        {loading ? (
          <div className="text-center text-sm text-azota-muted py-14">Đang tải...</div>
        ) : courses.length === 0 ? (
          <div className="rounded-2xl bg-azota-card border border-azota-border p-14 text-center space-y-4 shadow-card">
            <div className="w-16 h-16 rounded-full bg-azota-purple/15 border border-dashed border-azota-purple/40 text-azota-purple flex items-center justify-center mx-auto">
              <GraduationCap className="w-9 h-9" />
            </div>
            <div className="space-y-1">
              <div className="text-base font-semibold text-azota-text">Chưa có khóa học nào</div>
              <p className="text-xs text-azota-muted">
                Tạo khóa học để sắp xếp bài giảng, video, tài liệu và đề thi theo chương.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowCreate(true)}
              className="h-10 px-5 rounded-xl bg-azota-purple hover:bg-azota-purpleHover text-sm font-semibold inline-flex items-center gap-1.5 shadow-glowPurple"
              style={{ color: "#ffffff" }}
            >
              <Plus className="w-4 h-4" /> Tạo khóa học
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredTeacherCourses.map((c) => (
              <div
                key={c.id}
                className="rounded-2xl bg-azota-card border border-azota-border p-5 flex flex-col justify-between gap-4 shadow-card hover:border-azota-purple/50 transition"
              >
                <div className="space-y-2.5 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        c.status === "published"
                          ? "bg-emerald-500/15 text-emerald-400"
                          : "bg-amber-500/15 text-amber-400"
                      }`}
                    >
                      {c.status === "published" ? "Đã xuất bản" : "Nháp"}
                    </span>
                    <span className="text-[11px] font-mono text-azota-muted">{c.code}</span>
                  </div>
                  <div className="text-base font-bold text-azota-text line-clamp-2">{c.title}</div>
                  <div className="text-xs text-azota-muted">
                    {c.subject} · {c.section_count ?? 0} chương · {c.lesson_count ?? 0} bài học
                  </div>
                  <div className="text-[11px] text-azota-muted">
                    {c.enrollment_count ?? 0} học sinh đã tham gia
                  </div>
                </div>
                <div className="pt-3 border-t border-azota-borderSubtle flex items-center justify-between gap-2">
                  <Link
                    href={`/courses/${c.id}`}
                    className="h-9 px-3.5 rounded-xl bg-azota-purple hover:bg-azota-purpleHover text-xs font-semibold inline-flex items-center gap-1"
                    style={{ color: "#ffffff" }}
                  >
                    Quản lý bài giảng <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                  <button
                    type="button"
                    onClick={() => void handleDeleteCourse(c)}
                    className="h-9 w-9 rounded-xl bg-azota-pill hover:bg-rose-500/15 border border-azota-border flex items-center justify-center text-azota-muted hover:text-rose-400"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {showCreate && (
        <div role="presentation"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-sm p-4"
          onClick={() => setShowCreate(false)}
        >
          <form
            onSubmit={(e) => void handleCreateCourse(e)}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl bg-azota-card border border-azota-border p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-azota-text">Tạo khóa học mới</h3>
              <button
                type="button"
                onClick={() => setShowCreate(false)}
                className="p-1 text-azota-muted hover:text-azota-text"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-3">
              <input
                required
                autoFocus
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Tên khóa học *"
                className="w-full h-10 rounded-xl bg-azota-canvas border border-azota-border px-3 text-sm text-azota-text"
              />
              <div className="grid grid-cols-2 gap-3">
                <select
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  className="h-10 rounded-xl bg-azota-canvas border border-azota-border px-3 text-xs text-azota-text"
                >
                  {SUBJECTS.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
                <input
                  value={gradeLevel}
                  onChange={(e) => setGradeLevel(e.target.value)}
                  placeholder="Khối (VD: Lớp 12)"
                  className="h-10 rounded-xl bg-azota-canvas border border-azota-border px-3 text-xs text-azota-text"
                />
              </div>
              <textarea
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Mô tả ngắn gọn về khóa học..."
                className="w-full rounded-xl bg-azota-canvas border border-azota-border p-3 text-xs text-azota-text"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowCreate(false)}
                className="h-9 px-4 rounded-xl bg-azota-pill border border-azota-border text-xs text-azota-text"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={saving}
                className="h-9 px-5 rounded-xl bg-azota-purple hover:bg-azota-purpleHover text-xs font-semibold disabled:opacity-50"
                style={{ color: "#ffffff" }}
              >
                {saving ? "Đang tạo..." : "Tạo khóa học"}
              </button>
            </div>
          </form>
        </div>
      )}
    </AppShell>
  );
}
