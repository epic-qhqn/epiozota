"use client";

import {
  Award,
  Bell,
  CheckCheck,
  ClipboardList,
  FileText,
  Trash2,
  Users,
} from "lucide-react";
import { useRouter } from "next/navigation";
import React, { useCallback, useEffect, useState } from "react";
import type { NotificationDTO, UserDTO } from "@/lib/types";

function formatRelativeVi(iso: string): string {
  const ms = new Date(iso).getTime();
  if (!Number.isFinite(ms)) return "";
  const diffSec = Math.max(0, Math.floor((Date.now() - ms) / 1000));
  if (diffSec < 60) return "Vừa xong";
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins} phút trước`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs} giờ trước`;
  const days = Math.floor(hrs / 24);
  return `${days} ngày trước`;
}

function NotificationIcon({ type }: { type: NotificationDTO["type"] }) {
  if (type === "exam") return <FileText className="w-4 h-4 text-blue-400 shrink-0" />;
  if (type === "grade") return <Award className="w-4 h-4 text-emerald-400 shrink-0" />;
  if (type === "assignment") return <ClipboardList className="w-4 h-4 text-amber-400 shrink-0" />;
  if (type === "class") return <Users className="w-4 h-4 text-purple-400 shrink-0" />;
  return <Bell className="w-4 h-4 text-azota-muted shrink-0" />;
}

export function NotificationBell({ user }: { user: UserDTO | null }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<NotificationDTO[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);

  const loadNotifications = useCallback(async () => {
    if (!user) {
      setItems([]);
      setUnreadCount(0);
      return;
    }
    try {
      const res = await fetch("/api/notifications");
      if (!res.ok) return;
      const data = await res.json();
      setItems(Array.isArray(data.notifications) ? data.notifications : []);
      setUnreadCount(Number(data.unread_count || 0));
    } catch {
      // Ignore transient network errors
    }
  }, [user]);

  useEffect(() => {
    void loadNotifications();
    if (!user) return;
    const t = setInterval(() => {
      if (document.visibilityState === "visible") {
        void loadNotifications();
      }
    }, 60_000);
    return () => clearInterval(t);
  }, [user, loadNotifications]);

  const handleToggle = () => {
    setOpen((prev) => {
      const next = !prev;
      if (next && user) void loadNotifications();
      return next;
    });
  };

  const handleMarkAllRead = async () => {
    if (!user || unreadCount === 0) return;
    try {
      const res = await fetch("/api/notifications", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "mark_all_read" }),
      });
      if (res.ok) {
        setItems((prev) => prev.map((it) => ({ ...it, is_read: true })));
        setUnreadCount(0);
      }
    } catch {}
  };

  const handleClearRead = async () => {
    if (!user) return;
    try {
      const res = await fetch("/api/notifications?readOnly=1", { method: "DELETE" });
      if (res.ok) {
        setItems((prev) => prev.filter((it) => !it.is_read));
      }
    } catch {}
  };

  const handleClickItem = async (item: NotificationDTO) => {
    if (!item.is_read && user) {
      setItems((prev) =>
        prev.map((x) => (x.id === item.id ? { ...x, is_read: true } : x))
      );
      setUnreadCount((c) => Math.max(0, c - 1));
      fetch("/api/notifications", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "mark_read", id: item.id }),
      }).catch(() => {});
    }
    setOpen(false);
    if (item.link) {
      router.push(item.link);
    }
  };

  return (
    <div className="relative">
      <button
        type="button"
        onClick={handleToggle}
        className="relative p-2 rounded-lg text-azota-muted hover:text-azota-text hover:bg-white/5 transition"
        title="Thông báo"
      >
        <Bell className="w-[18px] h-[18px]" />
        {unreadCount > 0 && (
          <span className="absolute top-0.5 right-0.5 min-w-[16px] h-4 px-1 rounded-full bg-rose-500 text-azota-text text-[10px] font-bold flex items-center justify-center leading-none">
            {unreadCount > 99 ? "99+" : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <>
          <div role="presentation" className="fixed inset-0 z-40" onClick={() => setOpen(false)} />
          <div className="absolute right-0 mt-2 w-80 sm:w-96 rounded-2xl bg-azota-card border border-azota-border shadow-2xl z-50 overflow-hidden">
            <div className="px-4 py-3 border-b border-azota-borderSubtle flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-bold text-azota-text">Thông báo</h3>
                {unreadCount > 0 && (
                  <span className="px-1.5 py-0.5 rounded-full bg-rose-500/15 text-rose-400 text-[10px] font-semibold">
                    {unreadCount} mới
                  </span>
                )}
              </div>
              {user && (
                <div className="flex items-center gap-2 text-[11px]">
                  <button
                    type="button"
                    onClick={handleMarkAllRead}
                    disabled={unreadCount === 0}
                    className="inline-flex items-center gap-1 text-blue-400 hover:underline disabled:opacity-40"
                    title="Đánh dấu đã đọc tất cả"
                  >
                    <CheckCheck className="w-3.5 h-3.5" />
                    <span>Đã đọc</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleClearRead}
                    className="inline-flex items-center gap-1 text-azota-muted hover:text-rose-400"
                    title="Xóa thông báo đã đọc"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>

            <div className="max-h-96 overflow-y-auto divide-y divide-azota-borderSubtle">
              {!user ? (
                <div className="p-6 text-center text-xs text-azota-muted">
                  Vui lòng đăng nhập để xem thông báo.
                </div>
              ) : items.length === 0 ? (
                <div className="p-8 text-center text-xs text-azota-muted">
                  Chưa có thông báo nào.
                </div>
              ) : (
                items.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => void handleClickItem(item)}
                    className={`w-full text-left px-4 py-3 flex items-start gap-3 transition hover:bg-azota-cardHover ${
                      item.is_read ? "opacity-75" : "bg-blue-500/[0.06]"
                    }`}
                  >
                    <div className="mt-0.5 w-8 h-8 rounded-xl bg-azota-canvas border border-azota-borderSubtle flex items-center justify-center shrink-0">
                      <NotificationIcon type={item.type} />
                    </div>
                    <div className="flex-1 min-w-0 space-y-0.5">
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-xs font-semibold text-azota-text leading-snug">
                          {item.title}
                        </p>
                        {!item.is_read && (
                          <span className="mt-1 w-2 h-2 rounded-full bg-blue-500 shrink-0" />
                        )}
                      </div>
                      {item.body && (
                        <p className="text-[11px] text-azota-muted line-clamp-2">{item.body}</p>
                      )}
                      <p className="text-[10px] text-azota-muted">
                        {formatRelativeVi(item.created_at)}
                      </p>
                    </div>
                  </button>
                ))
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
