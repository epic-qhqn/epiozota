"use client";

import {
  BarChart3,
  BookOpen,
  Calendar,
  Check,
  Copy,
  ExternalLink,
  FileCheck2,
  KeyRound,
  Lock,
  LogOut,
  Mail,
  Palette,
  Phone,
  Ruler,
  School,
  Shield,
  Bot,
  Target,
  Trash2,
  User as UserIcon,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import React, { useEffect, useState } from "react";
import { GeminiKeySettings } from "@/components/account/GeminiKeySettings";
import { AppearanceControls } from "@/components/layout/AppearanceControls";
import { AppShell } from "@/components/layout/AppShell";
import {
  DEFAULT_UI_PREFERENCES,
  applyUiPreferencesToDom,
  normalizeUiPreferences,
  readLocalUiPreferences,
  writeLocalUiPreferences,
  type UiPreferences,
} from "@/lib/ui/preferences";

type Tab = "overview" | "scores" | "general" | "appearance" | "password" | "ai" | "units" | "privacy" | "delete";

interface Profile {
  id: string;
  email: string;
  display_name: string;
  role?: "teacher" | "student";
  birth_date: string | null;
  gender: "male" | "female" | "other" | null;
  phone: string | null;
  school: string | null;
  date_format: "dd/MM/yyyy" | "MM/dd/yyyy";
}

interface StudentAttemptItem {
  id: string;
  exam_code: string;
  exam_title: string;
  subject: string;
  score: number | null;
  max_score: number | null;
  submitted_at: string | null;
  status: string;
}

function getInitials(name: string): string {
  const parts = (name || "").trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "U";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export default function AccountPage() {
  const router = useRouter();
  const [tab, setTab] = useState<Tab>("general");
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");

  // Student stats
  const [attempts, setAttempts] = useState<StudentAttemptItem[]>([]);
  const [totalExams, setTotalExams] = useState(0);
  const [copiedId, setCopiedId] = useState(false);
  const [uiPrefs, setUiPrefs] = useState<UiPreferences>(DEFAULT_UI_PREFERENCES);

  const updateUiPrefs = (patch: Partial<UiPreferences>) => {
    setUiPrefs((prev) => {
      const next = normalizeUiPreferences({ ...prev, ...patch });
      applyUiPreferencesToDom(next);
      writeLocalUiPreferences(next);
      window.dispatchEvent(new CustomEvent("epiozota:prefs-change", { detail: next }));
      if (patch.festive !== undefined) {
        window.dispatchEvent(new CustomEvent("epiozota:festive-change", { detail: next.festive }));
      }
      fetch("/api/account/preferences", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(next),
      }).catch(() => {});
      return next;
    });
  };

  const resetUiPrefs = () => {
    const next = { ...DEFAULT_UI_PREFERENCES };
    setUiPrefs(next);
    applyUiPreferencesToDom(next);
    writeLocalUiPreferences(next);
    window.dispatchEvent(new CustomEvent("epiozota:prefs-change", { detail: next }));
    window.dispatchEvent(new CustomEvent("epiozota:festive-change", { detail: next.festive }));
    fetch("/api/account/preferences", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(next),
    }).catch(() => {});
  };

  // Password form
  const [curPw, setCurPw] = useState("");
  const [newPw, setNewPw] = useState("");
  const [cfmPw, setCfmPw] = useState("");

  useEffect(() => {
    const sp = new URLSearchParams(window.location.search);
    const t = sp.get("tab") as Tab | null;
    const validTabs: Tab[] = ["overview", "scores", "general", "appearance", "password", "ai", "units", "privacy", "delete"];
    const hasExplicitTab = Boolean(t && validTabs.includes(t));
    if (hasExplicitTab && t) {
      setTab(t);
    }
    setUiPrefs(readLocalUiPreferences());
    fetch("/api/account/preferences", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.preferences) setUiPrefs(normalizeUiPreferences(d.preferences));
      })
      .catch(() => {});
    fetch("/api/account")
      .then(async (r) => {
        if (!r.ok) {
          setErr("Vui lòng đăng nhập để quản lý tài khoản.");
          return;
        }
        const d = await r.json();
        setProfile(d.profile);
        if (d.profile?.role === "student") {
          if (!hasExplicitTab) setTab("overview");
          fetch("/api/student/dashboard")
            .then((sr) => sr.json())
            .then((sd) => {
              setAttempts(sd.submitted_attempts || []);
              setTotalExams((sd.all_exams || []).length);
            })
            .catch(() => {});
        }
      })
      .finally(() => setLoading(false));
  }, []);

  const isStudent = profile?.role === "student";

  const handleLogout = async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/");
    router.refresh();
  };

  const handleCopyId = async (shortId: string) => {
    try {
      await navigator.clipboard.writeText(shortId);
      setCopiedId(true);
      setTimeout(() => setCopiedId(false), 1800);
    } catch {}
  };

  const flash = (kind: "ok" | "err", text: string) => {
    if (kind === "ok") {
      setMsg(text);
      setErr("");
      setTimeout(() => setMsg(""), 2600);
    } else {
      setErr(text);
      setMsg("");
    }
  };

  const saveProfile = async (patch: Partial<Profile>) => {
    if (!profile) return;
    setSaving(true);
    try {
      const res = await fetch("/api/account", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      });
      const d = await res.json();
      if (!res.ok) {
        flash("err", d.error || "Không thể cập nhật.");
        return;
      }
      setProfile(d.profile);
      flash("ok", "Đã lưu cài đặt tài khoản.");
    } finally {
      setSaving(false);
    }
  };

  const changePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPw !== cfmPw) {
      flash("err", "Mật khẩu xác nhận không khớp.");
      return;
    }
    setSaving(true);
    try {
      const res = await fetch("/api/account/password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ current_password: curPw, new_password: newPw }),
      });
      const d = await res.json();
      if (!res.ok) {
        flash("err", d.error || "Đổi mật khẩu thất bại.");
        return;
      }
      setCurPw("");
      setNewPw("");
      setCfmPw("");
      flash("ok", "Đã đổi mật khẩu thành công.");
    } finally {
      setSaving(false);
    }
  };

  const deleteAccount = async () => {
    if (
      !confirm(
        "Tài khoản sẽ được chuyển vào mục lưu trữ trong 30 ngày trước khi xóa vĩnh viễn. Trong 30 ngày, quản trị viên có thể khôi phục lại. Bạn có chắc muốn tiếp tục?"
      )
    )
      return;
    const res = await fetch("/api/account", { method: "DELETE" });
    if (res.ok) {
      window.dispatchEvent(new Event("epiozota:auth-change"));
      router.push("/");
      router.refresh();
    }
  };

  return (
    <AppShell backHref="/" backLabel="Quay lại">
      <div className="max-w-5xl mx-auto px-3.5 sm:px-6 py-5 sm:py-7">
        <div className="grid grid-cols-1 md:grid-cols-[230px_minmax(0,1fr)] gap-6 items-start">
          {/* Left sub-sidebar matching Azota account / student profile */}
          <aside className="rounded-2xl bg-azota-card border border-azota-border p-3 space-y-4 shadow-card">
            {isStudent && (
              <>
                <button
                  onClick={() => setTab("overview")}
                  className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm font-medium transition ${
                    tab === "overview"
                      ? "bg-azota-purple/15 text-azota-purple border border-azota-purple/30"
                      : "text-azota-text hover:bg-azota-pill"
                  }`}
                >
                  <UserIcon className="w-4 h-4" /> Tổng quan
                </button>
                <div className="space-y-1">
                  <div className="px-3 pb-1 text-[10px] font-bold  text-azota-muted">
                    Học tập
                  </div>
                  <button
                    onClick={() => setTab("scores")}
                    className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm transition ${
                      tab === "scores"
                        ? "bg-azota-purple/15 text-azota-purple border border-azota-purple/30"
                        : "text-azota-text hover:bg-azota-pill"
                    }`}
                  >
                    <BarChart3 className="w-4 h-4" /> Bảng điểm
                  </button>
                </div>
              </>
            )}

            <div className="space-y-1">
              <div className="px-3 pt-1 pb-1 text-[10px] font-bold  text-azota-muted">
                Tài khoản
              </div>
              <button
                onClick={() => setTab("general")}
                className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm transition ${
                  tab === "general"
                    ? "bg-azota-purple/15 text-azota-purple border border-azota-purple/30"
                    : "text-azota-text hover:bg-azota-pill"
                }`}
              >
                <UserIcon className="w-4 h-4" /> {isStudent ? "Thông tin tài khoản" : "Chung"}
              </button>
              <button
                onClick={() => setTab("appearance")}
                className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm transition ${
                  tab === "appearance"
                    ? "bg-azota-purple/15 text-azota-purple border border-azota-purple/30"
                    : "text-azota-text hover:bg-azota-pill"
                }`}
              >
                <Palette className="w-4 h-4" /> Giao diện &amp; Bố cục
              </button>
              <button
                onClick={() => setTab("password")}
                className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm transition ${
                  tab === "password"
                    ? "bg-azota-purple/15 text-azota-purple border border-azota-purple/30"
                    : "text-azota-text hover:bg-azota-pill"
                }`}
              >
                <KeyRound className="w-4 h-4" /> Đổi mật khẩu
              </button>
              <button
                onClick={() => setTab("ai")}
                className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm transition ${
                  tab === "ai"
                    ? "bg-azota-purple/15 text-azota-purple border border-azota-purple/30"
                    : "text-azota-text hover:bg-azota-pill"
                }`}
              >
                <Bot className="w-4 h-4" /> Gemini API Key
              </button>
              <button
                onClick={() => setTab("units")}
                className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm transition ${
                  tab === "units"
                    ? "bg-azota-purple/15 text-azota-purple border border-azota-purple/30"
                    : "text-azota-text hover:bg-azota-pill"
                }`}
              >
                <Ruler className="w-4 h-4" /> Đơn vị đo
              </button>
            </div>

            <div className="space-y-1">
              <div className="px-3 pb-1 text-[10px] font-bold  text-azota-muted">
                Quyền riêng tư
              </div>
              <button
                onClick={() => setTab("privacy")}
                className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm transition ${
                  tab === "privacy" ? "bg-azota-purple/20 text-purple-700 dark:text-purple-200 border border-purple-400/30" : "text-azota-muted hover:bg-white/5"
                }`}
              >
                <Shield className="w-4 h-4" /> Quyền riêng tư
              </button>
            </div>

            <div className="space-y-1 border-t border-azota-borderSubtle pt-3">
              <div className="px-3 pb-1 text-[10px] font-bold  text-azota-muted">
                Khác
              </div>
              <button
                onClick={() => setTab("delete")}
                className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm text-rose-400 hover:bg-rose-500/10 transition"
              >
                <Trash2 className="w-4 h-4" /> Xoá tài khoản
              </button>
            </div>
          </aside>

          {/* Right settings panel */}
          <div className="space-y-5 min-w-0">
            {(msg || err) && (
              <div
                className={`rounded-xl px-4 py-2.5 text-xs border ${
                  err
                    ? "bg-rose-500/15 border-rose-500/30 text-rose-700 dark:text-rose-200"
                    : "bg-emerald-500/15 border-emerald-500/30 text-emerald-700 dark:text-emerald-200"
                }`}
              >
                {err || msg}
              </div>
            )}

            {loading ? (
              <div className="rounded-2xl bg-azota-card border border-azota-border p-10 text-center text-sm text-azota-muted">
                Đang tải thông tin...
              </div>
            ) : !profile ? (
              <div className="rounded-2xl bg-azota-card border border-azota-border p-10 text-center text-sm text-azota-muted">
                Vui lòng đăng nhập ở góc trên bên phải để xem và chỉnh sửa tài khoản.
              </div>
            ) : tab === "overview" && isStudent ? (
              (() => {
                const submittedList = attempts.filter((a) => a.status === "submitted");
                const shortId = profile.id.replace(/[^a-zA-Z0-9]/g, "").slice(0, 9).toUpperCase();
                const avgPct =
                  submittedList.length > 0
                    ? Math.round(
                        (submittedList.reduce((acc, a) => {
                          const max = a.max_score || 10;
                          return acc + (max > 0 ? (a.score || 0) / max : 0);
                        }, 0) /
                          submittedList.length) *
                          100
                      )
                    : null;
                return (
                  <div className="space-y-5">
                    <div>
                      <h1 className="text-xl font-bold text-azota-text">Tài khoản</h1>
                      <p className="text-xs text-azota-muted mt-0.5">
                        Hồ sơ, kết quả học tập và cài đặt tài khoản
                      </p>
                    </div>

                    {/* Profile header card matching Azota /student/profile */}
                    <div className="rounded-2xl bg-azota-card border border-azota-border p-6 shadow-card flex flex-wrap items-center justify-between gap-4">
                      <div className="flex items-center gap-4 min-w-0">
                        <div
                          className="w-16 h-16 rounded-full bg-azota-purple flex items-center justify-center text-xl font-bold shrink-0 shadow"
                          style={{ color: "#ffffff" }}
                        >
                          {getInitials(profile.display_name)}
                        </div>
                        <div className="space-y-1.5 min-w-0">
                          <h2 className="text-lg font-bold text-azota-text truncate">
                            {profile.display_name}
                          </h2>
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="px-2.5 py-0.5 rounded-full bg-azota-pill border border-azota-borderSubtle text-[11px] font-semibold text-azota-text">
                              Học sinh
                            </span>
                            <button
                              type="button"
                              onClick={() => handleCopyId(shortId)}
                              className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-azota-canvas border border-azota-borderSubtle text-[11px] font-mono text-azota-muted hover:text-azota-text transition"
                              title="Sao chép ID"
                            >
                              <span>ID {shortId}</span>
                              {copiedId ? (
                                <Check className="w-3 h-3 text-emerald-500" />
                              ) : (
                                <Copy className="w-3 h-3" />
                              )}
                            </button>
                          </div>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={handleLogout}
                        className="h-9 px-4 rounded-xl bg-azota-canvas hover:bg-azota-pill border border-azota-border text-xs font-semibold text-azota-text inline-flex items-center gap-1.5 transition"
                      >
                        <LogOut className="w-3.5 h-3.5" />
                        <span>Đăng xuất</span>
                      </button>
                    </div>

                    {/* 3 stats cards */}
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                      <div className="rounded-2xl bg-azota-card border border-azota-border p-5 shadow-card space-y-3">
                        <div className="flex items-center gap-2 text-xs font-medium text-azota-muted">
                          <span
                            className="w-9 h-9 rounded-lg flex items-center justify-center"
                            style={{
                              backgroundColor: "rgb(var(--az-purple) / 0.12)",
                              color: "rgb(var(--az-purple))",
                            }}
                          >
                            <FileCheck2 className="w-4 h-4" />
                          </span>
                          <span>Bài đã nộp</span>
                        </div>
                        <div className="text-2xl font-bold text-azota-text">
                          {submittedList.length}
                          <span className="text-sm font-normal text-azota-muted">/{totalExams}</span>
                        </div>
                      </div>

                      <div className="rounded-2xl bg-azota-card border border-azota-border p-5 shadow-card space-y-3">
                        <div className="flex items-center gap-2 text-xs font-medium text-azota-muted">
                          <span className="w-9 h-9 rounded-lg bg-emerald-500/15 text-emerald-500 flex items-center justify-center">
                            <Target className="w-4 h-4" />
                          </span>
                          <span>Tỷ lệ điểm TB</span>
                        </div>
                        <div className="text-2xl font-bold text-azota-text">
                          {avgPct !== null ? `${avgPct}%` : "-"}
                        </div>
                      </div>

                      <div className="rounded-2xl bg-azota-card border border-azota-border p-5 shadow-card space-y-3">
                        <div className="flex items-center gap-2 text-xs font-medium text-azota-muted">
                          <span className="w-9 h-9 rounded-lg bg-amber-500/15 text-amber-500 flex items-center justify-center">
                            <BookOpen className="w-4 h-4" />
                          </span>
                          <span>Khóa học</span>
                        </div>
                        <div className="text-2xl font-bold text-azota-text">0</div>
                      </div>
                    </div>
                  </div>
                );
              })()
            ) : tab === "scores" && isStudent ? (
              <div className="space-y-5">
                <div>
                  <h1 className="text-xl font-bold text-azota-text">Bảng điểm</h1>
                  <p className="text-xs text-azota-muted mt-0.5">
                    Tổng hợp điểm số các bài thi bạn đã hoàn thành.
                  </p>
                </div>
                {attempts.filter((a) => a.status === "submitted").length === 0 ? (
                  <div className="rounded-2xl bg-azota-card border border-azota-border p-12 text-center text-sm text-azota-muted shadow-card">
                    Chưa có điểm số nào. Hãy làm bài ở mục &quot;Được giao&quot; nhé.
                  </div>
                ) : (
                  <div className="space-y-3">
                    {attempts
                      .filter((a) => a.status === "submitted")
                      .map((a) => (
                        <div
                          key={a.id}
                          className="rounded-2xl bg-azota-card border border-azota-border p-4 shadow-card flex items-center justify-between gap-4"
                        >
                          <div className="min-w-0 space-y-0.5">
                            <div className="text-sm font-semibold text-azota-text truncate">
                              {a.exam_title}
                            </div>
                            <div className="text-xs text-azota-muted">
                              {a.subject} ·{" "}
                              {a.submitted_at
                                ? new Date(a.submitted_at).toLocaleString("vi-VN")
                                : "Vừa xong"}
                            </div>
                          </div>
                          <div className="flex items-center gap-3 shrink-0">
                            <span className="text-sm font-bold text-azota-orange">
                              {a.score ?? 0} / {a.max_score ?? 10}
                            </span>
                            <Link
                              href={`/exam/${encodeURIComponent(a.exam_code)}/result/${encodeURIComponent(a.id)}`}
                              className="h-8 px-3 rounded-lg bg-azota-pill hover:bg-azota-canvas border border-azota-border text-xs font-semibold text-azota-text inline-flex items-center gap-1"
                            >
                              <span>Chi tiết</span>
                              <ExternalLink className="w-3 h-3" />
                            </Link>
                          </div>
                        </div>
                      ))}
                  </div>
                )}
              </div>
            ) : tab === "general" ? (
              <div className="space-y-5">
                <div>
                  <h1 className="text-lg font-bold text-azota-text">Chung</h1>
                  <p className="text-xs text-azota-muted">
                    Cập nhật thông tin cá nhân, liên hệ và trường học.
                  </p>
                </div>

                {/* Avatar card */}
                <div className="rounded-2xl bg-azota-card border border-azota-border p-5 flex items-center justify-between gap-4">
                  <div className="flex items-center gap-4">
                    <div className="w-14 h-14 rounded-full bg-azota-blue border border-azota-border flex items-center justify-center text-xl font-bold text-white">
                      {profile.display_name.slice(0, 1).toUpperCase()}
                    </div>
                    <div>
                      <div className="text-sm font-semibold text-azota-text">Ảnh đại diện</div>
                      <div className="text-xs text-azota-muted">
                        Dùng chữ cái đầu tên hiển thị (tối giản cho bản local).
                      </div>
                    </div>
                  </div>
                </div>

                {/* Personal info card */}
                <div className="rounded-2xl bg-azota-card border border-azota-border p-5 space-y-4">
                  <div className="text-[11px] font-bold  text-azota-muted">
                    Thông tin cá nhân
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs text-azota-muted mb-1">Họ và tên</label>
                      <input
                        value={profile.display_name}
                        onChange={(e) => setProfile({ ...profile, display_name: e.target.value })}
                        className="w-full h-10 rounded-xl bg-azota-canvas border border-azota-border px-3 text-sm text-azota-text"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-azota-muted mb-1">Email đăng nhập</label>
                      <div className="w-full h-10 rounded-xl bg-azota-canvas/60 border border-azota-borderSubtle px-3 flex items-center justify-between text-sm text-azota-muted">
                        <span className="truncate">{profile.email}</span>
                        <Lock className="w-3.5 h-3.5 shrink-0" />
                      </div>
                    </div>
                    <div>
                      <label className="block text-xs text-azota-muted mb-1 flex items-center gap-1.5">
                        <Calendar className="w-3.5 h-3.5 text-azota-muted" /> Ngày sinh
                      </label>
                      <input
                        type="date"
                        value={profile.birth_date || ""}
                        onChange={(e) => setProfile({ ...profile, birth_date: e.target.value || null })}
                        className="w-full h-10 rounded-xl bg-azota-canvas border border-azota-border px-3 text-sm text-azota-text"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-azota-muted mb-1">Giới tính</label>
                      <div className="grid grid-cols-2 gap-2">
                        {[
                          { v: "male" as const, l: "Nam" },
                          { v: "female" as const, l: "Nữ" },
                        ].map((g) => (
                          <button
                            key={g.v}
                            type="button"
                            onClick={() => setProfile({ ...profile, gender: g.v })}
                            className={`h-10 rounded-xl border text-sm font-medium transition ${
                              profile.gender === g.v
                                ? "bg-azota-purple/25 border-purple-400 text-white"
                                : "bg-azota-canvas border-azota-border text-azota-muted hover:text-azota-text"
                            }`}
                          >
                            {g.l}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Contact & School */}
                <div className="rounded-2xl bg-azota-card border border-azota-border p-5 space-y-4">
                  <div className="text-[11px] font-bold  text-azota-muted">
                    Liên hệ &amp; Trường học
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs text-azota-muted mb-1 flex items-center gap-1.5">
                        <Mail className="w-3.5 h-3.5 text-azota-muted" /> Email
                      </label>
                      <div className="h-10 rounded-xl bg-azota-canvas/60 border border-azota-borderSubtle px-3 flex items-center text-sm text-azota-text truncate">
                        {profile.email}
                      </div>
                    </div>
                    <div>
                      <label className="block text-xs text-azota-muted mb-1 flex items-center gap-1.5">
                        <Phone className="w-3.5 h-3.5 text-azota-muted" /> Số điện thoại
                      </label>
                      <input
                        value={profile.phone || ""}
                        onChange={(e) => setProfile({ ...profile, phone: e.target.value })}
                        placeholder="Chưa thêm"
                        className="w-full h-10 rounded-xl bg-azota-canvas border border-azota-border px-3 text-sm text-azota-text"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-xs text-azota-muted mb-1 flex items-center gap-1.5">
                        <School className="w-3.5 h-3.5 text-azota-muted" /> Trường học
                      </label>
                      <input
                        value={profile.school || ""}
                        onChange={(e) => setProfile({ ...profile, school: e.target.value })}
                        placeholder="VD: THPT Quốc Học Quy Nhơn"
                        className="w-full h-10 rounded-xl bg-azota-canvas border border-azota-border px-3 text-sm text-azota-text"
                      />
                    </div>
                  </div>
                </div>

                <div className="flex justify-end">
                  <button
                    disabled={saving}
                    onClick={() =>
                      saveProfile({
                        display_name: profile.display_name,
                        birth_date: profile.birth_date,
                        gender: profile.gender,
                        phone: profile.phone,
                        school: profile.school,
                      })
                    }
                    className="h-10 px-6 rounded-xl bg-azota-purple hover:bg-azota-purpleHover text-sm font-semibold text-white shadow-glowPurple transition"
                  >
                    {saving ? "Đang lưu..." : "Cập nhật"}
                  </button>
                </div>
              </div>
            ) : tab === "password" ? (
              <form onSubmit={changePassword} className="space-y-5">
                <div>
                  <h1 className="text-lg font-bold text-azota-text">Đổi mật khẩu</h1>
                  <p className="text-xs text-azota-muted">Nhập mật khẩu hiện tại và mật khẩu mới.</p>
                </div>
                <div className="rounded-2xl bg-azota-card border border-azota-border p-5 space-y-4 max-w-lg">
                  <div>
                    <label className="block text-xs text-azota-muted mb-1">Mật khẩu hiện tại</label>
                    <input
                      type="password"
                      required
                      value={curPw}
                      onChange={(e) => setCurPw(e.target.value)}
                      className="w-full h-10 rounded-xl bg-azota-canvas border border-azota-border px-3 text-sm text-azota-text"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-azota-muted mb-1">Mật khẩu mới</label>
                    <input
                      type="password"
                      required
                      minLength={6}
                      value={newPw}
                      onChange={(e) => setNewPw(e.target.value)}
                      className="w-full h-10 rounded-xl bg-azota-canvas border border-azota-border px-3 text-sm text-azota-text"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-azota-muted mb-1">Nhập lại mật khẩu mới</label>
                    <input
                      type="password"
                      required
                      minLength={6}
                      value={cfmPw}
                      onChange={(e) => setCfmPw(e.target.value)}
                      className="w-full h-10 rounded-xl bg-azota-canvas border border-azota-border px-3 text-sm text-azota-text"
                    />
                  </div>
                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={saving}
                      className="h-10 px-6 rounded-xl bg-azota-purple hover:bg-azota-purpleHover text-sm font-semibold text-white"
                    >
                      Lưu mật khẩu
                    </button>
                  </div>
                </div>
              </form>
            ) : tab === "ai" ? (
              <GeminiKeySettings onFlash={flash} />
            ) : tab === "units" ? (
              <div className="space-y-5">
                <div>
                  <h1 className="text-lg font-bold text-azota-text">Đơn vị đo</h1>
                  <p className="text-xs text-azota-muted">Cách hiển thị ngày tháng trên Epiozota.</p>
                </div>
                <div className="rounded-2xl bg-azota-card border border-azota-border p-5 space-y-4">
                  <div className="text-[11px] font-bold  text-azota-muted">
                    Định dạng hiển thị ngày tháng năm
                  </div>
                  {[
                    { val: "dd/MM/yyyy" as const, title: "dd/MM/yyyy - Ngày/Tháng/Năm", ex: "Ví dụ: 20/11/2026" },
                    { val: "MM/dd/yyyy" as const, title: "MM/dd/yyyy - Tháng/Ngày/Năm", ex: "Ví dụ: 11/20/2026" },
                  ].map((opt) => {
                    const active = profile.date_format === opt.val;
                    return (
                      <button
                        key={opt.val}
                        type="button"
                        onClick={() => setProfile({ ...profile, date_format: opt.val })}
                        className={`w-full text-left p-4 rounded-xl border flex items-center gap-3 transition ${
                          active
                            ? "bg-azota-purple/15 border-purple-400 text-white"
                            : "bg-azota-canvas border-azota-borderSubtle text-azota-muted hover:border-azota-border"
                        }`}
                      >
                        <span
                          className={`w-4 h-4 rounded-full border-2 flex items-center justify-center ${
                            active ? "border-purple-400" : "border-slate-500"
                          }`}
                        >
                          {active && <span className="w-2 h-2 rounded-full bg-purple-400" />}
                        </span>
                        <div>
                          <div className="text-sm font-semibold">{opt.title}</div>
                          <div className="text-xs text-azota-muted">{opt.ex}</div>
                        </div>
                      </button>
                    );
                  })}
                  <div className="flex justify-end pt-1">
                    <button
                      disabled={saving}
                      onClick={() => saveProfile({ date_format: profile.date_format })}
                      className="h-9 px-6 rounded-xl bg-azota-purple hover:bg-azota-purpleHover text-sm font-semibold text-white"
                    >
                      Lưu
                    </button>
                  </div>
                </div>
              </div>
            ) : tab === "appearance" ? (
              <div className="rounded-2xl bg-azota-card border border-azota-border p-6 space-y-5 shadow-card">
                <div>
                  <h1 className="text-lg font-bold text-azota-text">Giao diện &amp; Bố cục</h1>
                  <p className="text-xs text-azota-muted mt-1">
                    Tùy chỉnh màu sắc, vị trí thanh điều hướng (Trái/Phải/Mở rộng/Trên cùng), mật độ hiển thị và cỡ chữ. Mọi thiết lập được đồng bộ theo tài khoản.
                  </p>
                </div>
                <AppearanceControls
                  prefs={uiPrefs}
                  onChange={updateUiPrefs}
                  onReset={resetUiPrefs}
                  showNavPosition
                />
              </div>
            ) : tab === "privacy" ? (
              <div className="rounded-2xl bg-azota-card border border-azota-border p-6 space-y-2">
                <h1 className="text-lg font-bold text-azota-text">Quyền riêng tư</h1>
                <p className="text-sm text-azota-muted">
                  Dữ liệu hiện lưu hoàn toàn trên SQLite local (`data/epiozota.db`). Mọi đề thi mặc định chỉ hiện khi bạn chọn chế độ &quot;Công khai qua link&quot;.
                </p>
              </div>
            ) : (
              <div className="rounded-2xl bg-azota-card border border-rose-500/40 p-6 space-y-4">
                <h1 className="text-lg font-bold text-rose-700 dark:text-rose-300">Xoá tài khoản</h1>
                <p className="text-sm text-azota-muted">
                  Khi xác nhận xoá, tài khoản của bạn sẽ được đăng xuất và chuyển vào mục lưu trữ
                  trong <strong className="text-azota-text">30 ngày</strong> trước khi bị xoá vĩnh
                  viễn. Trong thời gian này, quản trị viên vẫn có thể khôi phục tài khoản và dữ
                  liệu cho bạn.
                </p>
                <button
                  onClick={deleteAccount}
                  className="h-10 px-5 rounded-xl bg-rose-600 hover:bg-rose-500 text-sm font-semibold text-white"
                  style={{ color: "#ffffff" }}
                >
                  Chuyển vào lưu trữ 30 ngày
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </AppShell>
  );
}
