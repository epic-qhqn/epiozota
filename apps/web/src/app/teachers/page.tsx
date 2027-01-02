"use client";

import {
  Check,
  Copy,
  ExternalLink,
  LogOut,
  Plus,
  Share2,
  Trash2,
  Users,
  X,
} from "lucide-react";
import Link from "next/link";
import React, { useEffect, useState } from "react";
import { toast } from "sonner";
import { AppShell } from "@/components/layout/AppShell";
import type { TeacherGroupDTO } from "@/lib/types";

export default function TeachersPage() {
  const [groups, setGroups] = useState<TeacherGroupDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const [showCreate, setShowCreate] = useState(false);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");

  const [showJoin, setShowJoin] = useState(false);
  const [joinCode, setJoinCode] = useState("");

  const [shareGroup, setShareGroup] = useState<TeacherGroupDTO | null>(null);
  const [shareType, setShareType] = useState<"exam" | "bank">("exam");
  const [shareItemId, setShareItemId] = useState("");
  const [myExams, setMyExams] = useState<{ id: string; title: string }[]>([]);
  const [myBanks, setMyBanks] = useState<{ id: string; name: string }[]>([]);

  const loadGroups = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/teacher-groups");
      const data = await res.json();
      setGroups(data.groups || []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadGroups();
  }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    const res = await fetch("/api/teacher-groups", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: name.trim(), description: description.trim() }),
    });
    const data = await res.json();
    if (!res.ok) {
      toast.error(data.error || "Không tạo được nhóm.");
      if (res.status === 401) window.dispatchEvent(new Event("epiozota:open-auth"));
      return;
    }
    toast.success("Đã tạo nhóm giáo viên mới.");
    setShowCreate(false);
    setName("");
    setDescription("");
    void loadGroups();
  };

  const handleJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!joinCode.trim()) return;
    const res = await fetch("/api/teacher-groups/join", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code: joinCode.trim() }),
    });
    const data = await res.json();
    if (!res.ok) {
      toast.error(data.error || "Không tham gia được nhóm.");
      return;
    }
    toast.success(`Đã tham gia nhóm "${data.group.name}"`);
    setShowJoin(false);
    setJoinCode("");
    void loadGroups();
  };

  const openShareModal = (g: TeacherGroupDTO) => {
    setShareGroup(g);
    setShareType("exam");
    setShareItemId("");
    fetch("/api/exams?scope=mine")
      .then((r) => r.json())
      .then((d) => setMyExams(d.exams || []))
      .catch(() => {});
    fetch("/api/banks")
      .then((r) => r.json())
      .then((d) => setMyBanks(d.banks || []))
      .catch(() => {});
  };

  const handleShare = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!shareGroup || !shareItemId) return;
    const res = await fetch(`/api/teacher-groups/${shareGroup.id}/items`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ item_type: shareType, item_id: shareItemId }),
    });
    const data = await res.json();
    if (!res.ok) {
      toast.error(data.error || "Không chia sẻ được.");
      return;
    }
    toast.success("Đã chia sẻ vào nhóm!");
    setShareGroup(null);
    void loadGroups();
  };

  const handleLeaveOrDelete = async (g: TeacherGroupDTO) => {
    const msg =
      g.my_role === "owner"
        ? `Xóa nhóm "${g.name}"?`
        : `Rời khỏi nhóm "${g.name}"?`;
    if (!confirm(msg)) return;
    const res = await fetch(`/api/teacher-groups?id=${encodeURIComponent(g.id)}`, {
      method: "DELETE",
    });
    if (res.ok) {
      toast.success(g.my_role === "owner" ? "Đã xóa nhóm." : "Đã rời nhóm.");
      void loadGroups();
    }
  };

  const handleRemoveItem = async (groupId: string, itemId: string) => {
    const res = await fetch(
      `/api/teacher-groups/${groupId}/items?itemId=${encodeURIComponent(itemId)}`,
      { method: "DELETE" }
    );
    if (res.ok) {
      toast.success("Đã gỡ tài nguyên.");
      void loadGroups();
    }
  };

  return (
    <AppShell backHref="/" backLabel="Quay lại">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-7 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold text-azota-text">Nhóm &amp; Thành viên</h1>
            <p className="text-xs text-azota-muted mt-0.5">
              Tổ chức tổ bộ môn, mời đồng nghiệp và chia sẻ đề thi hoặc ngân hàng câu hỏi dùng chung.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowJoin(true)}
              className="h-9 px-3.5 rounded-xl bg-azota-card border border-azota-border text-xs font-semibold text-azota-text hover:bg-azota-cardHover"
            >
              Tham gia bằng mã
            </button>
            <button
              type="button"
              onClick={() => setShowCreate(true)}
              className="h-9 px-4 rounded-xl bg-azota-purple hover:bg-azota-purpleHover text-xs font-semibold inline-flex items-center gap-1.5 shadow-glowPurple"
              style={{ color: "#ffffff" }}
            >
              <Plus className="w-4 h-4" /> Tạo nhóm
            </button>
          </div>
        </div>

        {loading ? (
          <div className="text-center text-sm text-azota-muted py-12">Đang tải...</div>
        ) : groups.length === 0 ? (
          <div className="rounded-2xl bg-azota-card border border-azota-border p-14 text-center space-y-4 shadow-card">
            <div className="w-16 h-16 rounded-full bg-azota-purple/15 border border-dashed border-azota-purple/40 text-azota-purple flex items-center justify-center mx-auto">
              <Users className="w-9 h-9" />
            </div>
            <div className="space-y-1">
              <div className="text-base font-semibold text-azota-text">Chưa có nhóm nào</div>
              <p className="text-xs text-azota-muted max-w-md mx-auto">
                Tạo nhóm giáo viên mới hoặc nhập mã mời để tham gia tổ bộ môn và chia sẻ đề thi.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowCreate(true)}
              className="h-10 px-5 rounded-xl bg-azota-purple hover:bg-azota-purpleHover text-sm font-semibold inline-flex items-center gap-1.5"
              style={{ color: "#ffffff" }}
            >
              <Plus className="w-4 h-4" /> Tạo nhóm đầu tiên
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            {groups.map((g) => (
              <div
                key={g.id}
                className="rounded-2xl bg-azota-card border border-azota-border p-5 space-y-4 shadow-card"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1">
                    <h2 className="text-base font-bold text-azota-text">{g.name}</h2>
                    {g.description && (
                      <p className="text-xs text-azota-muted">{g.description}</p>
                    )}
                    <div className="flex flex-wrap items-center gap-3 text-[11px] text-azota-muted">
                      <span>{g.member_count} thành viên</span>
                      <span>·</span>
                      <span>{g.item_count} tài nguyên chia sẻ</span>
                      <span>·</span>
                      <span className="inline-flex items-center gap-1">
                        Mã nhóm:
                        <strong className="font-mono text-azota-purple">{g.join_code}</strong>
                        <button
                          type="button"
                          onClick={() => {
                            navigator.clipboard.writeText(g.join_code);
                            setCopiedId(g.id);
                            toast.success(`Đã sao chép mã ${g.join_code}`);
                            setTimeout(() => setCopiedId(null), 1500);
                          }}
                          className="p-0.5 text-azota-muted hover:text-azota-text"
                        >
                          {copiedId === g.id ? (
                            <Check className="w-3 h-3 text-emerald-400" />
                          ) : (
                            <Copy className="w-3 h-3" />
                          )}
                        </button>
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => openShareModal(g)}
                      className="h-8 px-3 rounded-lg bg-azota-purple hover:bg-azota-purpleHover text-xs font-semibold inline-flex items-center gap-1"
                      style={{ color: "#ffffff" }}
                    >
                      <Share2 className="w-3.5 h-3.5" /> Chia sẻ
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleLeaveOrDelete(g)}
                      title={g.my_role === "owner" ? "Xóa nhóm" : "Rời nhóm"}
                      className="h-8 w-8 rounded-lg bg-azota-pill border border-azota-border text-azota-muted hover:text-rose-400 flex items-center justify-center"
                    >
                      {g.my_role === "owner" ? (
                        <Trash2 className="w-3.5 h-3.5" />
                      ) : (
                        <LogOut className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>
                </div>

                {g.items && g.items.length > 0 && (
                  <div className="space-y-2 pt-3 border-t border-azota-borderSubtle">
                    <div className="text-xs font-bold text-azota-muted">Tài nguyên đã chia sẻ</div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {g.items.map((it) => (
                        <div
                          key={it.id}
                          className="rounded-xl bg-azota-canvas border border-azota-borderSubtle px-3 py-2.5 flex items-center justify-between gap-2 text-xs"
                        >
                          <div className="min-w-0">
                            <div className="font-semibold text-azota-text truncate">{it.title}</div>
                            <div className="text-[10px] text-azota-muted">
                              {it.item_type === "exam" ? "Đề thi" : "Ngân hàng"} · bởi{" "}
                              {it.shared_by_name}
                            </div>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            {it.item_type === "exam" && it.code && (
                              <Link
                                href={`/exam/${encodeURIComponent(it.code)}`}
                                className="p-1 text-azota-purple hover:underline"
                                title="Mở đề"
                              >
                                <ExternalLink className="w-3.5 h-3.5" />
                              </Link>
                            )}
                            <button
                              type="button"
                              onClick={() => void handleRemoveItem(g.id, it.id)}
                              className="p-1 text-azota-muted hover:text-rose-400"
                              title="Gỡ"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {g.members && g.members.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-2 border-t border-azota-borderSubtle">
                    {g.members.map((m) => (
                      <span
                        key={m.user_id}
                        className="px-2.5 py-1 rounded-full bg-azota-pill border border-azota-borderSubtle text-[11px] text-azota-text"
                      >
                        {m.display_name}
                        {m.role === "owner" ? " (Trưởng nhóm)" : ""}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {showCreate && (
        <div role="presentation"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65  p-4"
          onClick={() => setShowCreate(false)}
        >
          <form
            onSubmit={(e) => void handleCreate(e)}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl bg-azota-card border border-azota-border p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-azota-text">Tạo nhóm giáo viên</h3>
              <button type="button" onClick={() => setShowCreate(false)} className="text-azota-muted">
                <X className="w-4 h-4" />
              </button>
            </div>
            <input
              required
              autoFocus
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Tên nhóm (VD: Tổ Toán THPT)..."
              className="w-full h-10 rounded-xl bg-azota-canvas border border-azota-border px-3 text-sm text-azota-text"
            />
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Mô tả nhóm..."
              className="w-full rounded-xl bg-azota-canvas border border-azota-border p-3 text-xs text-azota-text"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowCreate(false)}
                className="h-9 px-4 rounded-xl bg-azota-pill text-xs text-azota-text"
              >
                Hủy
              </button>
              <button
                type="submit"
                className="h-9 px-5 rounded-xl bg-azota-purple text-xs font-semibold"
                style={{ color: "#ffffff" }}
              >
                Tạo nhóm
              </button>
            </div>
          </form>
        </div>
      )}

      {showJoin && (
        <div role="presentation"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65  p-4"
          onClick={() => setShowJoin(false)}
        >
          <form
            onSubmit={(e) => void handleJoin(e)}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-2xl bg-azota-card border border-azota-border p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-azota-text">Tham gia nhóm giáo viên</h3>
              <button type="button" onClick={() => setShowJoin(false)} className="text-azota-muted">
                <X className="w-4 h-4" />
              </button>
            </div>
            <input
              required
              autoFocus
              value={joinCode}
              onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
              placeholder="Nhập mã nhóm (6 ký tự)..."
              className="w-full h-10 rounded-xl bg-azota-canvas border border-azota-border px-3 text-sm font-mono uppercase text-azota-text"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowJoin(false)}
                className="h-9 px-4 rounded-xl bg-azota-pill text-xs text-azota-text"
              >
                Hủy
              </button>
              <button
                type="submit"
                className="h-9 px-5 rounded-xl bg-azota-purple text-xs font-semibold"
                style={{ color: "#ffffff" }}
              >
                Tham gia
              </button>
            </div>
          </form>
        </div>
      )}

      {shareGroup && (
        <div role="presentation"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65  p-4"
          onClick={() => setShareGroup(null)}
        >
          <form
            onSubmit={(e) => void handleShare(e)}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl bg-azota-card border border-azota-border p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-azota-text">
                Chia sẻ vào {shareGroup.name}
              </h3>
              <button type="button" onClick={() => setShareGroup(null)} className="text-azota-muted">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-azota-canvas border border-azota-border">
              <button
                type="button"
                onClick={() => {
                  setShareType("exam");
                  setShareItemId("");
                }}
                className={`h-8 rounded-lg text-xs font-semibold ${
                  shareType === "exam" ? "bg-azota-purple" : "text-azota-muted"
                }`}
                style={shareType === "exam" ? { color: "#ffffff" } : undefined}
              >
                Đề thi
              </button>
              <button
                type="button"
                onClick={() => {
                  setShareType("bank");
                  setShareItemId("");
                }}
                className={`h-8 rounded-lg text-xs font-semibold ${
                  shareType === "bank" ? "bg-azota-purple" : "text-azota-muted"
                }`}
                style={shareType === "bank" ? { color: "#ffffff" } : undefined}
              >
                Ngân hàng câu hỏi
              </button>
            </div>
            <select
              required
              value={shareItemId}
              onChange={(e) => setShareItemId(e.target.value)}
              className="w-full h-10 rounded-xl bg-azota-canvas border border-azota-border px-3 text-xs text-azota-text"
            >
              <option value="">-- Chọn mục cần chia sẻ --</option>
              {shareType === "exam"
                ? myExams.map((ex) => (
                    <option key={ex.id} value={ex.id}>
                      {ex.title}
                    </option>
                  ))
                : myBanks.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
            </select>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShareGroup(null)}
                className="h-9 px-4 rounded-xl bg-azota-pill text-xs text-azota-text"
              >
                Hủy
              </button>
              <button
                type="submit"
                className="h-9 px-5 rounded-xl bg-azota-purple text-xs font-semibold"
                style={{ color: "#ffffff" }}
              >
                Chia sẻ
              </button>
            </div>
          </form>
        </div>
      )}
    </AppShell>
  );
}
