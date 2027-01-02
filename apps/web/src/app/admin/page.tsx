"use client";

import {
  Archive,
  Ban,
  BellRing,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Edit3,
  ExternalLink,
  History,
  KeyRound,
  LogOut,
  Plus,
  RotateCcw,
  Search,
  Settings2,
  Shield,
  ShieldCheck,
  Bot,
  Trash2,
  Unlock,
  Users,
  X,
} from "lucide-react";
import Link from "next/link";
import React, { useEffect, useState } from "react";
import { toast } from "sonner";
import { AppShell } from "@/components/layout/AppShell";
import type { TeacherInviteCodeDTO } from "@/lib/types";

interface AdminUserRow {
  id: string;
  email: string;
  display_name: string;
  role: string;
  can_teach: boolean;
  is_admin: boolean;
  used_invite_code: string | null;
  banned_until: string | null;
  ban_reason: string;
  is_banned: boolean;
  is_permanent_ban: boolean;
  phone: string;
  school: string;
  exam_count: number;
  assignment_count: number;
  class_count: number;
  attempt_count: number;
  active_sessions: number;
  has_ai_key: boolean;
  ai_model: string;
  ai_key_hint: string;
  ai_calls: number;
  deleted_at: string | null;
  purge_after: string | null;
  days_remaining: number;
  delete_reason: string;
  deleted_by_label: string;
  created_at: string;
}

interface AdminStats {
  total: number;
  teachers: number;
  students: number;
  banned: number;
  archived: number;
  active_codes: number;
  total_exams: number;
  total_assignments: number;
  total_classes: number;
  total_attempts: number;
  active_sessions: number;
  ai_configured_users: number;
}

interface ContentRow {
  id: string;
  code: string;
  title: string;
  subject?: string;
  grade?: string;
  grade_level?: string;
  status?: string;
  owner_name?: string;
  owner_email?: string;
  count_value: number;
  created_at: string;
}

interface AuditLogRow {
  id: string;
  admin_email: string;
  action: string;
  target_type: string;
  target_id: string;
  target_label: string;
  details: Record<string, unknown>;
  created_at: string;
}

interface SystemSettingsState {
  allow_registration: boolean;
  ai_enabled: boolean;
  announcement_banner: string;
  retention_days: number;
}

interface SystemMetricsState {
  db_size_kb: number;
  uploads_size_mb: number;
  total_ai_calls: number;
  total_ai_tokens: number;
}

type AdminTab = "users" | "archive" | "codes" | "content" | "system" | "logs";

const ACTION_LABELS: Record<string, string> = {
  soft_delete_user: "Chuyển vào lưu trữ 30 ngày",
  restore_user: "Khôi phục tài khoản",
  purge_user_now: "Xóa vĩnh viễn tài khoản",
  auto_purge_user: "Tự động xóa hết hạn 30 ngày",
  ban_user: "Cấm tài khoản",
  unban_user: "Mở khóa tài khoản",
  set_teacher: "Đổi quyền giáo viên",
  reset_password: "Đặt lại mật khẩu",
  force_logout: "Thu hồi phiên đăng nhập",
  edit_profile: "Sửa hồ sơ người dùng",
  create_invite_code: "Tạo mã mời GV",
  update_invite_code: "Cập nhật mã mời GV",
  delete_invite_code: "Xóa mã mời GV",
  moderate_content: "Kiểm duyệt nội dung",
  delete_content: "Xóa nội dung",
  broadcast_notification: "Gửi thông báo toàn hệ thống",
  update_system_settings: "Cập nhật cài đặt hệ thống",
};

export default function AdminDashboardPage() {
  const [tab, setTab] = useState<AdminTab>("users");
  const [codes, setCodes] = useState<TeacherInviteCodeDTO[]>([]);
  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [archivedUsers, setArchivedUsers] = useState<AdminUserRow[]>([]);
  const [stats, setStats] = useState<AdminStats>({
    total: 0,
    teachers: 0,
    students: 0,
    banned: 0,
    archived: 0,
    active_codes: 0,
    total_exams: 0,
    total_assignments: 0,
    total_classes: 0,
    total_attempts: 0,
    active_sessions: 0,
    ai_configured_users: 0,
  });
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  // Code creation form
  const [newCode, setNewCode] = useState("");
  const [newLabel, setNewLabel] = useState("");
  const [newMaxUses, setNewMaxUses] = useState("10");
  const [newExpires, setNewExpires] = useState("");
  const [creatingCode, setCreatingCode] = useState(false);
  const [expandedCode, setExpandedCode] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  // User filters & modals
  const [query, setQuery] = useState("");
  const [roleFilter, setRoleFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [banTarget, setBanTarget] = useState<AdminUserRow | null>(null);
  const [banPreset, setBanPreset] = useState<string>("24");
  const [banReason, setBanReason] = useState("");
  const [banning, setBanning] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<AdminUserRow | null>(null);
  const [deleteReason, setDeleteReason] = useState("");
  const [deleting, setDeleting] = useState(false);

  const [editTarget, setEditTarget] = useState<AdminUserRow | null>(null);
  const [editName, setEditName] = useState("");
  const [editPhone, setEditPhone] = useState("");
  const [editSchool, setEditSchool] = useState("");
  const [resetPw, setResetPw] = useState("");
  const [savingEdit, setSavingEdit] = useState(false);

  // Content moderation
  const [contentType, setContentType] = useState<"exams" | "assignments" | "classes">("exams");
  const [contentQuery, setContentQuery] = useState("");
  const [contentItems, setContentItems] = useState<ContentRow[]>([]);

  // System settings & broadcast
  const [sysSettings, setSysSettings] = useState<SystemSettingsState>({
    allow_registration: true,
    ai_enabled: true,
    announcement_banner: "",
    retention_days: 30,
  });
  const [sysMetrics, setSysMetrics] = useState<SystemMetricsState>({
    db_size_kb: 0,
    uploads_size_mb: 0,
    total_ai_calls: 0,
    total_ai_tokens: 0,
  });
  const [savingSettings, setSavingSettings] = useState(false);
  const [bcTitle, setBcTitle] = useState("");
  const [bcBody, setBcBody] = useState("");
  const [bcLink, setBcLink] = useState("");
  const [bcTarget, setBcTarget] = useState<"all" | "teachers" | "students">("all");
  const [sendingBc, setSendingBc] = useState(false);

  // Audit logs
  const [auditLogs, setAuditLogs] = useState<AuditLogRow[]>([]);
  const [auditFilter, setAuditFilter] = useState("");

  const loadCore = async () => {
    setLoading(true);
    setError("");
    try {
      const qs = new URLSearchParams({
        view: "active",
        q: query,
        role: roleFilter,
        status: statusFilter,
      }).toString();
      const [cRes, uRes, aRes] = await Promise.all([
        fetch("/api/admin/invite-codes"),
        fetch(`/api/admin/users?${qs}`),
        fetch(`/api/admin/users?view=archived&q=${encodeURIComponent(query)}`),
      ]);
      const [cData, uData, aData] = await Promise.all([cRes.json(), uRes.json(), aRes.json()]);
      if (!cRes.ok || !uRes.ok) {
        setError(cData.error || uData.error || "Chỉ quản trị viên mới truy cập được trang này.");
        return;
      }
      setCodes(cData.invite_codes || []);
      setUsers(uData.users || []);
      setArchivedUsers(aData.users || []);
      if (uData.stats) setStats(uData.stats);
    } finally {
      setLoading(false);
    }
  };

  const loadContent = async () => {
    const res = await fetch(
      `/api/admin/content?type=${contentType}&q=${encodeURIComponent(contentQuery)}`
    );
    if (res.ok) {
      const d = await res.json();
      setContentItems(d.items || []);
    }
  };

  const loadSettings = async () => {
    const res = await fetch("/api/admin/settings");
    if (res.ok) {
      const d = await res.json();
      if (d.settings) setSysSettings(d.settings);
      if (d.metrics) setSysMetrics(d.metrics);
    }
  };

  const loadLogs = async () => {
    const res = await fetch(`/api/admin/audit-logs?action=${encodeURIComponent(auditFilter)}`);
    if (res.ok) {
      const d = await res.json();
      setAuditLogs(d.logs || []);
    }
  };

  useEffect(() => {
    void loadCore();
  }, [roleFilter, statusFilter]);

  useEffect(() => {
    if (tab === "content") void loadContent();
    if (tab === "system") void loadSettings();
    if (tab === "logs") void loadLogs();
  }, [tab, contentType, auditFilter]);

  const handleCreateCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreatingCode(true);
    try {
      const res = await fetch("/api/admin/invite-codes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          code: newCode.trim() || undefined,
          label: newLabel.trim(),
          max_uses: Math.max(0, Number(newMaxUses) || 0),
          expires_at: newExpires ? new Date(newExpires).toISOString() : null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Không tạo được mã mời.");
        return;
      }
      toast.success(`Đã tạo mã mời ${data.invite_code.code}`);
      setNewCode("");
      setNewLabel("");
      setNewMaxUses("10");
      setNewExpires("");
      void loadCore();
    } finally {
      setCreatingCode(false);
    }
  };

  const toggleCodeActive = async (c: TeacherInviteCodeDTO) => {
    const res = await fetch("/api/admin/invite-codes", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code: c.code, is_active: !c.is_active }),
    });
    if (res.ok) {
      toast.success(!c.is_active ? `Đã bật mã ${c.code}` : `Đã tắt mã ${c.code}`);
      void loadCore();
    }
  };

  const deleteCode = async (code: string) => {
    if (!confirm(`Xóa mã mời "${code}"?`)) return;
    const res = await fetch(`/api/admin/invite-codes?code=${encodeURIComponent(code)}`, {
      method: "DELETE",
    });
    if (res.ok) {
      toast.success(`Đã xóa mã ${code}`);
      void loadCore();
    }
  };

  const handleBanSubmit = async () => {
    if (!banTarget) return;
    setBanning(true);
    try {
      const durationHours = banPreset === "PERMANENT" ? 0 : Number(banPreset) || 0;
      const res = await fetch("/api/admin/users", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          user_id: banTarget.id,
          action: "ban",
          duration_hours: durationHours,
          reason: banReason.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Không cấm được tài khoản.");
        return;
      }
      toast.success(`Đã cấm tài khoản ${banTarget.email}`);
      setBanTarget(null);
      setBanReason("");
      void loadCore();
    } finally {
      setBanning(false);
    }
  };

  const handleUnban = async (u: AdminUserRow) => {
    const res = await fetch("/api/admin/users", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ user_id: u.id, action: "unban" }),
    });
    if (res.ok) {
      toast.success(`Đã mở khóa tài khoản ${u.email}`);
      void loadCore();
    }
  };

  const handleToggleTeacher = async (u: AdminUserRow) => {
    const res = await fetch("/api/admin/users", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        user_id: u.id,
        action: "set_teacher",
        can_teach: !u.can_teach,
      }),
    });
    if (res.ok) {
      toast.success(`Đã cập nhật quyền cho ${u.email}`);
      void loadCore();
    }
  };

  const handleForceLogout = async (u: AdminUserRow) => {
    const res = await fetch("/api/admin/users", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ user_id: u.id, action: "force_logout" }),
    });
    if (res.ok) {
      toast.success(`Đã đăng xuất tất cả phiên của ${u.email}`);
      void loadCore();
    }
  };

  const handleSoftDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const qs = new URLSearchParams({
        id: deleteTarget.id,
        reason: deleteReason.trim(),
      }).toString();
      const res = await fetch(`/api/admin/users?${qs}`, { method: "DELETE" });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Không chuyển vào lưu trữ được.");
        return;
      }
      toast.success(`Đã chuyển ${deleteTarget.email} vào mục lưu trữ 30 ngày.`);
      setDeleteTarget(null);
      setDeleteReason("");
      void loadCore();
    } finally {
      setDeleting(false);
    }
  };

  const handleRestore = async (u: AdminUserRow) => {
    const res = await fetch("/api/admin/users", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ user_id: u.id, action: "restore" }),
    });
    if (res.ok) {
      toast.success(`Đã khôi phục tài khoản ${u.email}`);
      void loadCore();
    } else {
      const d = await res.json().catch(() => ({}));
      toast.error(d.error || "Khôi phục thất bại.");
    }
  };

  const handlePermanentDelete = async (u: AdminUserRow) => {
    if (!confirm(`Xóa VĨNH VIỄN tài khoản "${u.email}" và toàn bộ dữ liệu liên quan? Không thể khôi phục.`))
      return;
    const res = await fetch(`/api/admin/users?id=${encodeURIComponent(u.id)}&permanent=1`, {
      method: "DELETE",
    });
    if (res.ok) {
      toast.success(`Đã xóa vĩnh viễn tài khoản ${u.email}`);
      void loadCore();
    }
  };

  const openEditModal = (u: AdminUserRow) => {
    setEditTarget(u);
    setEditName(u.display_name);
    setEditPhone(u.phone || "");
    setEditSchool(u.school || "");
    setResetPw("");
  };

  const handleSaveProfile = async () => {
    if (!editTarget) return;
    setSavingEdit(true);
    try {
      const res = await fetch("/api/admin/users", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          user_id: editTarget.id,
          action: "edit_profile",
          display_name: editName.trim(),
          phone: editPhone.trim(),
          school: editSchool.trim(),
        }),
      });
      const d = await res.json();
      if (!res.ok) {
        toast.error(d.error || "Không lưu được hồ sơ.");
        return;
      }
      toast.success("Đã cập nhật hồ sơ tài khoản.");
      setEditTarget(null);
      void loadCore();
    } finally {
      setSavingEdit(false);
    }
  };

  const handleResetPassword = async () => {
    if (!editTarget || resetPw.length < 6) {
      toast.error("Mật khẩu mới tối thiểu 6 ký tự.");
      return;
    }
    setSavingEdit(true);
    try {
      const res = await fetch("/api/admin/users", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          user_id: editTarget.id,
          action: "reset_password",
          new_password: resetPw,
        }),
      });
      const d = await res.json();
      if (!res.ok) {
        toast.error(d.error || "Không đặt lại mật khẩu được.");
        return;
      }
      toast.success(`Đã đặt lại mật khẩu và đăng xuất các phiên cũ của ${editTarget.email}.`);
      setResetPw("");
      void loadCore();
    } finally {
      setSavingEdit(false);
    }
  };

  const handleModerateStatus = async (item: ContentRow) => {
    if (contentType === "classes") return;
    const nextStatus = item.status === "published" ? "draft" : "published";
    const res = await fetch("/api/admin/content", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        type: contentType === "exams" ? "exam" : "assignment",
        id: item.id,
        status: nextStatus,
      }),
    });
    if (res.ok) {
      toast.success(`Đã chuyển sang ${nextStatus === "published" ? "Xuất bản" : "Nháp"}.`);
      void loadContent();
    }
  };

  const handleDeleteContent = async (item: ContentRow) => {
    if (!confirm(`Xóa "${item.title}"?`)) return;
    const kind =
      contentType === "exams" ? "exam" : contentType === "assignments" ? "assignment" : "class";
    const res = await fetch(`/api/admin/content?type=${kind}&id=${encodeURIComponent(item.id)}`, {
      method: "DELETE",
    });
    if (res.ok) {
      toast.success(`Đã xóa "${item.title}".`);
      void loadContent();
      void loadCore();
    }
  };

  const handleSaveSettings = async (patch: Partial<SystemSettingsState>) => {
    setSavingSettings(true);
    try {
      const res = await fetch("/api/admin/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      });
      const d = await res.json();
      if (res.ok && d.settings) {
        setSysSettings(d.settings);
        toast.success("Đã lưu cài đặt hệ thống.");
      }
    } finally {
      setSavingSettings(false);
    }
  };

  const handleBroadcast = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bcTitle.trim()) return;
    setSendingBc(true);
    try {
      const res = await fetch("/api/admin/broadcast", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: bcTitle.trim(),
          body: bcBody.trim(),
          link: bcLink.trim(),
          target: bcTarget,
        }),
      });
      const d = await res.json();
      if (!res.ok) {
        toast.error(d.error || "Không gửi được thông báo.");
        return;
      }
      toast.success(`Đã gửi thông báo tới ${d.sent_count} tài khoản.`);
      setBcTitle("");
      setBcBody("");
      setBcLink("");
    } finally {
      setSendingBc(false);
    }
  };

  const tabItems: { id: AdminTab; label: string; icon: React.ElementType; badge?: number }[] = [
    { id: "users", label: "Tài khoản", icon: Users, badge: stats.total },
    { id: "archive", label: "Lưu trữ 30 ngày", icon: Archive, badge: stats.archived },
    { id: "codes", label: "Mã mời GV", icon: KeyRound },
    { id: "content", label: "Kiểm duyệt", icon: ShieldCheck },
    { id: "system", label: "Hệ thống", icon: Settings2 },
    { id: "logs", label: "Nhật ký", icon: History },
  ];

  return (
    <AppShell backHref="/" backLabel="Trang chủ">
      <div className="max-w-6xl mx-auto px-3.5 sm:px-6 py-5 sm:py-7 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-azota-purple/15 text-azota-purple flex items-center justify-center shrink-0">
              <Shield className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-azota-text">Quản trị hệ thống</h1>
              <p className="text-xs text-azota-muted">
                Quản lý tài khoản, lưu trữ khôi phục 30 ngày, mã mời GV, kiểm duyệt và cấu hình.
              </p>
            </div>
          </div>
        </div>

        {/* Scrollable 6-tab bar */}
        <div className="flex items-center gap-1 rounded-xl bg-azota-card border border-azota-border p-1 overflow-x-auto no-scrollbar">
          {tabItems.map((t) => {
            const Icon = t.icon;
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition ${
                  active ? "bg-azota-purple" : "text-azota-muted hover:text-azota-text"
                }`}
                style={active ? { color: "#ffffff" } : undefined}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{t.label}</span>
                {typeof t.badge === "number" && (
                  <span
                    className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold ${
                      active ? "bg-white/20" : "bg-azota-canvas text-azota-muted"
                    }`}
                  >
                    {t.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {error ? (
          <div className="rounded-2xl bg-rose-500/15 border border-rose-500/30 p-8 text-center text-sm text-rose-400">
            {error}
          </div>
        ) : (
          <>
            {/* Expanded summary KPIs */}
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
              {[
                { label: "Hoạt động", value: stats.total, color: "text-azota-text" },
                { label: "Giáo viên", value: stats.teachers, color: "text-azota-purple" },
                { label: "Đang bị cấm", value: stats.banned, color: "text-rose-400" },
                { label: "Lưu trữ 30 ngày", value: stats.archived, color: "text-amber-400" },
                { label: "Đã cài AI Key", value: stats.ai_configured_users, color: "text-emerald-400" },
                { label: "Đề / BT / Lớp", value: `${stats.total_exams}/${stats.total_assignments}/${stats.total_classes}`, color: "text-blue-400" },
              ].map((s) => (
                <div
                  key={s.label}
                  className="rounded-2xl bg-azota-card border border-azota-border p-3.5"
                >
                  <div className="text-[11px] text-azota-muted truncate">{s.label}</div>
                  <div className={`text-xl font-bold mt-1 ${s.color}`}>{s.value}</div>
                </div>
              ))}
            </div>

            {tab === "users" && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center gap-2.5">
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      void loadCore();
                    }}
                    className="relative flex-1 min-w-[220px]"
                  >
                    <Search className="w-4 h-4 text-azota-muted absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                      placeholder="Tìm email, tên, SĐT, trường, mã mời..."
                      className="w-full h-9 pl-9 pr-3 rounded-xl bg-azota-card border border-azota-border text-xs text-azota-text"
                    />
                  </form>
                  <select
                    value={roleFilter}
                    onChange={(e) => setRoleFilter(e.target.value)}
                    className="h-9 px-3 rounded-xl bg-azota-card border border-azota-border text-xs text-azota-text"
                  >
                    <option value="all">Mọi vai trò</option>
                    <option value="teacher">Có quyền GV</option>
                    <option value="student">Học sinh</option>
                  </select>
                  <select
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value)}
                    className="h-9 px-3 rounded-xl bg-azota-card border border-azota-border text-xs text-azota-text"
                  >
                    <option value="all">Mọi trạng thái</option>
                    <option value="active">Hoạt động</option>
                    <option value="banned">Đang bị cấm</option>
                  </select>
                </div>

                <div className="rounded-2xl bg-azota-card border border-azota-border overflow-x-auto">
                  <table className="w-full text-xs min-w-[880px]">
                    <thead className="bg-azota-canvas text-azota-muted border-b border-azota-borderSubtle">
                      <tr>
                        <th className="text-left px-4 py-3">Tài khoản</th>
                        <th className="text-left px-3 py-3">Vai trò</th>
                        <th className="text-left px-3 py-3">Gemini Key</th>
                        <th className="text-center px-3 py-3">Đề / BT / Lớp</th>
                        <th className="text-center px-3 py-3">Phiên</th>
                        <th className="text-left px-3 py-3">Trạng thái</th>
                        <th className="text-right px-4 py-3">Thao tác</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-azota-borderSubtle">
                      {users.map((u) => (
                        <tr key={u.id} className="hover:bg-azota-cardHover/40">
                          <td className="px-4 py-3">
                            <div className="font-semibold text-azota-text flex items-center gap-1.5">
                              <span>{u.display_name}</span>
                              {u.is_admin && (
                                <span className="px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-400 text-[10px] font-bold inline-flex items-center gap-0.5">
                                  <ShieldCheck className="w-3 h-3" /> ADMIN
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] text-azota-muted">{u.email}</div>
                            {(u.used_invite_code || u.school) && (
                              <div className="text-[10px] text-azota-muted mt-0.5">
                                {u.used_invite_code ? `Mã: ${u.used_invite_code}` : ""}
                                {u.used_invite_code && u.school ? " · " : ""}
                                {u.school}
                              </div>
                            )}
                          </td>
                          <td className="px-3 py-3">
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                u.can_teach
                                  ? "bg-azota-purple/15 text-azota-purple"
                                  : "bg-blue-500/15 text-blue-400"
                              }`}
                            >
                              {u.can_teach ? "Giáo viên" : "Học sinh"}
                            </span>
                          </td>
                          <td className="px-3 py-3">
                            {u.has_ai_key ? (
                              <div className="space-y-0.5">
                                <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-400">
                                  <Bot className="w-3 h-3" /> {u.ai_model}
                                </span>
                                <div className="text-[10px] text-azota-muted font-mono">
                                  {u.ai_key_hint}
                                </div>
                              </div>
                            ) : (
                              <span className="text-[11px] text-azota-muted">-</span>
                            )}
                          </td>
                          <td className="px-3 py-3 text-center text-azota-text">
                            {u.exam_count} / {u.assignment_count} / {u.class_count}
                          </td>
                          <td className="px-3 py-3 text-center text-azota-muted">
                            {u.active_sessions}
                          </td>
                          <td className="px-3 py-3">
                            {u.is_banned ? (
                              <div className="space-y-0.5">
                                <span className="px-2 py-0.5 rounded-full bg-rose-500/15 text-rose-400 text-[10px] font-bold">
                                  {u.is_permanent_ban
                                    ? "Cấm vĩnh viễn"
                                    : `Đến ${new Date(u.banned_until!).toLocaleDateString("vi-VN")}`}
                                </span>
                                {u.ban_reason && (
                                  <div className="text-[10px] text-azota-muted truncate max-w-[140px]">
                                    {u.ban_reason}
                                  </div>
                                )}
                              </div>
                            ) : (
                              <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-400 text-[10px] font-bold">
                                Hoạt động
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-3 text-right">
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => openEditModal(u)}
                                title="Sửa hồ sơ / Đặt lại mật khẩu"
                                className="h-7 w-7 rounded-lg bg-azota-pill border border-azota-border text-azota-text hover:border-azota-purple inline-flex items-center justify-center"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                              {!u.is_admin && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => void handleToggleTeacher(u)}
                                    className="h-7 px-2 rounded-lg bg-azota-pill border border-azota-border text-[10px] font-semibold text-azota-text"
                                  >
                                    {u.can_teach ? "Hạ HS" : "Bật GV"}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => void handleForceLogout(u)}
                                    title="Đăng xuất tất cả phiên"
                                    className="h-7 w-7 rounded-lg bg-azota-pill border border-azota-border text-azota-muted hover:text-amber-400 inline-flex items-center justify-center"
                                  >
                                    <LogOut className="w-3.5 h-3.5" />
                                  </button>
                                  {u.is_banned ? (
                                    <button
                                      type="button"
                                      onClick={() => void handleUnban(u)}
                                      className="h-7 px-2 rounded-lg bg-emerald-500/15 text-emerald-400 text-[10px] font-semibold inline-flex items-center gap-1"
                                    >
                                      <Unlock className="w-3 h-3" /> Mở
                                    </button>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setBanTarget(u);
                                        setBanPreset("24");
                                        setBanReason("");
                                      }}
                                      className="h-7 px-2 rounded-lg bg-amber-500/15 text-amber-400 text-[10px] font-semibold inline-flex items-center gap-1"
                                    >
                                      <Ban className="w-3 h-3" /> Cấm
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    title="Chuyển vào lưu trữ 30 ngày"
                                    onClick={() => {
                                      setDeleteTarget(u);
                                      setDeleteReason("");
                                    }}
                                    className="h-7 w-7 rounded-lg text-azota-muted hover:text-rose-400 hover:bg-rose-500/10 inline-flex items-center justify-center"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {tab === "archive" && (
              <div className="space-y-4">
                <div className="rounded-xl bg-amber-500/10 border border-amber-500/30 px-4 py-3 text-xs text-amber-700 dark:text-amber-300 flex items-start gap-2.5">
                  <Archive className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>
                    Tài khoản bị xóa sẽ nằm tại đây trong <strong>30 ngày</strong> trước khi hệ
                    thống tự động xóa vĩnh viễn. Quản trị viên có thể khôi phục hoặc xóa ngay bất cứ
                    lúc nào.
                  </span>
                </div>

                {archivedUsers.length === 0 ? (
                  <div className="rounded-2xl bg-azota-card border border-azota-border p-12 text-center text-sm text-azota-muted">
                    Không có tài khoản nào trong mục lưu trữ.
                  </div>
                ) : (
                  <div className="rounded-2xl bg-azota-card border border-azota-border overflow-x-auto">
                    <table className="w-full text-xs min-w-[780px]">
                      <thead className="bg-azota-canvas text-azota-muted border-b border-azota-borderSubtle">
                        <tr>
                          <th className="text-left px-4 py-3">Tài khoản</th>
                          <th className="text-left px-3 py-3">Ngày xóa</th>
                          <th className="text-left px-3 py-3">Thời gian còn lại</th>
                          <th className="text-left px-3 py-3">Người xóa / Lý do</th>
                          <th className="text-right px-4 py-3">Thao tác</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-azota-borderSubtle">
                        {archivedUsers.map((u) => (
                          <tr key={u.id} className="hover:bg-azota-cardHover/40">
                            <td className="px-4 py-3">
                              <div className="font-semibold text-azota-text">{u.display_name}</div>
                              <div className="text-[11px] text-azota-muted">{u.email}</div>
                            </td>
                            <td className="px-3 py-3 text-azota-muted">
                              {u.deleted_at ? new Date(u.deleted_at).toLocaleString("vi-VN") : "-"}
                            </td>
                            <td className="px-3 py-3">
                              <span className="px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-400 text-[10px] font-bold">
                                Còn {u.days_remaining} ngày
                              </span>
                              {u.purge_after && (
                                <div className="text-[10px] text-azota-muted mt-0.5">
                                  Xóa hẳn: {new Date(u.purge_after).toLocaleDateString("vi-VN")}
                                </div>
                              )}
                            </td>
                            <td className="px-3 py-3">
                              <div className="text-azota-text">{u.deleted_by_label || "-"}</div>
                              {u.delete_reason && (
                                <div className="text-[10px] text-azota-muted">{u.delete_reason}</div>
                              )}
                            </td>
                            <td className="px-4 py-3 text-right">
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => void handleRestore(u)}
                                  className="h-7 px-2.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/30 text-emerald-400 text-[10px] font-semibold inline-flex items-center gap-1"
                                >
                                  <RotateCcw className="w-3 h-3" /> Khôi phục
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void handlePermanentDelete(u)}
                                  className="h-7 px-2.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/30 text-rose-400 text-[10px] font-semibold inline-flex items-center gap-1"
                                >
                                  <Trash2 className="w-3 h-3" /> Xóa vĩnh viễn
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}

            {tab === "codes" && (
              <div className="space-y-5">
                <form
                  onSubmit={(e) => void handleCreateCode(e)}
                  className="rounded-2xl bg-azota-card border border-azota-border p-5 space-y-4"
                >
                  <h2 className="text-sm font-bold text-azota-text">Tạo mã mời giáo viên mới</h2>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                    <input
                      value={newCode}
                      onChange={(e) => setNewCode(e.target.value.toUpperCase())}
                      placeholder="Mã (để trống tự tạo)"
                      className="h-9 rounded-xl bg-azota-canvas border border-azota-border px-3 text-xs font-mono uppercase text-azota-text"
                    />
                    <input
                      value={newLabel}
                      onChange={(e) => setNewLabel(e.target.value)}
                      placeholder="Nhãn / ghi chú (VD: Tổ Toán)"
                      className="h-9 rounded-xl bg-azota-canvas border border-azota-border px-3 text-xs text-azota-text"
                    />
                    <input
                      type="number"
                      min={0}
                      max={10000}
                      value={newMaxUses}
                      onChange={(e) => setNewMaxUses(e.target.value)}
                      placeholder="Số lượt (0 = vô hạn)"
                      className="h-9 rounded-xl bg-azota-canvas border border-azota-border px-3 text-xs text-azota-text"
                    />
                    <input
                      type="datetime-local"
                      value={newExpires}
                      onChange={(e) => setNewExpires(e.target.value)}
                      className="h-9 rounded-xl bg-azota-canvas border border-azota-border px-3 text-xs text-azota-text"
                    />
                    <button
                      type="submit"
                      disabled={creatingCode}
                      className="h-9 rounded-xl bg-azota-purple hover:bg-azota-purpleHover text-xs font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-50"
                      style={{ color: "#ffffff" }}
                    >
                      <Plus className="w-3.5 h-3.5" /> Tạo mã
                    </button>
                  </div>
                </form>

                {loading ? (
                  <div className="text-center text-sm text-azota-muted py-10">Đang tải...</div>
                ) : (
                  <div className="space-y-3">
                    {codes.map((c) => {
                      const isExp = expandedCode === c.code;
                      const usersList = c.users || [];
                      return (
                        <div
                          key={c.code}
                          className="rounded-2xl bg-azota-card border border-azota-border overflow-hidden"
                        >
                          <div className="px-5 py-4 flex flex-wrap items-center justify-between gap-3">
                            <div className="flex flex-wrap items-center gap-3 min-w-0">
                              <span className="font-mono font-bold text-sm text-azota-purple bg-azota-purple/10 px-3 py-1 rounded-lg">
                                {c.code}
                              </span>
                              <button
                                type="button"
                                onClick={() => {
                                  navigator.clipboard.writeText(c.code);
                                  setCopiedCode(c.code);
                                  toast.success(`Đã sao chép ${c.code}`);
                                  setTimeout(() => setCopiedCode(null), 1500);
                                }}
                                className="p-1 text-azota-muted hover:text-azota-text"
                              >
                                {copiedCode === c.code ? (
                                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                                ) : (
                                  <Copy className="w-3.5 h-3.5" />
                                )}
                              </button>
                              <div className="min-w-0">
                                <div className="text-xs font-semibold text-azota-text truncate">
                                  {c.label || "Mã mời giáo viên"}
                                </div>
                                <div className="text-[11px] text-azota-muted">
                                  Đã dùng:{" "}
                                  <strong className="text-azota-text">
                                    {c.used_count || 0} / {c.max_uses === 0 ? "∞" : c.max_uses}
                                  </strong>
                                  {c.expires_at && (
                                    <> · Hạn: {new Date(c.expires_at).toLocaleString("vi-VN")}</>
                                  )}
                                </div>
                              </div>
                            </div>

                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => void toggleCodeActive(c)}
                                className={`h-8 px-3 rounded-lg text-[11px] font-semibold border ${
                                  c.is_active
                                    ? "bg-emerald-500/15 border-emerald-500/30 text-emerald-400"
                                    : "bg-azota-pill border-azota-border text-azota-muted"
                                }`}
                              >
                                {c.is_active ? "Đang bật" : "Đã tắt"}
                              </button>
                              <button
                                type="button"
                                onClick={() => setExpandedCode(isExp ? null : c.code)}
                                className="h-8 px-3 rounded-lg bg-azota-pill border border-azota-border text-[11px] font-medium text-azota-text inline-flex items-center gap-1"
                              >
                                <span>GV ({usersList.length})</span>
                                {isExp ? (
                                  <ChevronUp className="w-3.5 h-3.5" />
                                ) : (
                                  <ChevronDown className="w-3.5 h-3.5" />
                                )}
                              </button>
                              <button
                                type="button"
                                onClick={() => void deleteCode(c.code)}
                                className="h-8 w-8 rounded-lg bg-azota-pill hover:bg-rose-500/15 border border-azota-border flex items-center justify-center text-azota-muted hover:text-rose-400"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>

                          {isExp && (
                            <div className="px-5 py-3 border-t border-azota-borderSubtle bg-azota-canvas/60">
                              {usersList.length === 0 ? (
                                <div className="text-xs text-azota-muted">
                                  Chưa có tài khoản giáo viên nào dùng mã này.
                                </div>
                              ) : (
                                <div className="divide-y divide-azota-borderSubtle text-xs">
                                  {usersList.map((u) => (
                                    <div
                                      key={u.id}
                                      className="py-2 flex flex-wrap items-center justify-between gap-2"
                                    >
                                      <div>
                                        <span className="font-semibold text-azota-text">
                                          {u.display_name}
                                        </span>{" "}
                                        <span className="text-azota-muted">({u.email})</span>
                                      </div>
                                      <span className="text-[11px] text-azota-muted">
                                        {new Date(u.created_at).toLocaleString("vi-VN")}
                                      </span>
                                    </div>
                                  ))}
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {tab === "content" && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2.5">
                  <div className="inline-flex rounded-xl bg-azota-card border border-azota-border p-1">
                    {(
                      [
                        { id: "exams", label: "Đề thi" },
                        { id: "assignments", label: "Bài tập" },
                        { id: "classes", label: "Lớp học" },
                      ] as const
                    ).map((ct) => (
                      <button
                        key={ct.id}
                        type="button"
                        onClick={() => setContentType(ct.id)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
                          contentType === ct.id
                            ? "bg-azota-purple"
                            : "text-azota-muted hover:text-azota-text"
                        }`}
                        style={contentType === ct.id ? { color: "#ffffff" } : undefined}
                      >
                        {ct.label}
                      </button>
                    ))}
                  </div>
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      void loadContent();
                    }}
                    className="relative flex-1 max-w-sm"
                  >
                    <Search className="w-4 h-4 text-azota-muted absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      value={contentQuery}
                      onChange={(e) => setContentQuery(e.target.value)}
                      placeholder="Tìm tiêu đề, mã, người tạo..."
                      className="w-full h-9 pl-9 pr-3 rounded-xl bg-azota-card border border-azota-border text-xs text-azota-text"
                    />
                  </form>
                </div>

                <div className="rounded-2xl bg-azota-card border border-azota-border overflow-x-auto">
                  <table className="w-full text-xs min-w-[720px]">
                    <thead className="bg-azota-canvas text-azota-muted border-b border-azota-borderSubtle">
                      <tr>
                        <th className="text-left px-4 py-3">Tiêu đề / Mã</th>
                        <th className="text-left px-3 py-3">Chủ sở hữu</th>
                        <th className="text-center px-3 py-3">
                          {contentType === "exams"
                            ? "Lượt làm"
                            : contentType === "assignments"
                            ? "Bài nộp"
                            : "Học sinh"}
                        </th>
                        {contentType !== "classes" && <th className="text-left px-3 py-3">Trạng thái</th>}
                        <th className="text-right px-4 py-3">Thao tác</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-azota-borderSubtle">
                      {contentItems.length === 0 ? (
                        <tr>
                          <td colSpan={5} className="px-4 py-10 text-center text-azota-muted">
                            Chưa có dữ liệu.
                          </td>
                        </tr>
                      ) : (
                        contentItems.map((it) => (
                          <tr key={it.id} className="hover:bg-azota-cardHover/40">
                            <td className="px-4 py-3">
                              <div className="font-semibold text-azota-text truncate max-w-[280px]">
                                {it.title}
                              </div>
                              <div className="text-[11px] text-azota-muted font-mono">
                                {it.code}
                              </div>
                            </td>
                            <td className="px-3 py-3">
                              <div className="text-azota-text">{it.owner_name || "-"}</div>
                              <div className="text-[10px] text-azota-muted">{it.owner_email || ""}</div>
                            </td>
                            <td className="px-3 py-3 text-center text-azota-text">
                              {it.count_value}
                            </td>
                            {contentType !== "classes" && (
                              <td className="px-3 py-3">
                                <span
                                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                    it.status === "published"
                                      ? "bg-emerald-500/15 text-emerald-400"
                                      : "bg-azota-pill text-azota-muted"
                                  }`}
                                >
                                  {it.status === "published" ? "Xuất bản" : "Nháp"}
                                </span>
                              </td>
                            )}
                            <td className="px-4 py-3 text-right">
                              <div className="inline-flex items-center gap-1.5">
                                {contentType !== "classes" && (
                                  <>
                                    <Link
                                      href={
                                        contentType === "exams"
                                          ? `/exam/${it.code}`
                                          : `/assignment/${it.code}`
                                      }
                                      className="h-7 w-7 rounded-lg bg-azota-pill border border-azota-border text-azota-muted hover:text-azota-text inline-flex items-center justify-center"
                                    >
                                      <ExternalLink className="w-3.5 h-3.5" />
                                    </Link>
                                    <button
                                      type="button"
                                      onClick={() => void handleModerateStatus(it)}
                                      className="h-7 px-2 rounded-lg bg-azota-pill border border-azota-border text-[10px] font-semibold text-azota-text"
                                    >
                                      {it.status === "published" ? "Hạ nháp" : "Duyệt"}
                                    </button>
                                  </>
                                )}
                                <button
                                  type="button"
                                  onClick={() => void handleDeleteContent(it)}
                                  className="h-7 w-7 rounded-lg text-azota-muted hover:text-rose-400 hover:bg-rose-500/10 inline-flex items-center justify-center"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {tab === "system" && (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                {/* Settings & metrics */}
                <div className="rounded-2xl bg-azota-card border border-azota-border p-5 space-y-4">
                  <h2 className="text-sm font-bold text-azota-text">Cấu hình toàn hệ thống</h2>

                  <label className="flex items-center justify-between gap-3 py-2 border-b border-azota-borderSubtle cursor-pointer">
                    <div>
                      <div className="text-xs font-semibold text-azota-text">
                        Cho phép đăng ký tài khoản mới
                      </div>
                      <div className="text-[11px] text-azota-muted">
                        Tắt nếu muốn đóng cổng đăng ký nội bộ.
                      </div>
                    </div>
                    <input
                      type="checkbox"
                      checked={sysSettings.allow_registration}
                      onChange={(e) =>
                        void handleSaveSettings({ allow_registration: e.target.checked })
                      }
                      className="w-4 h-4 accent-purple-600"
                    />
                  </label>

                  <label className="flex items-center justify-between gap-3 py-2 border-b border-azota-borderSubtle cursor-pointer">
                    <div>
                      <div className="text-xs font-semibold text-azota-text">
                        Cho phép tính năng AI (Gemini BYOK)
                      </div>
                      <div className="text-[11px] text-azota-muted">
                        Bật/tắt toàn bộ lệnh gọi AI dùng API key cá nhân của người dùng.
                      </div>
                    </div>
                    <input
                      type="checkbox"
                      checked={sysSettings.ai_enabled}
                      onChange={(e) => void handleSaveSettings({ ai_enabled: e.target.checked })}
                      className="w-4 h-4 accent-purple-600"
                    />
                  </label>

                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-azota-text">
                      Banner thông báo trên đầu trang
                    </label>
                    <input
                      value={sysSettings.announcement_banner}
                      onChange={(e) =>
                        setSysSettings({ ...sysSettings, announcement_banner: e.target.value })
                      }
                      placeholder="Để trống nếu không hiển thị banner..."
                      className="w-full h-9 rounded-xl bg-azota-canvas border border-azota-border px-3 text-xs text-azota-text"
                    />
                    <div className="flex justify-end">
                      <button
                        type="button"
                        disabled={savingSettings}
                        onClick={() =>
                          void handleSaveSettings({
                            announcement_banner: sysSettings.announcement_banner,
                          })
                        }
                        className="h-8 px-4 rounded-lg bg-azota-purple hover:bg-azota-purpleHover text-xs font-semibold disabled:opacity-50"
                        style={{ color: "#ffffff" }}
                      >
                        Lưu banner
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3 pt-3 border-t border-azota-borderSubtle text-xs">
                    <div className="rounded-xl bg-azota-canvas p-3">
                      <div className="text-[10px] text-azota-muted">Dung lượng SQLite</div>
                      <div className="font-bold text-azota-text mt-0.5">
                        {sysMetrics.db_size_kb} KB
                      </div>
                    </div>
                    <div className="rounded-xl bg-azota-canvas p-3">
                      <div className="text-[10px] text-azota-muted">Thư mục Uploads</div>
                      <div className="font-bold text-azota-text mt-0.5">
                        {sysMetrics.uploads_size_mb} MB
                      </div>
                    </div>
                    <div className="rounded-xl bg-azota-canvas p-3">
                      <div className="text-[10px] text-azota-muted">Tổng lượt gọi AI</div>
                      <div className="font-bold text-azota-text mt-0.5">
                        {sysMetrics.total_ai_calls} lượt
                      </div>
                    </div>
                    <div className="rounded-xl bg-azota-canvas p-3">
                      <div className="text-[10px] text-azota-muted">Tổng token AI</div>
                      <div className="font-bold text-azota-text mt-0.5">
                        {sysMetrics.total_ai_tokens.toLocaleString("vi-VN")}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Broadcast notification */}
                <form
                  onSubmit={(e) => void handleBroadcast(e)}
                  className="rounded-2xl bg-azota-card border border-azota-border p-5 space-y-4"
                >
                  <h2 className="text-sm font-bold text-azota-text flex items-center gap-2">
                    <BellRing className="w-4 h-4 text-azota-purple" />
                    <span>Gửi thông báo toàn hệ thống</span>
                  </h2>
                  <div className="space-y-3">
                    <select
                      value={bcTarget}
                      onChange={(e) =>
                        setBcTarget(e.target.value as "all" | "teachers" | "students")
                      }
                      className="w-full h-9 rounded-xl bg-azota-canvas border border-azota-border px-3 text-xs text-azota-text"
                    >
                      <option value="all">Tất cả người dùng</option>
                      <option value="teachers">Chỉ Giáo viên</option>
                      <option value="students">Chỉ Học sinh</option>
                    </select>
                    <input
                      required
                      value={bcTitle}
                      onChange={(e) => setBcTitle(e.target.value)}
                      placeholder="Tiêu đề thông báo..."
                      className="w-full h-9 rounded-xl bg-azota-canvas border border-azota-border px-3 text-xs text-azota-text"
                    />
                    <textarea
                      rows={3}
                      value={bcBody}
                      onChange={(e) => setBcBody(e.target.value)}
                      placeholder="Nội dung chi tiết..."
                      className="w-full rounded-xl bg-azota-canvas border border-azota-border p-3 text-xs text-azota-text"
                    />
                    <input
                      value={bcLink}
                      onChange={(e) => setBcLink(e.target.value)}
                      placeholder="Link đính kèm (tùy chọn, VD: /account?tab=ai)"
                      className="w-full h-9 rounded-xl bg-azota-canvas border border-azota-border px-3 text-xs text-azota-text"
                    />
                    <div className="flex justify-end">
                      <button
                        type="submit"
                        disabled={sendingBc}
                        className="h-9 px-5 rounded-xl bg-azota-purple hover:bg-azota-purpleHover text-xs font-semibold disabled:opacity-50"
                        style={{ color: "#ffffff" }}
                      >
                        {sendingBc ? "Đang gửi..." : "Gửi thông báo"}
                      </button>
                    </div>
                  </div>
                </form>
              </div>
            )}

            {tab === "logs" && (
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-3">
                  <select
                    value={auditFilter}
                    onChange={(e) => setAuditFilter(e.target.value)}
                    className="h-9 px-3 rounded-xl bg-azota-card border border-azota-border text-xs text-azota-text"
                  >
                    <option value="">Tất cả thao tác</option>
                    {Object.entries(ACTION_LABELS).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => void loadLogs()}
                    className="h-9 px-3 rounded-xl bg-azota-pill border border-azota-border text-xs text-azota-text"
                  >
                    Làm mới
                  </button>
                </div>

                <div className="rounded-2xl bg-azota-card border border-azota-border overflow-x-auto">
                  <table className="w-full text-xs min-w-[680px]">
                    <thead className="bg-azota-canvas text-azota-muted border-b border-azota-borderSubtle">
                      <tr>
                        <th className="text-left px-4 py-3">Thời gian</th>
                        <th className="text-left px-3 py-3">Thực hiện</th>
                        <th className="text-left px-3 py-3">Hành động</th>
                        <th className="text-left px-4 py-3">Đối tượng</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-azota-borderSubtle">
                      {auditLogs.length === 0 ? (
                        <tr>
                          <td colSpan={4} className="px-4 py-10 text-center text-azota-muted">
                            Chưa có nhật ký quản trị nào.
                          </td>
                        </tr>
                      ) : (
                        auditLogs.map((l) => (
                          <tr key={l.id} className="hover:bg-azota-cardHover/40">
                            <td className="px-4 py-3 text-azota-muted whitespace-nowrap">
                              {new Date(l.created_at).toLocaleString("vi-VN")}
                            </td>
                            <td className="px-3 py-3 text-azota-text">{l.admin_email || "system"}</td>
                            <td className="px-3 py-3 font-medium text-azota-purple">
                              {ACTION_LABELS[l.action] || l.action}
                            </td>
                            <td className="px-4 py-3 text-azota-text">
                              {l.target_label || l.target_id}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </>
        )}
      </div>

      {/* Ban modal */}
      {banTarget && (
        <div role="presentation"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65  p-4"
          onClick={() => setBanTarget(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl bg-azota-card border border-azota-border p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-azota-text">Cấm tài khoản</h3>
              <button
                type="button"
                onClick={() => setBanTarget(null)}
                className="p-1 text-azota-muted hover:text-azota-text"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-azota-muted">
              Tài khoản: <strong className="text-azota-text">{banTarget.email}</strong>
            </p>
            <div className="space-y-2">
              <label className="text-xs font-medium text-azota-text">Thời gian cấm</label>
              <select
                value={banPreset}
                onChange={(e) => setBanPreset(e.target.value)}
                className="w-full h-10 rounded-xl bg-azota-canvas border border-azota-border px-3 text-xs text-azota-text"
              >
                <option value="1">Tạm khóa 1 giờ</option>
                <option value="24">Tạm khóa 24 giờ</option>
                <option value="168">Tạm khóa 7 ngày</option>
                <option value="720">Tạm khóa 30 ngày</option>
                <option value="PERMANENT">Cấm vĩnh viễn</option>
              </select>
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium text-azota-text">Lý do</label>
              <textarea
                rows={2}
                value={banReason}
                onChange={(e) => setBanReason(e.target.value)}
                placeholder="Nhập lý do cấm..."
                className="w-full rounded-xl bg-azota-canvas border border-azota-border p-2.5 text-xs text-azota-text"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setBanTarget(null)}
                className="h-9 px-4 rounded-xl bg-azota-pill border border-azota-border text-xs text-azota-text"
              >
                Hủy
              </button>
              <button
                type="button"
                disabled={banning}
                onClick={() => void handleBanSubmit()}
                className="h-9 px-4 rounded-xl bg-rose-600 hover:bg-rose-700 text-xs font-semibold disabled:opacity-50"
                style={{ color: "#ffffff" }}
              >
                {banning ? "Đang xử lý..." : "Xác nhận cấm"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Soft-delete to 30-day archive modal */}
      {deleteTarget && (
        <div role="presentation"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65  p-4"
          onClick={() => setDeleteTarget(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl bg-azota-card border border-azota-border p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-azota-text">Chuyển vào lưu trữ 30 ngày</h3>
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="p-1 text-azota-muted hover:text-azota-text"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-azota-muted leading-relaxed">
              Tài khoản <strong className="text-azota-text">{deleteTarget.email}</strong> sẽ bị đăng
              xuất ngay và lưu trong mục <strong>Lưu trữ 30 ngày</strong> trước khi xóa vĩnh viễn.
              Trong 30 ngày bạn vẫn có thể khôi phục nguyên trạng.
            </p>
            <div className="space-y-1">
              <label className="text-xs font-medium text-azota-text">Lý do xóa (tùy chọn)</label>
              <textarea
                rows={2}
                value={deleteReason}
                onChange={(e) => setDeleteReason(e.target.value)}
                placeholder="VD: Tài khoản trùng lặp, người dùng nghỉ dạy..."
                className="w-full rounded-xl bg-azota-canvas border border-azota-border p-2.5 text-xs text-azota-text"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="h-9 px-4 rounded-xl bg-azota-pill border border-azota-border text-xs text-azota-text"
              >
                Hủy
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={() => void handleSoftDelete()}
                className="h-9 px-4 rounded-xl bg-rose-600 hover:bg-rose-700 text-xs font-semibold disabled:opacity-50"
                style={{ color: "#ffffff" }}
              >
                {deleting ? "Đang xử lý..." : "Chuyển vào lưu trữ"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Edit profile & Reset password modal */}
      {editTarget && (
        <div role="presentation"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65  p-4"
          onClick={() => setEditTarget(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl bg-azota-card border border-azota-border p-6 space-y-5 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-azota-text">Quản lý tài khoản</h3>
              <button
                type="button"
                onClick={() => setEditTarget(null)}
                className="p-1 text-azota-muted hover:text-azota-text"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3">
              <div className="text-xs text-azota-muted font-mono">{editTarget.email}</div>
              <div>
                <label className="block text-[11px] text-azota-muted mb-1">Họ và tên</label>
                <input
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="w-full h-9 rounded-xl bg-azota-canvas border border-azota-border px-3 text-xs text-azota-text"
                />
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] text-azota-muted mb-1">Số điện thoại</label>
                  <input
                    value={editPhone}
                    onChange={(e) => setEditPhone(e.target.value)}
                    className="w-full h-9 rounded-xl bg-azota-canvas border border-azota-border px-3 text-xs text-azota-text"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-azota-muted mb-1">Trường học</label>
                  <input
                    value={editSchool}
                    onChange={(e) => setEditSchool(e.target.value)}
                    className="w-full h-9 rounded-xl bg-azota-canvas border border-azota-border px-3 text-xs text-azota-text"
                  />
                </div>
              </div>
              <div className="flex justify-end">
                <button
                  type="button"
                  disabled={savingEdit}
                  onClick={() => void handleSaveProfile()}
                  className="h-8 px-4 rounded-lg bg-azota-purple hover:bg-azota-purpleHover text-xs font-semibold disabled:opacity-50"
                  style={{ color: "#ffffff" }}
                >
                  Lưu hồ sơ
                </button>
              </div>
            </div>

            {!editTarget.is_admin && (
              <div className="pt-4 border-t border-azota-borderSubtle space-y-2.5">
                <div className="text-xs font-semibold text-azota-text">Đặt lại mật khẩu</div>
                <div className="flex gap-2">
                  <input
                    type="password"
                    value={resetPw}
                    onChange={(e) => setResetPw(e.target.value)}
                    placeholder="Mật khẩu mới (>= 6 ký tự)"
                    className="flex-1 h-9 rounded-xl bg-azota-canvas border border-azota-border px-3 text-xs text-azota-text"
                  />
                  <button
                    type="button"
                    disabled={savingEdit || resetPw.length < 6}
                    onClick={() => void handleResetPassword()}
                    className="h-9 px-3 rounded-xl bg-amber-600 hover:bg-amber-700 text-xs font-semibold disabled:opacity-50 shrink-0"
                    style={{ color: "#ffffff" }}
                  >
                    Đặt lại
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </AppShell>
  );
}
