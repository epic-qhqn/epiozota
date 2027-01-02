"use client";

import {
  ArrowRight,
  Clock,
  Eye,
  EyeOff,
  Layers,
  LogOut,
  MessageSquareText,
  Plus,
  Search,
  User as UserIcon,
  X,
} from "lucide-react";
import Link from "next/link";
import React, { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { AppShell } from "@/components/layout/AppShell";

interface FeedExam {
  id: string;
  code: string;
  owner_id: string;
  title: string;
  subject: string;
  duration_min: number;
  total_questions: number;
  updated_at: string;
  owner_name: string | null;
  classroom_names?: string[];
}

interface FeedAssignment {
  id: string;
  code: string;
  owner_id: string;
  title: string;
  subject: string;
  due_at: string | null;
  updated_at: string;
  owner_name: string | null;
  classroom_names?: string[];
}

interface EnrolledClass {
  id: string;
  name: string;
  grade: string;
  school_year: string;
  join_code?: string | null;
  teacher_name?: string | null;
}

interface HiddenTeacher {
  id: string;
  display_name: string;
}

interface UnifiedFeedItem {
  key: string;
  kind: "exam" | "assignment";
  code: string;
  title: string;
  subject: string;
  teacher_id: string;
  teacher_name: string;
  updated_at: string;
  classroom_names: string[];
  total_questions?: number;
  duration_min?: number;
  due_at?: string | null;
}

interface JoinLookupResult {
  classroom: {
    id: string;
    name: string;
    grade: string;
    school_year: string;
    join_code: string;
    teacher_name: string;
  };
  already_joined: boolean;
  linked_name: string | null;
  unclaimed_students: { id: string; full_name: string; student_code: string }[];
}

export default function StudentFeedPage() {
  const [exams, setExams] = useState<FeedExam[]>([]);
  const [assignments, setAssignments] = useState<FeedAssignment[]>([]);
  const [classes, setClasses] = useState<EnrolledClass[]>([]);
  const [hiddenTeachers, setHiddenTeachers] = useState<HiddenTeacher[]>([]);
  const [showHidden, setShowHidden] = useState(false);
  const [loading, setLoading] = useState(true);
  const [isLoggedIn, setIsLoggedIn] = useState(false);

  // Join class modal
  const [showJoinModal, setShowJoinModal] = useState(false);
  const [joinCode, setJoinCode] = useState("");
  const [lookup, setLookup] = useState<JoinLookupResult | null>(null);
  const [lookingUp, setLookingUp] = useState(false);
  const [selectedRosterId, setSelectedRosterId] = useState<string>("");
  const [joining, setJoining] = useState(false);

  const loadFeed = () => {
    setLoading(true);
    fetch("/api/student/dashboard")
      .then((r) => r.json())
      .then((d) => {
        setExams(d.all_exams || []);
        setAssignments(d.assignments || []);
        setClasses(d.enrolled_classes || []);
        setHiddenTeachers(d.hidden_teachers || []);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    fetch("/api/auth/me")
      .then((r) => r.json())
      .then((d) => setIsLoggedIn(Boolean(d.user)))
      .catch(() => {});
    loadFeed();
  }, []);

  const hideTeacher = async (teacherId: string, name: string) => {
    if (!isLoggedIn) {
      toast.error("Vui lòng đăng nhập để lưu danh sách giáo viên đã ẩn.");
      window.dispatchEvent(new Event("epiozota:open-auth"));
      return;
    }
    const res = await fetch("/api/student/hidden-teachers", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ teacher_id: teacherId, hidden: true }),
    });
    const data = await res.json();
    if (res.ok) {
      setHiddenTeachers(data.hidden_teachers || []);
      toast.success(`Đã ẩn bảng tin của ${name}`);
    } else {
      toast.error(data.error || "Không ẩn được giáo viên.");
    }
  };

  const unhideTeacher = async (teacherId: string, name: string) => {
    const res = await fetch("/api/student/hidden-teachers", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ teacher_id: teacherId, hidden: false }),
    });
    const data = await res.json();
    if (res.ok) {
      setHiddenTeachers(data.hidden_teachers || []);
      toast.success(`Đã hiện lại bảng tin của ${name}`);
    }
  };

  const handleLookupClass = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = joinCode.trim().toUpperCase();
    if (!clean) return;
    setLookingUp(true);
    setLookup(null);
    setSelectedRosterId("");
    try {
      const res = await fetch(`/api/classes/join?code=${encodeURIComponent(clean)}`);
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Không tìm thấy lớp học.");
        if (res.status === 401) window.dispatchEvent(new Event("epiozota:open-auth"));
        return;
      }
      setLookup(data);
    } finally {
      setLookingUp(false);
    }
  };

  const handleConfirmJoin = async () => {
    if (!lookup) return;
    setJoining(true);
    try {
      const res = await fetch("/api/classes/join", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          code: lookup.classroom.join_code,
          roster_student_id: selectedRosterId || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Không thể tham gia lớp.");
        return;
      }
      toast.success(`Đã tham gia lớp ${lookup.classroom.name}`);
      setShowJoinModal(false);
      setJoinCode("");
      setLookup(null);
      setSelectedRosterId("");
      loadFeed();
    } finally {
      setJoining(false);
    }
  };

  const handleLeaveClass = async (cls: EnrolledClass) => {
    if (!confirm(`Rời khỏi lớp "${cls.name}"?`)) return;
    const res = await fetch(
      `/api/classes/join?classroomId=${encodeURIComponent(cls.id)}`,
      { method: "DELETE" }
    );
    if (res.ok) {
      toast.success(`Đã rời khỏi lớp ${cls.name}`);
      loadFeed();
    }
  };

  const hiddenIds = useMemo(() => new Set(hiddenTeachers.map((t) => t.id)), [hiddenTeachers]);

  const feedItems = useMemo<UnifiedFeedItem[]>(() => {
    const list: UnifiedFeedItem[] = [];
    for (const e of exams) {
      if (hiddenIds.has(e.owner_id)) continue;
      list.push({
        key: `exam:${e.id}`,
        kind: "exam",
        code: e.code,
        title: e.title,
        subject: e.subject || "Tổng hợp",
        teacher_id: e.owner_id,
        teacher_name: e.owner_name || "Giáo viên",
        updated_at: e.updated_at,
        classroom_names: e.classroom_names || [],
        total_questions: e.total_questions,
        duration_min: e.duration_min,
      });
    }
    for (const a of assignments) {
      if (hiddenIds.has(a.owner_id)) continue;
      list.push({
        key: `assignment:${a.id}`,
        kind: "assignment",
        code: a.code,
        title: a.title,
        subject: a.subject || "Tổng hợp",
        teacher_id: a.owner_id,
        teacher_name: a.owner_name || "Giáo viên",
        updated_at: a.updated_at,
        classroom_names: a.classroom_names || [],
        due_at: a.due_at,
      });
    }
    return list.sort((a, b) => new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime());
  }, [exams, assignments, hiddenIds]);

  const hasContent = classes.length > 0 || feedItems.length > 0;

  return (
    <AppShell backHref="/" backLabel="Quay lại">
      <div className="max-w-5xl mx-auto px-6 py-7 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-xl font-bold text-azota-text">
            {showHidden ? "Cộng đồng đã ẩn" : "Bảng tin"}
          </h1>
          <div className="flex items-center gap-2">
            {!showHidden && (
              <button
                type="button"
                onClick={() => {
                  setLookup(null);
                  setJoinCode("");
                  setSelectedRosterId("");
                  setShowJoinModal(true);
                }}
                className="h-9 px-3.5 rounded-xl bg-azota-purple hover:bg-azota-purpleHover text-xs font-semibold inline-flex items-center gap-1.5 shadow-glowPurple"
                style={{ color: "#ffffff" }}
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Tham gia lớp</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowHidden((v) => !v)}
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
                  <div className="text-sm font-bold text-azota-text">Chưa ẩn giáo viên nào</div>
                  <p className="text-xs text-azota-muted">
                    Những cộng đồng hoặc giáo viên bạn ẩn sẽ xuất hiện tại đây.
                  </p>
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              {hiddenTeachers.map((t) => (
                <div
                  key={t.id}
                  className="rounded-2xl bg-azota-card border border-azota-border p-4 shadow-card flex items-center justify-between gap-4"
                >
                  <div className="inline-flex items-center gap-2.5 text-sm font-semibold text-azota-text">
                    <span className="w-8 h-8 rounded-full bg-azota-pill flex items-center justify-center">
                      <UserIcon className="w-4 h-4 text-azota-muted" />
                    </span>
                    <span>{t.display_name}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => void unhideTeacher(t.id, t.display_name)}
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
                <div className="text-sm font-bold text-azota-text">Chưa có bảng tin nào</div>
                <p className="text-xs text-azota-muted">
                  Nhập mã lớp do giáo viên cung cấp để tham gia lớp và xem đề thi, bài tập mới.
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
                  Lớp học của bạn ({classes.length})
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {classes.map((cls) => (
                    <div
                      key={cls.id}
                      className="rounded-2xl bg-azota-card border border-azota-border p-4 shadow-card flex items-start justify-between gap-2"
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="text-sm font-bold text-azota-text truncate">{cls.name}</div>
                        <div className="text-[11px] text-azota-muted truncate">
                          GV: {cls.teacher_name || "Giáo viên"}
                        </div>
                        <div className="text-[11px] text-azota-muted flex flex-wrap gap-2">
                          {cls.grade && <span>Khối {cls.grade}</span>}
                          {cls.join_code && (
                            <span className="font-mono text-azota-purple">{cls.join_code}</span>
                          )}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleLeaveClass(cls)}
                        title="Rời lớp"
                        className="p-1.5 rounded-lg text-azota-muted hover:text-rose-400 hover:bg-rose-500/10 shrink-0"
                      >
                        <LogOut className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {feedItems.length > 0 && (
              <section className="space-y-3">
                {feedItems.map((item) => (
                  <article
                    key={item.key}
                    className="rounded-2xl bg-azota-card border border-azota-border p-5 shadow-card flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                  >
                    <div className="space-y-1.5 min-w-0">
                      <div className="flex flex-wrap items-center gap-2 text-[11px] text-azota-muted">
                        <span className="inline-flex items-center gap-1 font-semibold text-azota-text">
                          <UserIcon className="w-3 h-3 text-azota-purple" />
                          {item.teacher_name}
                        </span>
                        <span>·</span>
                        <span>{new Date(item.updated_at).toLocaleDateString("vi-VN")}</span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            item.kind === "assignment"
                              ? "bg-blue-500/15 text-blue-400"
                              : "bg-azota-purple/15 text-azota-purple"
                          }`}
                        >
                          {item.kind === "assignment" ? "Bài tập" : "Đề thi"}
                        </span>
                        <span className="px-2 py-0.5 rounded-full bg-azota-pill border border-azota-borderSubtle text-[10px] font-medium text-azota-text">
                          {item.subject}
                        </span>
                        {item.classroom_names.length > 0 && (
                          <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-400 text-[10px] font-semibold">
                            {item.classroom_names.join(", ")}
                          </span>
                        )}
                      </div>
                      <h3 className="text-sm font-bold text-azota-text truncate">{item.title}</h3>
                      <div className="text-xs text-azota-muted flex items-center gap-3">
                        {item.kind === "exam" ? (
                          <>
                            <span>{item.total_questions} câu hỏi</span>
                            <span className="inline-flex items-center gap-1">
                              <Clock className="w-3 h-3" />
                              {item.duration_min} phút
                            </span>
                          </>
                        ) : item.due_at ? (
                          <span className="inline-flex items-center gap-1">
                            <Clock className="w-3 h-3" />
                            Hạn nộp: {new Date(item.due_at).toLocaleString("vi-VN")}
                          </span>
                        ) : (
                          <span>Không giới hạn hạn nộp</span>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => void hideTeacher(item.teacher_id, item.teacher_name)}
                        title={`Ẩn bảng tin của ${item.teacher_name}`}
                        className="h-9 w-9 rounded-xl bg-azota-pill hover:bg-azota-canvas border border-azota-border text-azota-muted hover:text-azota-text flex items-center justify-center transition"
                      >
                        <EyeOff className="w-3.5 h-3.5" />
                      </button>
                      <Link
                        href={
                          item.kind === "assignment"
                            ? `/assignment/${encodeURIComponent(item.code)}`
                            : `/exam/${encodeURIComponent(item.code)}`
                        }
                        className="h-9 px-4 rounded-xl bg-azota-purple hover:bg-azota-purpleHover text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition"
                        style={{ color: "#ffffff" }}
                      >
                        <span>{item.kind === "assignment" ? "Nộp bài" : "Mở đề"}</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </Link>
                    </div>
                  </article>
                ))}
              </section>
            )}
          </div>
        )}
      </div>

      {/* Join class modal */}
      {showJoinModal && (
        <div role="presentation"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-sm p-4"
          onClick={() => setShowJoinModal(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl bg-azota-card border border-azota-border p-6 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-azota-text">Tham gia lớp bằng mã</h3>
              <button
                type="button"
                onClick={() => setShowJoinModal(false)}
                className="p-1 rounded-lg text-azota-muted hover:text-azota-text"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={(e) => void handleLookupClass(e)} className="flex gap-2">
              <div className="relative flex-1">
                <Search className="w-3.5 h-3.5 text-azota-muted absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  autoFocus
                  value={joinCode}
                  onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                  placeholder="Nhập mã lớp (6 ký tự)..."
                  className="w-full h-10 pl-9 pr-3 rounded-xl bg-azota-canvas border border-azota-border text-sm font-mono uppercase text-azota-text focus:outline-none focus:border-azota-purple"
                />
              </div>
              <button
                type="submit"
                disabled={lookingUp || !joinCode.trim()}
                className="h-10 px-4 rounded-xl bg-azota-purple hover:bg-azota-purpleHover text-xs font-semibold disabled:opacity-50"
                style={{ color: "#ffffff" }}
              >
                {lookingUp ? "Đang tìm..." : "Tìm lớp"}
              </button>
            </form>

            {lookup && (
              <div className="space-y-3 pt-2 border-t border-azota-borderSubtle">
                <div className="rounded-xl bg-azota-canvas border border-azota-borderSubtle p-3.5 space-y-0.5">
                  <div className="text-sm font-bold text-azota-text">{lookup.classroom.name}</div>
                  <div className="text-xs text-azota-muted">
                    GV: {lookup.classroom.teacher_name}
                    {lookup.classroom.grade ? ` · Khối ${lookup.classroom.grade}` : ""}
                  </div>
                </div>

                {lookup.already_joined ? (
                  <div className="rounded-xl bg-emerald-500/15 border border-emerald-500/30 p-3 text-xs text-emerald-400">
                    Bạn đã tham gia lớp này{lookup.linked_name ? ` (${lookup.linked_name})` : ""}.
                  </div>
                ) : (
                  <>
                    {lookup.unclaimed_students.length > 0 && (
                      <div className="space-y-2">
                        <div className="text-xs font-medium text-azota-muted">
                          Chọn tên của bạn trong danh sách lớp (hoặc tự thêm mới):
                        </div>
                        <div className="max-h-44 overflow-y-auto space-y-1.5">
                          <label className="flex items-center gap-2 rounded-lg bg-azota-canvas border border-azota-borderSubtle px-3 py-2 text-xs cursor-pointer">
                            <input
                              type="radio"
                              name="roster"
                              checked={selectedRosterId === ""}
                              onChange={() => setSelectedRosterId("")}
                              className="accent-purple-600"
                            />
                            <span className="text-azota-text font-medium">
                              Tự thêm tên tài khoản của tôi
                            </span>
                          </label>
                          {lookup.unclaimed_students.map((st) => (
                            <label
                              key={st.id}
                              className="flex items-center gap-2 rounded-lg bg-azota-canvas border border-azota-borderSubtle px-3 py-2 text-xs cursor-pointer"
                            >
                              <input
                                type="radio"
                                name="roster"
                                checked={selectedRosterId === st.id}
                                onChange={() => setSelectedRosterId(st.id)}
                                className="accent-purple-600"
                              />
                              <span className="text-azota-text">{st.full_name}</span>
                            </label>
                          ))}
                        </div>
                      </div>
                    )}
                    <button
                      type="button"
                      disabled={joining}
                      onClick={() => void handleConfirmJoin()}
                      className="w-full h-10 rounded-xl bg-azota-purple hover:bg-azota-purpleHover text-xs font-semibold disabled:opacity-50"
                      style={{ color: "#ffffff" }}
                    >
                      {joining ? "Đang tham gia..." : "Xác nhận vào lớp"}
                    </button>
                  </>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </AppShell>
  );
}
