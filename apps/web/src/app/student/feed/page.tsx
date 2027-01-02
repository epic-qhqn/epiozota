"use client";

import {
  ArrowRight,
  Clock,
  Eye,
  EyeOff,
  Layers,
  MessageSquareText,
  User as UserIcon,
} from "lucide-react";
import Link from "next/link";
import React, { useEffect, useMemo, useState } from "react";
import { AppShell } from "@/components/layout/AppShell";

interface FeedExam {
  id: string;
  code: string;
  title: string;
  subject: string;
  duration_min: number;
  total_questions: number;
  updated_at: string;
  owner_name: string | null;
}

interface EnrolledClass {
  id: string;
  name: string;
  grade: string;
  school_year: string;
}

const HIDDEN_TEACHERS_KEY = "epio_student_hidden_teachers";

export default function StudentFeedPage() {
  const [exams, setExams] = useState<FeedExam[]>([]);
  const [classes, setClasses] = useState<EnrolledClass[]>([]);
  const [hiddenTeachers, setHiddenTeachers] = useState<string[]>([]);
  const [showHidden, setShowHidden] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(HIDDEN_TEACHERS_KEY) || "[]");
      if (Array.isArray(saved)) setHiddenTeachers(saved.filter((x) => typeof x === "string"));
    } catch {}

    fetch("/api/student/dashboard")
      .then((r) => r.json())
      .then((d) => {
        setExams(d.all_exams || []);
        setClasses(d.enrolled_classes || []);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const persistHidden = (next: string[]) => {
    setHiddenTeachers(next);
    try {
      localStorage.setItem(HIDDEN_TEACHERS_KEY, JSON.stringify(next));
    } catch {}
  };

  const hideTeacher = (name: string) => {
    if (!hiddenTeachers.includes(name)) {
      persistHidden([...hiddenTeachers, name]);
    }
  };

  const unhideTeacher = (name: string) => {
    persistHidden(hiddenTeachers.filter((t) => t !== name));
  };

  const visibleExams = useMemo(() => {
    return exams.filter((e) => !hiddenTeachers.includes(e.owner_name || "Giáo viên"));
  }, [exams, hiddenTeachers]);

  const hasContent = classes.length > 0 || visibleExams.length > 0;

  return (
    <AppShell backHref="/" backLabel="Quay lại">
      <div className="max-w-5xl mx-auto px-6 py-7 space-y-5">
        {/* Heading matching Azota /student/feed */}
        <div className="flex items-center justify-between gap-4">
          <h1 className="text-xl font-bold text-azota-text">
            {showHidden ? "Cộng đồng đã ẩn" : "Bảng tin"}
          </h1>
          <button
            type="button"
            onClick={() => setShowHidden((v) => !v)}
            title={`Cộng đồng đã ẩn, ${hiddenTeachers.length} giáo viên`}
            aria-label={`Cộng đồng đã ẩn, ${hiddenTeachers.length} giáo viên`}
            className={`h-9 px-3.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 transition shadow-card ${
              showHidden
                ? "bg-azota-purple border-azota-purple"
                : "bg-azota-card border-azota-border text-azota-text hover:bg-azota-cardHover"
            }`}
            style={showHidden ? { color: "#ffffff" } : undefined}
          >
            <EyeOff className="w-3.5 h-3.5" />
            <span>Đã ẩn</span>
            {hiddenTeachers.length > 0 && !showHidden && (
              <span
                className="min-w-[18px] h-[18px] px-1 rounded-full bg-azota-purple text-[10px] font-bold inline-flex items-center justify-center"
                style={{ color: "#ffffff" }}
              >
                {hiddenTeachers.length}
              </span>
            )}
          </button>
        </div>

        {showHidden ? (
          hiddenTeachers.length === 0 ? (
            <div className="rounded-2xl bg-azota-card border border-azota-border py-16 px-6 text-center shadow-card">
              <div className="flex flex-col items-center justify-center gap-3">
                <div
                  className="w-12 h-12 rounded-2xl flex items-center justify-center"
                  style={{
                    backgroundColor: "rgb(var(--az-purple) / 0.12)",
                    color: "rgb(var(--az-purple))",
                  }}
                >
                  <EyeOff className="w-6 h-6" strokeWidth={1.8} />
                </div>
                <div className="space-y-1">
                  <div className="text-sm font-bold text-azota-text">
                    Chưa ẩn giáo viên nào
                  </div>
                  <p className="text-xs text-azota-muted">
                    Những cộng đồng hoặc giáo viên bạn ẩn sẽ xuất hiện tại đây.
                  </p>
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              {hiddenTeachers.map((name) => (
                <div
                  key={name}
                  className="rounded-2xl bg-azota-card border border-azota-border p-4 shadow-card flex items-center justify-between gap-4"
                >
                  <div className="inline-flex items-center gap-2.5 text-sm font-semibold text-azota-text">
                    <span className="w-8 h-8 rounded-full bg-azota-pill flex items-center justify-center">
                      <UserIcon className="w-4 h-4 text-azota-muted" />
                    </span>
                    <span>{name}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => unhideTeacher(name)}
                    className="h-8 px-3 rounded-lg bg-azota-pill hover:bg-azota-canvas border border-azota-border text-xs font-semibold text-azota-text inline-flex items-center gap-1.5"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    <span>Hiện lại</span>
                  </button>
                </div>
              ))}
            </div>
          )
        ) : loading ? (
          <div className="rounded-2xl bg-azota-card border border-azota-border py-16 text-center text-sm text-azota-muted shadow-card">
            Đang tải bảng tin...
          </div>
        ) : !hasContent ? (
          <div className="rounded-2xl bg-azota-card border border-azota-border py-16 px-6 text-center shadow-card">
            <div className="flex flex-col items-center justify-center gap-3">
              <div
                className="w-12 h-12 rounded-2xl flex items-center justify-center"
                style={{
                  backgroundColor: "rgb(var(--az-purple) / 0.12)",
                  color: "rgb(var(--az-purple))",
                }}
              >
                <MessageSquareText className="w-6 h-6" strokeWidth={1.8} />
              </div>
              <div className="space-y-1">
                <div className="text-sm font-bold text-azota-text">
                  Chưa có bảng tin nào
                </div>
                <p className="text-xs text-azota-muted">
                  Tham gia lớp học để xem bảng tin của giáo viên.
                </p>
              </div>
            </div>
          </div>
        ) : (
          <div className="space-y-6">
            {classes.length > 0 && (
              <section className="space-y-3">
                <h2 className="text-sm font-bold text-azota-text inline-flex items-center gap-2">
                  <Layers className="w-4 h-4 text-azota-purple" />
                  Lớp học của bạn
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {classes.map((cls) => (
                    <div
                      key={cls.id}
                      className="rounded-2xl bg-azota-card border border-azota-border p-4 shadow-card space-y-1"
                    >
                      <div className="text-sm font-bold text-azota-text">{cls.name}</div>
                      <div className="text-xs text-azota-muted">
                        {[cls.grade, cls.school_year].filter(Boolean).join(" · ") ||
                          "Đang hoạt động"}
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {visibleExams.length > 0 && (
              <section className="space-y-3">
                {visibleExams.map((exam) => {
                  const teacherName = exam.owner_name || "Giáo viên";
                  return (
                    <article
                      key={exam.id}
                      className="rounded-2xl bg-azota-card border border-azota-border p-5 shadow-card flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                    >
                      <div className="space-y-1.5 min-w-0">
                        <div className="flex flex-wrap items-center gap-2 text-[11px] text-azota-muted">
                          <span className="inline-flex items-center gap-1 font-semibold text-azota-text">
                            <UserIcon className="w-3 h-3 text-azota-purple" />
                            {teacherName}
                          </span>
                          <span>·</span>
                          <span>{new Date(exam.updated_at).toLocaleDateString("vi-VN")}</span>
                          <span className="px-2 py-0.5 rounded-full bg-azota-pill border border-azota-borderSubtle text-[10px] font-medium text-azota-text">
                            {exam.subject}
                          </span>
                        </div>
                        <h3 className="text-sm font-bold text-azota-text truncate">
                          {exam.title}
                        </h3>
                        <div className="text-xs text-azota-muted flex items-center gap-3">
                          <span>{exam.total_questions} câu hỏi</span>
                          <span className="inline-flex items-center gap-1">
                            <Clock className="w-3 h-3" />
                            {exam.duration_min} phút
                          </span>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => hideTeacher(teacherName)}
                          title={`Ẩn bảng tin của ${teacherName}`}
                          className="h-9 w-9 rounded-xl bg-azota-pill hover:bg-azota-canvas border border-azota-border text-azota-muted hover:text-azota-text flex items-center justify-center transition"
                        >
                          <EyeOff className="w-3.5 h-3.5" />
                        </button>
                        <Link
                          href={`/exam/${encodeURIComponent(exam.code)}`}
                          className="h-9 px-4 rounded-xl bg-azota-purple hover:bg-azota-purpleHover text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition"
                          style={{ color: "#ffffff" }}
                        >
                          <span>Mở đề</span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </Link>
                      </div>
                    </article>
                  );
                })}
              </section>
            )}
          </div>
        )}
      </div>
    </AppShell>
  );
}
