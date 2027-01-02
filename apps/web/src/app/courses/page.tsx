"use client";

import {
  ArrowRight,
  BookOpen,
  Clock,
  GraduationCap,
  Plus,
  Trash2,
} from "lucide-react";
import Link from "next/link";
import React, { useEffect, useState } from "react";
import { AppShell } from "@/components/layout/AppShell";
import type { UserDTO } from "@/lib/types";

interface PracticeExam {
  id: string;
  code: string;
  title: string;
  subject: string;
  duration_min: number;
  total_questions: number;
}

type CourseTab = "learning" | "completed" | "practice";

export default function CoursesPage() {
  const [user, setUser] = useState<UserDTO | null>(null);
  const [tab, setTab] = useState<CourseTab>("learning");
  const [showArchived, setShowArchived] = useState(false);
  const [practiceExams, setPracticeExams] = useState<PracticeExam[]>([]);

  useEffect(() => {
    fetch("/api/auth/me")
      .then((r) => r.json())
      .then((d) => setUser(d.user || null))
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (user?.role === "student") {
      fetch("/api/student/dashboard")
        .then((r) => r.json())
        .then((d) => setPracticeExams(d.all_exams || []))
        .catch(() => {});
    }
  }, [user?.role]);

  const isStudent = user?.role === "student";

  if (isStudent) {
    const emptyTitle = showArchived
      ? "Chưa có khóa học đã lưu trữ"
      : tab === "completed"
        ? "Chưa có khóa học đã hoàn thành"
        : tab === "practice"
          ? "Chưa có đề tự luyện nào"
          : "Chưa có khóa học đang học";
    const emptyDesc = showArchived
      ? "Các khóa học bạn lưu trữ sẽ hiện ở đây."
      : tab === "practice"
        ? "Khi giáo viên đăng đề công khai, bạn có thể tự luyện tại đây."
        : "Khóa học được giao hoặc bạn tham gia sẽ hiện ở đây.";

    return (
      <AppShell backHref="/" backLabel="Quay lại">
        <div className="max-w-5xl mx-auto px-6 py-7 space-y-5">
          {/* Heading matching Azota /student/courses */}
          <div className="space-y-0.5">
            <h1 className="text-xl font-bold text-azota-text">
              {showArchived ? "Đã lưu trữ" : "Khóa học"}
            </h1>
            <p className="text-xs text-azota-muted">0 khóa đang học</p>
          </div>

          {/* Tabs + archived button */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            {showArchived ? (
              <button
                type="button"
                onClick={() => setShowArchived(false)}
                className="h-9 px-4 rounded-xl bg-azota-card border border-azota-border text-xs font-semibold text-azota-text hover:bg-azota-cardHover transition"
              >
                Quay lại danh sách khóa học
              </button>
            ) : (
              <div
                role="tablist"
                aria-label="Loại khóa học"
                className="inline-flex flex-wrap items-center gap-0.5 rounded-full bg-azota-card border border-azota-border p-1 shadow-card"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={tab === "learning"}
                  onClick={() => setTab("learning")}
                  className={`h-8 px-4 rounded-full text-xs font-semibold transition inline-flex items-center gap-1.5 ${
                    tab === "learning"
                      ? "bg-azota-purple shadow-sm"
                      : "text-azota-muted hover:text-azota-text"
                  }`}
                  style={tab === "learning" ? { color: "#ffffff" } : undefined}
                >
                  <span>Đang học</span>
                  <span
                    className={`min-w-[18px] h-[18px] px-1 rounded-full text-[10px] font-bold inline-flex items-center justify-center ${
                      tab === "learning" ? "bg-white/25" : "bg-azota-pill text-azota-muted"
                    }`}
                  >
                    0
                  </span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={tab === "completed"}
                  onClick={() => setTab("completed")}
                  className={`h-8 px-4 rounded-full text-xs font-semibold transition ${
                    tab === "completed"
                      ? "bg-azota-purple shadow-sm"
                      : "text-azota-muted hover:text-azota-text"
                  }`}
                  style={tab === "completed" ? { color: "#ffffff" } : undefined}
                >
                  Đã học xong
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={tab === "practice"}
                  onClick={() => setTab("practice")}
                  className={`h-8 px-4 rounded-full text-xs font-semibold transition ${
                    tab === "practice"
                      ? "bg-azota-purple shadow-sm"
                      : "text-azota-muted hover:text-azota-text"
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
              className={`h-9 px-3.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 transition shadow-card ${
                showArchived
                  ? "bg-azota-purple border-azota-purple"
                  : "bg-azota-card border-azota-border text-azota-text hover:bg-azota-cardHover"
              }`}
              style={showArchived ? { color: "#ffffff" } : undefined}
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Đã lưu trữ · 0</span>
            </button>
          </div>

          {/* Content area */}
          {!showArchived && tab === "practice" && practiceExams.length > 0 ? (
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
                    <div className="text-sm font-bold text-azota-text truncate">
                      {exam.title}
                    </div>
                    <div className="text-[11px] text-azota-muted flex items-center gap-2">
                      <span>{exam.total_questions} câu</span>
                      <span>·</span>
                      <span className="inline-flex items-center gap-0.5">
                        <Clock className="w-3 h-3" />
                        {exam.duration_min} phút
                      </span>
                    </div>
                  </div>
                  <Link
                    href={`/exam/${encodeURIComponent(exam.code)}`}
                    className="h-8 px-3 rounded-lg bg-azota-purple hover:bg-azota-purpleHover text-xs font-semibold inline-flex items-center justify-center gap-1 transition"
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
                  <div className="text-sm font-bold text-azota-text">{emptyTitle}</div>
                  <p className="text-xs text-azota-muted">{emptyDesc}</p>
                </div>
              </div>
            </div>
          )}
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell backHref="/" backLabel="Quay lại">
      <div className="max-w-5xl mx-auto px-6 py-7 space-y-5">
        <div>
          <h1 className="text-lg font-bold text-azota-text">Khóa học</h1>
          <p className="text-xs text-azota-muted">0 khóa học - Sắp ra mắt</p>
        </div>
        <div className="rounded-2xl bg-azota-card border border-azota-border p-16 text-center space-y-4 shadow-card">
          <div className="w-16 h-16 rounded-full bg-purple-500/15 border border-dashed border-purple-400/40 text-purple-300 flex items-center justify-center mx-auto">
            <GraduationCap className="w-7 h-7" />
          </div>
          <div className="space-y-1">
            <div className="text-base font-semibold text-azota-text">Chưa có khóa học nào</div>
            <p className="text-xs text-azota-muted">
              Tính năng sắp xếp bài giảng, tài liệu và đề kiểm tra theo chương sẽ bổ sung ở giai đoạn sau.
            </p>
          </div>
          <Link
            href="/exams/new"
            className="h-10 px-5 rounded-xl bg-azota-purple hover:bg-azota-purpleHover text-sm font-semibold inline-flex items-center gap-1.5 shadow-glowPurple"
            style={{ color: "#ffffff" }}
          >
            <Plus className="w-4 h-4" /> Tạo đề kiểm tra ngay
          </Link>
        </div>
      </div>
    </AppShell>
  );
}
