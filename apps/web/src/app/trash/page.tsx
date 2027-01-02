"use client";

import {
  ClipboardList,
  FileText,
  RotateCcw,
  Search,
  Trash2,
  Users,
} from "lucide-react";
import React, { useEffect, useMemo, useState } from "react";
import { AppShell } from "@/components/layout/AppShell";

type TrashKind = "exam" | "assignment" | "classroom";

interface TrashItem {
  id: string;
  kind: TrashKind;
  title: string;
  subtitle: string;
  code?: string;
  deleted_at: string;
  purge_at: string;
  days_left: number;
}

const KIND_META: Record<TrashKind, { label: string; icon: React.ComponentType<{ className?: string }> }> = {
  exam: { label: "Đề thi", icon: FileText },
  assignment: { label: "Bài tập", icon: ClipboardList },
  classroom: { label: "Lớp học", icon: Users },
};

export default function TrashPage() {
  const [items, setItems] = useState<TrashItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [filterKind, setFilterKind] = useState<"all" | TrashKind>("all");
  const [query, setQuery] = useState("");
  const [toast, setToast] = useState<{ kind: "ok" | "err"; text: string } | null>(null);

  const notify = (kind: "ok" | "err", text: string) => {
    setToast({ kind, text });
    setTimeout(() => setToast(null), 2800);
  };

  const loadTrash = () => {
    setLoading(true);
    fetch("/api/trash", { cache: "no-store" })
      .then(async (r) => {
        const d = await r.json();
        if (!r.ok) throw new Error(d.error || "Không tải được thùng rác.");
        setItems(Array.isArray(d.items) ? d.items : []);
      })
      .catch((e) => notify("err", e.message))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadTrash();
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter((it) => {
      if (filterKind !== "all" && it.kind !== filterKind) return false;
      if (!q) return true;
      return (
        it.title.toLowerCase().includes(q) ||
        it.subtitle.toLowerCase().includes(q) ||
        (it.code || "").toLowerCase().includes(q)
      );
    });
  }, [items, filterKind, query]);

  const counts = useMemo(
    () => ({
      all: items.length,
      exam: items.filter((i) => i.kind === "exam").length,
      assignment: items.filter((i) => i.kind === "assignment").length,
      classroom: items.filter((i) => i.kind === "classroom").length,
    }),
    [items]
  );

  const handleAction = async (
    action: "restore" | "permanent_delete",
    item: TrashItem
  ) => {
    if (action === "permanent_delete") {
      const ok = window.confirm(
        `Xóa vĩnh viễn "${item.title}"? Dữ liệu và tệp đính kèm không thể khôi phục.`
      );
      if (!ok) return;
    }
    setBusyId(`${item.kind}:${item.id}`);
    try {
      const res = await fetch("/api/trash", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, kind: item.kind, id: item.id }),
      });
      const data = await res.json();
      if (!res.ok) {
        notify("err", data.error || "Thao tác thất bại.");
        return;
      }
      setItems((prev) => prev.filter((x) => !(x.kind === item.kind && x.id === item.id)));
      notify(
        "ok",
        action === "restore" ? `Đã khôi phục "${item.title}".` : `Đã xóa vĩnh viễn "${item.title}".`
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleEmptyTrash = async () => {
    const label = filterKind === "all" ? "tất cả mục" : KIND_META[filterKind].label.toLowerCase();
    const ok = window.confirm(
      `Dọn sạch ${label} trong thùng rác? Hành động này không thể hoàn tác.`
    );
    if (!ok) return;
    setBusyId("empty");
    try {
      const res = await fetch("/api/trash", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "empty",
          kind: filterKind === "all" ? undefined : filterKind,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        notify("err", data.error || "Không dọn được thùng rác.");
        return;
      }
      loadTrash();
      notify("ok", `Đã xóa vĩnh viễn ${data.removed || 0} mục.`);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <AppShell backHref="/" backLabel="Trang chủ">
      <div className="max-w-5xl mx-auto px-3.5 sm:px-6 py-5 sm:py-7 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold text-azota-text">Thùng rác (lưu giữ 30 ngày)</h1>
            <p className="text-xs text-azota-muted mt-1">
              Đề thi, bài tập và lớp học đã xóa sẽ tự động dọn vĩnh viễn sau 30 ngày để tiết kiệm dung lượng.
            </p>
          </div>
          <button
            type="button"
            disabled={busyId !== null || filtered.length === 0}
            onClick={() => void handleEmptyTrash()}
            className="h-9 px-4 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/30 text-xs font-semibold text-rose-700 dark:text-rose-300 inline-flex items-center gap-1.5 disabled:opacity-45"
          >
            <Trash2 className="w-4 h-4" />
            <span>Dọn sạch thùng rác</span>
          </button>
        </div>

        {toast && (
          <div
            className={`rounded-xl px-4 py-2.5 text-xs border ${
              toast.kind === "err"
                ? "bg-rose-500/15 border-rose-500/30 text-rose-700 dark:text-rose-200"
                : "bg-emerald-500/15 border-emerald-500/30 text-emerald-700 dark:text-emerald-200"
            }`}
          >
            {toast.text}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex flex-wrap rounded-xl bg-azota-card border border-azota-border p-1 gap-0.5">
            {(
              [
                { id: "all" as const, label: `Tất cả (${counts.all})` },
                { id: "exam" as const, label: `Đề thi (${counts.exam})` },
                { id: "assignment" as const, label: `Bài tập (${counts.assignment})` },
                { id: "classroom" as const, label: `Lớp học (${counts.classroom})` },
              ]
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setFilterKind(t.id)}
                className={`h-8 px-3 rounded-lg text-xs font-semibold transition ${
                  filterKind === t.id
                    ? "bg-azota-blue text-white"
                    : "text-azota-muted hover:text-azota-text"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div className="relative flex-1 min-w-[200px] max-w-xs">
            <Search className="w-4 h-4 text-azota-muted absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              aria-label="Tìm mục trong thùng rác"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Tìm theo tên hoặc mã..."
              className="w-full h-9 rounded-xl bg-azota-card border border-azota-border pl-9 pr-3 text-xs text-azota-text placeholder:text-azota-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-azota-blue"
            />
          </div>
        </div>

        {loading ? (
          <div className="rounded-2xl bg-azota-card border border-azota-border p-10 text-center text-sm text-azota-muted">
            Đang tải thùng rác...
          </div>
        ) : filtered.length === 0 ? (
          <div className="rounded-2xl bg-azota-card border border-azota-border p-12 text-center space-y-2">
            <Trash2 className="w-8 h-8 mx-auto text-azota-muted/60" />
            <p className="text-sm font-medium text-azota-text">Thùng rác đang trống</p>
            <p className="text-xs text-azota-muted">
              Các đề thi, bài tập hoặc lớp học bạn xóa sẽ nằm tạm ở đây trong 30 ngày.
            </p>
          </div>
        ) : (
          <div className="rounded-2xl bg-azota-card border border-azota-border divide-y divide-azota-borderSubtle overflow-hidden">
            {filtered.map((item) => {
              const meta = KIND_META[item.kind];
              const Icon = meta.icon;
              const isBusy = busyId === `${item.kind}:${item.id}`;
              return (
                <div
                  key={`${item.kind}:${item.id}`}
                  className="p-4 flex flex-wrap items-center justify-between gap-3"
                >
                  <div className="flex items-start gap-3 min-w-0 flex-1">
                    <div className="w-9 h-9 rounded-lg bg-azota-pill border border-azota-borderSubtle flex items-center justify-center text-azota-muted shrink-0">
                      <Icon className="w-4 h-4" />
                    </div>
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-semibold text-azota-text truncate">
                          {item.title}
                        </span>
                        <span className="px-2 py-0.5 rounded bg-azota-canvas border border-azota-borderSubtle text-[11px] font-medium text-azota-muted">
                          {meta.label}
                        </span>
                        {item.code && (
                          <span className="font-mono text-[11px] text-azota-muted">{item.code}</span>
                        )}
                      </div>
                      <div className="text-xs text-azota-muted">
                        {item.subtitle} - Xóa lúc {new Date(item.deleted_at).toLocaleString("vi-VN")} -{" "}
                        <span
                          className={
                            item.days_left <= 5
                              ? "font-semibold text-rose-600 dark:text-rose-300"
                              : "font-medium"
                          }
                        >
                          Còn {item.days_left} ngày
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleAction("restore", item)}
                      className="h-9 px-3 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/30 text-xs font-semibold text-emerald-700 dark:text-emerald-300 inline-flex items-center gap-1.5 disabled:opacity-50"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Khôi phục</span>
                    </button>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleAction("permanent_delete", item)}
                      className="h-9 px-3 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/30 text-xs font-semibold text-rose-700 dark:text-rose-300 inline-flex items-center gap-1.5 disabled:opacity-50"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Xóa vĩnh viễn</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </AppShell>
  );
}
