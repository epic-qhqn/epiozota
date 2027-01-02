"use client";

import {
  Ban,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  KeyRound,
  Plus,
  Search,
  Shield,
  ShieldCheck,
  Trash2,
  Unlock,
  Users,
  X,
} from "lucide-react";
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
  exam_count: number;
  assignment_count: number;
  created_at: string;
}

interface AdminStats {
  total: number;
  teachers: number;
  students: number;
  banned: number;
  active_codes: number;
}

export default function AdminDashboardPage() {
  const [tab, setTab] = useState<"codes" | "users">("codes");
  const [codes, setCodes] = useState<TeacherInviteCodeDTO[]>([]);
  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [stats, setStats] = useState<AdminStats>({
    total: 0,
    teachers: 0,
    students: 0,
    banned: 0,
    active_codes: 0,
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

  // User filters & ban modal
  const [query, setQuery] = useState("");
  const [roleFilter, setRoleFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [banTarget, setBanTarget] = useState<AdminUserRow | null>(null);
  const [banPreset, setBanPreset] = useState<string>("24");
  const [banReason, setBanReason] = useState("");
  const [banning, setBanning] = useState(false);

  const loadAll = async () => {
    setLoading(true);
    setError("");
    try {
      const qs = new URLSearchParams({
        q: query,
        role: roleFilter,
        status: statusFilter,
      }).toString();
      const [cRes, uRes] = await Promise.all([
        fetch("/api/admin/invite-codes"),
        fetch(`/api/admin/users?${qs}`),
      ]);
      const cData = await cRes.json();
      const uData = await uRes.json();
      if (!cRes.ok || !uRes.ok) {
        setError(cData.error || uData.error || "Chỉ quản trị viên mới truy cập được trang này.");
        return;
      }
      setCodes(cData.invite_codes || []);
      setUsers(uData.users || []);
      if (uData.stats) setStats(uData.stats);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadAll();
  }, [roleFilter, statusFilter]);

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
      void loadAll();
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
      void loadAll();
    }
  };

  const deleteCode = async (code: string) => {
    if (!confirm(`Xóa mã mời "${code}"?`)) return;
    const res = await fetch(`/api/admin/invite-codes?code=${encodeURIComponent(code)}`, {
      method: "DELETE",
    });
    if (res.ok) {
      toast.success(`Đã xóa mã ${code}`);
      void loadAll();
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
      void loadAll();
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
      void loadAll();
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
      void loadAll();
    }
  };

  const handleDeleteUser = async (u: AdminUserRow) => {
    if (!confirm(`Xóa vĩnh viễn tài khoản "${u.email}" và toàn bộ dữ liệu liên quan?`)) return;
    const res = await fetch(`/api/admin/users?id=${encodeURIComponent(u.id)}`, {
      method: "DELETE",
    });
    if (res.ok) {
      toast.success(`Đã xóa tài khoản ${u.email}`);
      void loadAll();
    }
  };

  return (
    <AppShell backHref="/" backLabel="Trang chủ">
      <div className="max-w-6xl mx-auto px-4 sm:px-3.5 sm:px-6 py-5 sm:py-7 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-azota-purple/15 text-azota-purple flex items-center justify-center">
              <Shield className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-azota-text">Quản trị hệ thống</h1>
              <p className="text-xs text-azota-muted">
                Quản lý mã mời giáo viên, giới hạn số lượt và kiểm soát tài khoản.
              </p>
            </div>
          </div>

          <div className="inline-flex rounded-xl bg-azota-card border border-azota-border p-1">
            <button
              type="button"
              onClick={() => setTab("codes")}
              className={`px-4 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 ${
                tab === "codes" ? "bg-azota-purple" : "text-azota-muted hover:text-azota-text"
              }`}
              style={tab === "codes" ? { color: "#ffffff" } : undefined}
            >
              <KeyRound className="w-3.5 h-3.5" /> Mã mời giáo viên
            </button>
            <button
              type="button"
              onClick={() => setTab("users")}
              className={`px-4 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 ${
                tab === "users" ? "bg-azota-purple" : "text-azota-muted hover:text-azota-text"
              }`}
              style={tab === "users" ? { color: "#ffffff" } : undefined}
            >
              <Users className="w-3.5 h-3.5" /> Tài khoản
            </button>
          </div>
        </div>

        {error ? (
          <div className="rounded-2xl bg-rose-500/15 border border-rose-500/30 p-8 text-center text-sm text-rose-400">
            {error}
          </div>
        ) : (
          <>
            <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
              {[
                { label: "Tổng tài khoản", value: stats.total, color: "text-azota-text" },
                { label: "Giáo viên", value: stats.teachers, color: "text-azota-purple" },
                { label: "Học sinh", value: stats.students, color: "text-blue-400" },
                { label: "Đang bị cấm", value: stats.banned, color: "text-rose-400" },
                { label: "Mã đang bật", value: stats.active_codes, color: "text-emerald-400" },
              ].map((s) => (
                <div
                  key={s.label}
                  className="rounded-2xl bg-azota-card border border-azota-border p-4"
                >
                  <div className="text-[11px] text-azota-muted">{s.label}</div>
                  <div className={`text-2xl font-bold mt-1 ${s.color}`}>{s.value}</div>
                </div>
              ))}
            </div>

            {tab === "codes" ? (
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
                  <p className="text-[11px] text-azota-muted">
                    Nhập 0 ở ô số lượt nếu không muốn giới hạn số tài khoản giáo viên sử dụng mã.
                  </p>
                </form>

                {loading ? (
                  <div className="text-center text-sm text-azota-muted py-10">Đang tải...</div>
                ) : (
                  <div className="space-y-3">
                    {codes.map((c) => {
                      const isExp = expandedCode === c.code;
                      const usedCount = c.used_count || 0;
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
                                    {usedCount} / {c.max_uses === 0 ? "∞" : c.max_uses}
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
            ) : (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center gap-2.5">
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      void loadAll();
                    }}
                    className="relative flex-1 min-w-[220px]"
                  >
                    <Search className="w-4 h-4 text-azota-muted absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                      placeholder="Tìm email, tên, mã mời..."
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
                  <table className="w-full text-xs min-w-[760px]">
                    <thead className="bg-azota-canvas text-azota-muted border-b border-azota-borderSubtle">
                      <tr>
                        <th className="text-left px-4 py-3">Tài khoản</th>
                        <th className="text-left px-3 py-3">Vai trò</th>
                        <th className="text-left px-3 py-3">Mã mời</th>
                        <th className="text-center px-3 py-3">Đề / BT</th>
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
                          <td className="px-3 py-3 font-mono text-[11px] text-azota-muted">
                            {u.used_invite_code || "-"}
                          </td>
                          <td className="px-3 py-3 text-center text-azota-text">
                            {u.exam_count} / {u.assignment_count}
                          </td>
                          <td className="px-3 py-3">
                            {u.is_banned ? (
                              <div className="space-y-0.5">
                                <span className="px-2 py-0.5 rounded-full bg-rose-500/15 text-rose-400 text-[10px] font-bold">
                                  {u.is_permanent_ban
                                    ? "Cấm vĩnh viễn"
                                    : `Cấm đến ${new Date(u.banned_until!).toLocaleString("vi-VN")}`}
                                </span>
                                {u.ban_reason && (
                                  <div className="text-[10px] text-azota-muted">{u.ban_reason}</div>
                                )}
                              </div>
                            ) : (
                              <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-400 text-[10px] font-bold">
                                Hoạt động
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-3 text-right">
                            {!u.is_admin && (
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => void handleToggleTeacher(u)}
                                  className="h-7 px-2 rounded-lg bg-azota-pill border border-azota-border text-[10px] font-semibold text-azota-text"
                                >
                                  {u.can_teach ? "Hạ HS" : "Bật GV"}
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
                                  onClick={() => void handleDeleteUser(u)}
                                  className="h-7 w-7 rounded-lg text-azota-muted hover:text-rose-400 hover:bg-rose-500/10 inline-flex items-center justify-center"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </>
        )}
      </div>

      {banTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-sm p-4"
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
    </AppShell>
  );
}
