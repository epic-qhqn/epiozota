"use client";

import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Circle,
  ClipboardList,
  ExternalLink,
  FileText,
  FolderPlus,
  Plus,
  Trash2,
  Video,
} from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import React, { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { AppShell } from "@/components/layout/AppShell";
import type { CourseDTO, CourseLessonDTO, CourseSectionDTO } from "@/lib/types";

export default function CourseDetailPage() {
  const params = useParams<{ id: string }>();
  const [course, setCourse] = useState<CourseDTO | null>(null);
  const [sections, setSections] = useState<CourseSectionDTO[]>([]);
  const [isOwner, setIsOwner] = useState(false);
  const [completedIds, setCompletedIds] = useState<string[]>([]);
  const [activeLessonId, setActiveLessonId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // Owner curriculum builder state
  const [newSectionTitle, setNewSectionTitle] = useState("");
  const [lessonTargetSecId, setLessonTargetSecId] = useState<string | null>(null);
  const [lesTitle, setLesTitle] = useState("");
  const [lesKind, setLesKind] = useState<CourseLessonDTO["kind"]>("text");
  const [lesContent, setLesContent] = useState("");
  const [lesUrl, setLesUrl] = useState("");
  const [lesExamId, setLesExamId] = useState("");
  const [lesAssignId, setLesAssignId] = useState("");
  const [myExams, setMyExams] = useState<{ id: string; title: string; code: string }[]>([]);
  const [myAssigns, setMyAssigns] = useState<{ id: string; title: string; code: string }[]>([]);

  const loadCourse = async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/courses/${params.id}`);
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Không tải được khóa học.");
        return;
      }
      setCourse(data.course);
      const secs = (data.sections || []) as CourseSectionDTO[];
      setSections(secs);
      setIsOwner(Boolean(data.is_owner));
      setCompletedIds(data.completed_lesson_ids || []);
      if (!activeLessonId) {
        const firstLesson = secs.flatMap((s) => s.lessons)[0];
        if (firstLesson) setActiveLessonId(firstLesson.id);
      }
      if (data.is_owner) {
        fetch("/api/exams?scope=mine")
          .then((r) => r.json())
          .then((d) => setMyExams(d.exams || []))
          .catch(() => {});
        fetch("/api/assignments?scope=mine")
          .then((r) => r.json())
          .then((d) => setMyAssigns(d.assignments || []))
          .catch(() => {});
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadCourse();
  }, [params.id]);

  const allLessons = useMemo(() => sections.flatMap((s) => s.lessons), [sections]);
  const activeLesson = allLessons.find((l) => l.id === activeLessonId) || allLessons[0] || null;
  const progressPct =
    allLessons.length > 0
      ? Math.min(100, Math.round((completedIds.length / allLessons.length) * 100))
      : 0;

  const handleAddSection = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSectionTitle.trim()) return;
    const res = await fetch(`/api/courses/${params.id}/sections`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title: newSectionTitle.trim() }),
    });
    if (res.ok) {
      setNewSectionTitle("");
      toast.success("Đã thêm chương mới.");
      void loadCourse();
    }
  };

  const handleDeleteSection = async (secId: string) => {
    if (!confirm("Xóa chương này và toàn bộ bài học bên trong?")) return;
    const res = await fetch(
      `/api/courses/${params.id}/sections?sectionId=${encodeURIComponent(secId)}`,
      { method: "DELETE" }
    );
    if (res.ok) void loadCourse();
  };

  const handleAddLesson = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!lessonTargetSecId || !lesTitle.trim()) return;
    const res = await fetch(`/api/courses/${params.id}/lessons`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        section_id: lessonTargetSecId,
        title: lesTitle.trim(),
        kind: lesKind,
        content_text: lesContent,
        resource_url: lesUrl.trim(),
        linked_exam_id: lesKind === "exam" ? lesExamId || null : null,
        linked_assignment_id: lesKind === "assignment" ? lesAssignId || null : null,
      }),
    });
    if (res.ok) {
      toast.success("Đã thêm bài học.");
      setLessonTargetSecId(null);
      setLesTitle("");
      setLesContent("");
      setLesUrl("");
      setLesExamId("");
      setLesAssignId("");
      void loadCourse();
    } else {
      const d = await res.json();
      toast.error(d.error || "Không thêm được bài học.");
    }
  };

  const handleDeleteLesson = async (lessonId: string) => {
    const res = await fetch(
      `/api/courses/${params.id}/lessons?lessonId=${encodeURIComponent(lessonId)}`,
      { method: "DELETE" }
    );
    if (res.ok) void loadCourse();
  };

  const handleToggleComplete = async (lessonId: string) => {
    const isDone = completedIds.includes(lessonId);
    const res = await fetch(`/api/courses/${params.id}/progress`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "toggle", lesson_id: lessonId, completed: !isDone }),
    });
    const data = await res.json();
    if (!res.ok) {
      toast.error(data.error || "Vui lòng đăng nhập để lưu tiến độ.");
      if (res.status === 401) window.dispatchEvent(new Event("epiozota:open-auth"));
      return;
    }
    setCompletedIds(data.completed_lesson_ids || []);
    toast.success(!isDone ? "Đã đánh dấu hoàn thành bài học!" : "Đã bỏ đánh dấu.");
  };

  const lessonIcon = (kind: CourseLessonDTO["kind"]) => {
    if (kind === "video") return <Video className="w-3.5 h-3.5 shrink-0 text-rose-400" />;
    if (kind === "exam") return <ClipboardList className="w-3.5 h-3.5 shrink-0 text-azota-purple" />;
    if (kind === "assignment") return <FileText className="w-3.5 h-3.5 shrink-0 text-blue-400" />;
    return <BookOpen className="w-3.5 h-3.5 shrink-0 text-emerald-400" />;
  };

  return (
    <AppShell backHref="/courses" backLabel="Khóa học">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-7 space-y-5">
        {loading ? (
          <div className="text-center text-sm text-azota-muted py-16">Đang tải khóa học...</div>
        ) : error || !course ? (
          <div className="rounded-2xl bg-azota-card border border-azota-border p-12 text-center text-sm text-rose-400">
            {error || "Không tìm thấy khóa học."}
          </div>
        ) : (
          <>
            <div className="rounded-2xl bg-azota-card border border-azota-border p-5 flex flex-wrap items-center justify-between gap-4">
              <div className="space-y-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2 text-[11px] text-azota-muted">
                  <span className="px-2 py-0.5 rounded-full bg-azota-pill">{course.subject}</span>
                  {course.grade_level && <span>{course.grade_level}</span>}
                  <span>· GV: {course.owner_name || "Giáo viên"}</span>
                </div>
                <h1 className="text-xl font-bold text-azota-text">{course.title}</h1>
                {course.description && (
                  <p className="text-xs text-azota-muted">{course.description}</p>
                )}
              </div>
              {!isOwner && (
                <div className="w-48 space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="text-azota-muted">Tiến độ</span>
                    <span className="font-bold text-azota-text">{progressPct}%</span>
                  </div>
                  <div className="h-2 rounded-full bg-azota-canvas overflow-hidden">
                    <div
                      className="h-full rounded-full bg-azota-purple transition-[width]"
                      style={{ width: `${progressPct}%` }}
                    />
                  </div>
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-[320px_minmax(0,1fr)] gap-5 items-start">
              {/* Left Curriculum Sidebar */}
              <div className="rounded-2xl bg-azota-card border border-azota-border p-4 space-y-4">
                <div className="text-sm font-bold text-azota-text">Nội dung khóa học</div>

                {isOwner && (
                  <form onSubmit={(e) => void handleAddSection(e)} className="flex gap-2">
                    <input
                      value={newSectionTitle}
                      onChange={(e) => setNewSectionTitle(e.target.value)}
                      placeholder="Tên chương mới..."
                      className="flex-1 min-w-0 h-9 rounded-xl bg-azota-canvas border border-azota-border px-3 text-xs text-azota-text"
                    />
                    <button
                      type="submit"
                      className="h-9 px-3 rounded-xl bg-azota-purple hover:bg-azota-purpleHover text-xs font-semibold shrink-0"
                      style={{ color: "#ffffff" }}
                    >
                      <FolderPlus className="w-3.5 h-3.5" />
                    </button>
                  </form>
                )}

                {sections.length === 0 ? (
                  <div className="text-xs text-azota-muted py-6 text-center">
                    Chưa có chương nào.
                  </div>
                ) : (
                  <div className="space-y-3">
                    {sections.map((sec, sIdx) => (
                      <div key={sec.id} className="space-y-1.5">
                        <div className="flex items-center justify-between gap-2 text-xs font-bold text-azota-text px-1">
                          <span className="truncate">
                            Chương {sIdx + 1}: {sec.title}
                          </span>
                          {isOwner && (
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() => setLessonTargetSecId(sec.id)}
                                title="Thêm bài học"
                                className="p-1 rounded text-azota-purple hover:bg-azota-purple/10"
                              >
                                <Plus className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleDeleteSection(sec.id)}
                                className="p-1 rounded text-azota-muted hover:text-rose-400"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            </div>
                          )}
                        </div>
                        <div className="space-y-1 pl-1">
                          {sec.lessons.map((l) => {
                            const active = activeLesson?.id === l.id;
                            const done = completedIds.includes(l.id);
                            return (
                              <div
                                key={l.id}
                                className={`flex items-center gap-2 rounded-xl px-2.5 py-2 text-xs cursor-pointer transition ${
                                  active
                                    ? "bg-azota-purple/15 text-azota-text font-semibold"
                                    : "text-azota-muted hover:bg-azota-cardHover hover:text-azota-text"
                                }`}
                                onClick={() => setActiveLessonId(l.id)}
                              >
                                {!isOwner ? (
                                  done ? (
                                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                                  ) : (
                                    <Circle className="w-3.5 h-3.5 text-azota-muted shrink-0" />
                                  )
                                ) : (
                                  lessonIcon(l.kind)
                                )}
                                <span className="flex-1 truncate">{l.title}</span>
                                {isOwner && (
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      void handleDeleteLesson(l.id);
                                    }}
                                    className="p-0.5 text-azota-muted hover:text-rose-400"
                                  >
                                    <Trash2 className="w-3 h-3" />
                                  </button>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Right Content Area */}
              <div className="space-y-4">
                {lessonTargetSecId && isOwner && (
                  <form
                    onSubmit={(e) => void handleAddLesson(e)}
                    className="rounded-2xl bg-azota-card border border-azota-purple/50 p-5 space-y-3"
                  >
                    <div className="text-sm font-bold text-azota-text">Thêm bài học mới</div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <input
                        required
                        value={lesTitle}
                        onChange={(e) => setLesTitle(e.target.value)}
                        placeholder="Tên bài học *"
                        className="h-9 rounded-xl bg-azota-canvas border border-azota-border px-3 text-xs text-azota-text"
                      />
                      <select
                        value={lesKind}
                        onChange={(e) => setLesKind(e.target.value as CourseLessonDTO["kind"])}
                        className="h-9 rounded-xl bg-azota-canvas border border-azota-border px-3 text-xs text-azota-text"
                      >
                        <option value="text">Bài giảng văn bản</option>
                        <option value="video">Link Video / YouTube</option>
                        <option value="file">Link Tài liệu</option>
                        <option value="exam">Gắn Đề thi</option>
                        <option value="assignment">Gắn Bài tập</option>
                      </select>
                    </div>
                    {(lesKind === "video" || lesKind === "file") && (
                      <input
                        value={lesUrl}
                        onChange={(e) => setLesUrl(e.target.value)}
                        placeholder="Dán đường dẫn URL..."
                        className="w-full h-9 rounded-xl bg-azota-canvas border border-azota-border px-3 text-xs text-azota-text"
                      />
                    )}
                    {lesKind === "exam" && (
                      <select
                        value={lesExamId}
                        onChange={(e) => setLesExamId(e.target.value)}
                        className="w-full h-9 rounded-xl bg-azota-canvas border border-azota-border px-3 text-xs text-azota-text"
                      >
                        <option value="">-- Chọn đề thi --</option>
                        {myExams.map((ex) => (
                          <option key={ex.id} value={ex.id}>
                            {ex.title} ({ex.code})
                          </option>
                        ))}
                      </select>
                    )}
                    {lesKind === "assignment" && (
                      <select
                        value={lesAssignId}
                        onChange={(e) => setLesAssignId(e.target.value)}
                        className="w-full h-9 rounded-xl bg-azota-canvas border border-azota-border px-3 text-xs text-azota-text"
                      >
                        <option value="">-- Chọn bài tập --</option>
                        {myAssigns.map((as) => (
                          <option key={as.id} value={as.id}>
                            {as.title} ({as.code})
                          </option>
                        ))}
                      </select>
                    )}
                    <textarea
                      rows={4}
                      value={lesContent}
                      onChange={(e) => setLesContent(e.target.value)}
                      placeholder="Nội dung hướng dẫn / bài giảng..."
                      className="w-full rounded-xl bg-azota-canvas border border-azota-border p-3 text-xs text-azota-text"
                    />
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setLessonTargetSecId(null)}
                        className="h-8 px-3 rounded-lg bg-azota-pill text-xs text-azota-text"
                      >
                        Hủy
                      </button>
                      <button
                        type="submit"
                        className="h-8 px-4 rounded-lg bg-azota-purple text-xs font-semibold"
                        style={{ color: "#ffffff" }}
                      >
                        Lưu bài học
                      </button>
                    </div>
                  </form>
                )}

                {activeLesson ? (
                  <div className="rounded-2xl bg-azota-card border border-azota-border p-6 space-y-5">
                    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-azota-borderSubtle pb-3">
                      <div className="flex items-center gap-2">
                        {lessonIcon(activeLesson.kind)}
                        <h2 className="text-lg font-bold text-azota-text">{activeLesson.title}</h2>
                      </div>
                      {!isOwner && (
                        <button
                          type="button"
                          onClick={() => void handleToggleComplete(activeLesson.id)}
                          className={`h-9 px-4 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 ${
                            completedIds.includes(activeLesson.id)
                              ? "bg-emerald-500/15 text-emerald-400 border border-emerald-500/30"
                              : "bg-azota-purple hover:bg-azota-purpleHover"
                          }`}
                          style={
                            completedIds.includes(activeLesson.id)
                              ? undefined
                              : { color: "#ffffff" }
                          }
                        >
                          <CheckCircle2 className="w-4 h-4" />
                          <span>
                            {completedIds.includes(activeLesson.id)
                              ? "Đã hoàn thành"
                              : "Đánh dấu hoàn thành"}
                          </span>
                        </button>
                      )}
                    </div>

                    {activeLesson.content_text && (
                      <div className="text-sm text-azota-text whitespace-pre-wrap leading-relaxed">
                        {activeLesson.content_text}
                      </div>
                    )}

                    {activeLesson.resource_url && (
                      <a
                        href={activeLesson.resource_url}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-azota-canvas border border-azota-border text-xs font-semibold text-azota-purple hover:border-azota-purple"
                      >
                        <ExternalLink className="w-4 h-4" />
                        <span>Mở tài liệu / video bài giảng</span>
                      </a>
                    )}

                    {activeLesson.kind === "exam" && activeLesson.linked_exam_code && (
                      <div className="rounded-xl bg-azota-purple/10 border border-azota-purple/30 p-4 flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <div className="text-xs font-bold text-azota-purple">Đề thi gắn kèm</div>
                          <div className="text-sm font-semibold text-azota-text">
                            {activeLesson.linked_exam_title || activeLesson.title}
                          </div>
                        </div>
                        <Link
                          href={`/exam/${encodeURIComponent(activeLesson.linked_exam_code)}`}
                          className="h-9 px-4 rounded-xl bg-azota-purple hover:bg-azota-purpleHover text-xs font-semibold inline-flex items-center gap-1"
                          style={{ color: "#ffffff" }}
                        >
                          Làm bài ngay <ArrowRight className="w-3.5 h-3.5" />
                        </Link>
                      </div>
                    )}

                    {activeLesson.kind === "assignment" && activeLesson.linked_assignment_code && (
                      <div className="rounded-xl bg-blue-500/10 border border-blue-500/30 p-4 flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <div className="text-xs font-bold text-blue-400">Bài tập gắn kèm</div>
                          <div className="text-sm font-semibold text-azota-text">
                            {activeLesson.linked_assignment_title || activeLesson.title}
                          </div>
                        </div>
                        <Link
                          href={`/assignment/${encodeURIComponent(activeLesson.linked_assignment_code)}`}
                          className="h-9 px-4 rounded-xl bg-azota-blue text-xs font-semibold inline-flex items-center gap-1"
                          style={{ color: "#ffffff" }}
                        >
                          Nộp bài <ArrowRight className="w-3.5 h-3.5" />
                        </Link>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="rounded-2xl bg-azota-card border border-azota-border p-12 text-center text-sm text-azota-muted">
                    {isOwner
                      ? "Tạo chương mới ở cột trái rồi bấm (+) để thêm bài giảng, đề thi hoặc bài tập."
                      : "Khóa học này chưa có bài học nào."}
                  </div>
                )}
              </div>
            </div>
          </>
        )}
      </div>
    </AppShell>
  );
}
