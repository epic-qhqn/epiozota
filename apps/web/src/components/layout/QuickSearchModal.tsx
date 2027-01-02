"use client";

import { Clock, Search, X } from "lucide-react";
import { useRouter } from "next/navigation";
import React, { useEffect, useMemo, useState } from "react";

type SearchTab = "teacher" | "exam" | "course";

const RECENT_KEY = "epio_recent_searches";

const PURPOSE_CHIPS = [
  "Luyện phép cộng, phép trừ",
  "Thi giữa kì 1",
  "Ôn cuối kì",
  "Luyện hình khối",
  "Kiểm tra 15 phút",
];

interface QuickSearchModalProps {
  onClose: () => void;
  isStudent: boolean;
}

export function QuickSearchModal({ onClose, isStudent }: QuickSearchModalProps) {
  const router = useRouter();
  const [tab, setTab] = useState<SearchTab>("exam");
  const [query, setQuery] = useState("");
  const [recent, setRecent] = useState<string[]>([]);
  const [activeIndex, setActiveIndex] = useState(-1);

  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(RECENT_KEY) || "[]");
      if (Array.isArray(saved)) {
        setRecent(saved.filter((x) => typeof x === "string").slice(0, 6));
      }
    } catch {}
  }, []);

  const suggestions = useMemo(() => {
    const items: string[] = [];
    for (const r of recent) items.push(r);
    for (const c of PURPOSE_CHIPS) {
      if (!items.includes(c)) items.push(c);
    }
    return items;
  }, [recent]);

  const saveRecent = (value: string) => {
    const clean = value.trim();
    if (!clean) return;
    const next = [clean, ...recent.filter((x) => x !== clean)].slice(0, 6);
    setRecent(next);
    try {
      localStorage.setItem(RECENT_KEY, JSON.stringify(next));
    } catch {}
  };

  const clearRecent = () => {
    setRecent([]);
    try {
      localStorage.removeItem(RECENT_KEY);
    } catch {}
  };

  const executeSearch = (rawValue: string) => {
    const raw = rawValue.trim();
    if (!raw) return;
    saveRecent(raw);
    onClose();

    const linkMatch = raw.match(/\/exam\/([A-Za-z0-9\-]+)/i);
    if (linkMatch) {
      router.push(`/exam/${encodeURIComponent(linkMatch[1])}`);
      return;
    }

    if (tab === "course") {
      router.push("/courses");
      return;
    }

    if (tab === "teacher") {
      if (isStudent) {
        router.push("/student/feed");
      } else {
        router.push(`/exams?q=${encodeURIComponent(raw)}`);
      }
      return;
    }

    // Tab: exam
    const looksLikeCode = /^[a-z0-9]{4,10}$/i.test(raw) && !/\s/.test(raw);
    if (looksLikeCode) {
      router.push(`/exam/${encodeURIComponent(raw)}`);
      return;
    }

    if (isStudent) {
      router.push(`/student/assigned`);
    } else {
      router.push(`/exams?q=${encodeURIComponent(raw)}`);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (activeIndex >= 0 && suggestions[activeIndex] && !query.trim()) {
      executeSearch(suggestions[activeIndex]);
      return;
    }
    executeSearch(query);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIndex((prev) => (prev + 1) % Math.max(1, suggestions.length));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIndex((prev) =>
        prev <= 0 ? Math.max(0, suggestions.length - 1) : prev - 1
      );
    }
  };

  const placeholder =
    tab === "teacher"
      ? "Tên giáo viên..."
      : tab === "course"
        ? "Tên khóa học, môn học..."
        : "Mã/Link đề, mục đích ôn";

  const tabs: { id: SearchTab; label: string }[] = [
    { id: "teacher", label: "Giáo viên" },
    { id: "exam", label: "Đề thi" },
    { id: "course", label: "Khóa học" },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-[10vh] bg-black/50 backdrop-blur-[2px] p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-label="Tìm kiếm"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[540px] rounded-2xl bg-azota-card border border-azota-border shadow-2xl overflow-hidden"
      >
        {/* Top search input matching Azota Ctrl+K */}
        <form onSubmit={handleSubmit} className="p-3.5 pb-2.5">
          <div className="relative flex items-center">
            <Search
              className="w-4 h-4 absolute left-3.5 pointer-events-none"
              style={{ color: "rgb(var(--az-purple))" }}
            />
            <input
              autoFocus
              type="search"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setActiveIndex(-1);
              }}
              onKeyDown={handleKeyDown}
              placeholder={placeholder}
              className="w-full h-11 rounded-xl bg-azota-card border-2 border-azota-purple pl-10 pr-9 text-sm text-azota-text placeholder:text-azota-muted focus:outline-none"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery("")}
                className="absolute right-3 p-1 rounded-md text-azota-muted hover:text-azota-text"
                aria-label="Xóa từ khóa"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </form>

        {/* Underline tabs: Giáo viên | Đề thi | Khóa học */}
        <div
          role="tablist"
          aria-label="Tìm theo"
          className="px-5 flex items-center gap-5 border-b border-azota-borderSubtle"
        >
          {tabs.map((t) => {
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setTab(t.id)}
                className={`pb-2.5 text-xs font-semibold border-b-2 transition -mb-[1px] ${
                  active
                    ? "border-azota-purple text-azota-purple"
                    : "border-transparent text-azota-muted hover:text-azota-text"
                }`}
              >
                {t.label}
              </button>
            );
          })}
        </div>

        {/* Body */}
        <div className="p-5 space-y-5">
          {/* Tìm kiếm gần đây */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-[11px] font-bold uppercase tracking-wider text-azota-muted">
                Tìm kiếm gần đây
              </h3>
              {recent.length > 0 && (
                <button
                  type="button"
                  onClick={clearRecent}
                  className="text-[11px] font-medium text-azota-muted hover:text-azota-text"
                >
                  Xóa
                </button>
              )}
            </div>
            {recent.length === 0 ? (
              <p className="text-xs text-azota-muted">
                Những gì bạn tìm sẽ hiện ở đây để mở lại nhanh.
              </p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {recent.map((item, idx) => (
                  <button
                    key={item}
                    type="button"
                    onClick={() => executeSearch(item)}
                    className={`h-7 px-3 rounded-full border text-xs font-medium inline-flex items-center gap-1.5 transition ${
                      activeIndex === idx
                        ? "border-azota-purple text-azota-purple bg-azota-pill"
                        : "border-azota-border bg-azota-canvas text-azota-text hover:border-azota-purple"
                    }`}
                  >
                    <Clock className="w-3 h-3 text-azota-muted" />
                    <span>{item}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Ôn luyện cho mục đích nào? */}
          <div className="space-y-2.5">
            <h3 className="text-[11px] font-bold uppercase tracking-wider text-azota-muted">
              Ôn luyện cho mục đích nào?
            </h3>
            <div className="flex flex-wrap gap-2">
              {PURPOSE_CHIPS.map((chip) => {
                const idx = suggestions.indexOf(chip);
                const selected = activeIndex === idx;
                return (
                  <button
                    key={chip}
                    type="button"
                    onClick={() => executeSearch(chip)}
                    className={`h-8 px-3.5 rounded-full border text-xs font-semibold transition ${
                      selected
                        ? "border-azota-purple text-azota-purple bg-azota-pill"
                        : "border-azota-border bg-azota-card text-azota-text hover:border-azota-purple hover:bg-azota-cardHover"
                    }`}
                  >
                    {chip}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Footer keyboard hints */}
        <div className="px-5 py-2.5 border-t border-azota-borderSubtle bg-azota-canvas/50 flex items-center gap-4 text-[11px] text-azota-muted">
          <span className="inline-flex items-center gap-1.5">
            <kbd className="px-1.5 py-0.5 rounded bg-azota-card border border-azota-border text-[10px] font-mono text-azota-text">
              ↑↓
            </kbd>
            <span>chọn</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <kbd className="px-1.5 py-0.5 rounded bg-azota-card border border-azota-border text-[10px] font-mono text-azota-text">
              Enter
            </kbd>
            <span>mở</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <kbd className="px-1.5 py-0.5 rounded bg-azota-card border border-azota-border text-[10px] font-mono text-azota-text">
              Esc
            </kbd>
            <span>đóng</span>
          </span>
        </div>
      </div>
    </div>
  );
}
