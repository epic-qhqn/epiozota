"use client";

import {
  BookOpen,
  Calculator,
  ClipboardList,
  Clock,
  FilePlus2,
  FileText,
  History,
  Landmark,
  Layers,
  Loader2,
  Search,
  Shield,
  Sparkles,
  SunMoon,
  X,
} from "lucide-react";
import { useRouter } from "next/navigation";
import React, { useEffect, useMemo, useState } from "react";

type SearchTab = "all" | "exam" | "teacher" | "course";

interface SearchHit {
  id: string;
  code?: string;
  title: string;
  subtitle: string;
  href: string;
}

interface SearchResponse {
  exams: SearchHit[];
  assignments: SearchHit[];
  classrooms: SearchHit[];
  courses: SearchHit[];
  banks: SearchHit[];
}

interface QuickActionItem {
  id: string;
  label: string;
  subtitle: string;
  keywords: string;
  icon: React.ElementType;
  run: () => void;
}

const RECENT_KEY = "epio_recent_searches";

const EMPTY_RESULTS: SearchResponse = {
  exams: [],
  assignments: [],
  classrooms: [],
  courses: [],
  banks: [],
};

function stripDiacritics(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase();
}

interface QuickSearchModalProps {
  onClose: () => void;
  isStudent: boolean;
  isAdmin?: boolean;
}

export function QuickSearchModal({
  onClose,
  isStudent,
  isAdmin = false,
}: QuickSearchModalProps) {
  const router = useRouter();
  const [tab, setTab] = useState<SearchTab>("all");
  const [query, setQuery] = useState("");
  const [recent, setRecent] = useState<string[]>([]);
  const [results, setResults] = useState<SearchResponse>(EMPTY_RESULTS);
  const [searching, setSearching] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);

  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(RECENT_KEY) || "[]");
      if (Array.isArray(saved)) {
        setRecent(saved.filter((x) => typeof x === "string").slice(0, 6));
      }
    } catch {}
  }, []);

  useEffect(() => {
    const clean = query.trim();
    if (!clean) {
      setResults(EMPTY_RESULTS);
      setSearching(false);
      return;
    }
    setSearching(true);
    const timer = window.setTimeout(() => {
      fetch(`/api/search?q=${encodeURIComponent(clean)}`, { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : EMPTY_RESULTS))
        .then((d: SearchResponse) => {
          setResults({
            exams: d.exams || [],
            assignments: d.assignments || [],
            classrooms: d.classrooms || [],
            courses: d.courses || [],
            banks: d.banks || [],
          });
          setActiveIndex(0);
        })
        .catch(() => setResults(EMPTY_RESULTS))
        .finally(() => setSearching(false));
    }, 220);
    return () => window.clearTimeout(timer);
  }, [query]);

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

  const go = (href: string, record?: string) => {
    if (record) saveRecent(record);
    onClose();
    router.push(href);
  };

  const toggleTheme = () => {
    try {
      const cur = document.documentElement.dataset.theme === "light" ? "light" : "dark";
      const next = cur === "light" ? "dark" : "light";
      document.documentElement.dataset.theme = next;
      localStorage.setItem("epio_ui_theme", next);
    } catch {}
    onClose();
  };

  const allActions = useMemo<QuickActionItem[]>(() => {
    if (isStudent) {
      return [
        {
          id: "st-assigned",
          label: "Bài được giao",
          subtitle: "Xem danh sách đề thi và bài tập",
          keywords: "bai duoc giao de thi bai tap assigned",
          icon: ClipboardList,
          run: () => go("/student/assigned"),
        },
        {
          id: "st-history",
          label: "Lịch sử làm bài",
          subtitle: "Xem lại điểm và tiến bộ",
          keywords: "lich su lam bai diem history",
          icon: History,
          run: () => go("/history"),
        },
        {
          id: "st-calc",
          label: "Mở Casio & Công thức",
          subtitle: "fx-580VN X, fx-570VN PLUS, đổi đơn vị",
          keywords: "casio may tinh cong thuc formula",
          icon: Calculator,
          run: () => go("/formulas"),
        },
        {
          id: "st-ai",
          label: "Cài Gemini API Key",
          subtitle: "Quét key và chọn model thấp nhất",
          keywords: "gemini api key ai",
          icon: Sparkles,
          run: () => go("/account?tab=ai"),
        },
        {
          id: "st-theme",
          label: "Đổi giao diện Sáng / Tối",
          subtitle: "Chuyển nhanh chế độ hiển thị",
          keywords: "theme sang toi light dark giao dien",
          icon: SunMoon,
          run: toggleTheme,
        },
      ];
    }

    const list: QuickActionItem[] = [
      {
        id: "t-new-exam",
        label: "Tạo đề thi mới",
        subtitle: "Tải lên Word/PDF/Excel hoặc soạn DSL",
        keywords: "tao de thi moi upload new exam",
        icon: FilePlus2,
        run: () => go("/exams/new"),
      },
      {
        id: "t-new-assignment",
        label: "Tạo bài tập mới",
        subtitle: "Giao bài tự luận hoặc file đính kèm",
        keywords: "tao bai tap moi assignment",
        icon: FileText,
        run: () => go("/assignments/new"),
      },
      {
        id: "t-calc",
        label: "Mở Casio & Công thức",
        subtitle: "Máy tính online, cân bằng hóa học, công thức",
        keywords: "casio may tinh cong thuc formula",
        icon: Calculator,
        run: () => go("/formulas"),
      },
      {
        id: "t-ai",
        label: "Cài Gemini API Key",
        subtitle: "Quét key cá nhân và chọn model",
        keywords: "gemini api key ai",
        icon: Sparkles,
        run: () => go("/account?tab=ai"),
      },
      {
        id: "t-theme",
        label: "Đổi giao diện Sáng / Tối",
        subtitle: "Chuyển nhanh chế độ hiển thị",
        keywords: "theme sang toi light dark giao dien",
        icon: SunMoon,
        run: toggleTheme,
      },
    ];
    if (isAdmin) {
      list.push({
        id: "t-admin",
        label: "Quản trị hệ thống",
        subtitle: "Tài khoản, lưu trữ 30 ngày, mã mời GV",
        keywords: "admin quan tri he thong luu tru",
        icon: Shield,
        run: () => go("/admin"),
      });
    }
    return list;
  }, [isStudent, isAdmin]);

  const filteredActions = useMemo(() => {
    const q = stripDiacritics(query.trim());
    if (!q) return allActions;
    return allActions.filter(
      (a) =>
        stripDiacritics(a.label).includes(q) ||
        stripDiacritics(a.subtitle).includes(q) ||
        stripDiacritics(a.keywords).includes(q)
    );
  }, [allActions, query]);

  const groupedHits = useMemo(() => {
    const groups: { key: string; label: string; icon: React.ElementType; items: SearchHit[] }[] = [];
    if (tab === "all" || tab === "exam") {
      if (results.exams.length > 0) {
        groups.push({ key: "exams", label: "Đề thi", icon: FileText, items: results.exams });
      }
      if (results.assignments.length > 0) {
        groups.push({
          key: "assignments",
          label: "Bài tập",
          icon: ClipboardList,
          items: results.assignments,
        });
      }
    }
    if (tab === "all" || tab === "teacher") {
      if (results.classrooms.length > 0) {
        groups.push({
          key: "classrooms",
          label: "Lớp học",
          icon: Layers,
          items: results.classrooms,
        });
      }
      if (!isStudent && results.banks.length > 0) {
        groups.push({
          key: "banks",
          label: "Ngân hàng câu hỏi",
          icon: Landmark,
          items: results.banks,
        });
      }
    }
    if (tab === "all" || tab === "course") {
      if (results.courses.length > 0) {
        groups.push({ key: "courses", label: "Khóa học", icon: BookOpen, items: results.courses });
      }
    }
    return groups;
  }, [results, tab, isStudent]);

  const flatSelectable = useMemo(() => {
    const list: { id: string; run: () => void }[] = [];
    for (const g of groupedHits) {
      for (const item of g.items) {
        list.push({ id: `${g.key}-${item.id}`, run: () => go(item.href, query.trim() || item.title) });
      }
    }
    for (const a of filteredActions) {
      list.push({ id: a.id, run: a.run });
    }
    return list;
  }, [groupedHits, filteredActions, query]);

  const executeFallbackSearch = (rawValue: string) => {
    const raw = rawValue.trim();
    if (!raw) return;
    saveRecent(raw);
    onClose();

    const linkMatch = raw.match(/\/exam\/([A-Za-z0-9\-]+)/i);
    if (linkMatch) {
      router.push(`/exam/${encodeURIComponent(linkMatch[1])}`);
      return;
    }
    if (/^[a-z0-9]{4,10}$/i.test(raw) && !/\s/.test(raw)) {
      router.push(`/exam/${encodeURIComponent(raw)}`);
      return;
    }
    if (tab === "course") {
      router.push("/courses");
    } else if (isStudent) {
      router.push("/student/assigned");
    } else {
      router.push(`/exams?q=${encodeURIComponent(raw)}`);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const picked = flatSelectable[activeIndex];
    if (picked) {
      picked.run();
      return;
    }
    executeFallbackSearch(query);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    const total = flatSelectable.length;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      if (total > 0) setActiveIndex((prev) => (prev + 1) % total);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      if (total > 0) setActiveIndex((prev) => (prev <= 0 ? total - 1 : prev - 1));
    }
  };

  const tabs: { id: SearchTab; label: string }[] = [
    { id: "all", label: "Tất cả" },
    { id: "exam", label: "Đề & Bài tập" },
    { id: "teacher", label: isStudent ? "Lớp học" : "Lớp & NH" },
    { id: "course", label: "Khóa học" },
  ];

  let runningIdx = -1;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-[8vh] bg-black/55 backdrop-blur-[2px] p-3.5 sm:p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-label="Tìm kiếm và hành động nhanh"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[580px] rounded-2xl bg-azota-card border border-azota-border shadow-2xl overflow-hidden flex flex-col max-h-[82vh]"
      >
        {/* Top search input */}
        <form onSubmit={handleSubmit} className="p-3.5 pb-2.5 shrink-0">
          <div className="relative flex items-center">
            {searching ? (
              <Loader2 className="w-4 h-4 absolute left-3.5 animate-spin text-azota-purple pointer-events-none" />
            ) : (
              <Search className="w-4 h-4 absolute left-3.5 text-azota-purple pointer-events-none" />
            )}
            <input
              autoFocus
              type="search"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setActiveIndex(0);
              }}
              onKeyDown={handleKeyDown}
              placeholder="Tìm đề thi, lớp, khóa học hoặc gõ lệnh nhanh..."
              className="w-full h-11 rounded-xl bg-azota-canvas border-2 border-azota-purple pl-10 pr-9 text-sm text-azota-text placeholder:text-azota-muted focus:outline-none"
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

        {/* Tabs */}
        <div
          role="tablist"
          aria-label="Tìm theo"
          className="px-5 flex items-center gap-5 border-b border-azota-borderSubtle overflow-x-auto no-scrollbar shrink-0"
        >
          {tabs.map((t) => {
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  setTab(t.id);
                  setActiveIndex(0);
                }}
                className={`pb-2.5 text-xs font-semibold border-b-2 transition -mb-[1px] whitespace-nowrap ${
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

        {/* Scrollable Body */}
        <div className="p-4 space-y-4 overflow-y-auto">
          {!query.trim() && recent.length > 0 && (
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2 px-1">
                <h3 className="text-[11px] font-bold uppercase tracking-wider text-azota-muted">
                  Tìm kiếm gần đây
                </h3>
                <button
                  type="button"
                  onClick={clearRecent}
                  className="text-[11px] font-medium text-azota-muted hover:text-azota-text"
                >
                  Xóa
                </button>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {recent.map((item) => (
                  <button
                    key={item}
                    type="button"
                    onClick={() => setQuery(item)}
                    className="h-7 px-3 rounded-full bg-azota-canvas border border-azota-borderSubtle hover:border-azota-purple text-xs text-azota-text inline-flex items-center gap-1.5 transition"
                  >
                    <Clock className="w-3 h-3 text-azota-muted" />
                    <span>{item}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Live DB Results */}
          {groupedHits.map((group) => {
            const Icon = group.icon;
            return (
              <div key={group.key} className="space-y-1">
                <h3 className="px-2 text-[11px] font-bold uppercase tracking-wider text-azota-muted">
                  {group.label}
                </h3>
                {group.items.map((item) => {
                  runningIdx += 1;
                  const idx = runningIdx;
                  const active = idx === activeIndex;
                  return (
                    <button
                      key={`${group.key}-${item.id}`}
                      type="button"
                      onMouseEnter={() => setActiveIndex(idx)}
                      onClick={() => go(item.href, query.trim() || item.title)}
                      className={`w-full text-left px-3 py-2.5 rounded-xl flex items-center gap-3 transition ${
                        active ? "bg-azota-purple/15 text-azota-text" : "hover:bg-azota-canvas"
                      }`}
                    >
                      <span className="w-8 h-8 rounded-lg bg-azota-canvas border border-azota-borderSubtle flex items-center justify-center text-azota-purple shrink-0">
                        <Icon className="w-4 h-4" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-semibold text-azota-text truncate">
                          {item.title}
                        </div>
                        <div className="text-[11px] text-azota-muted truncate">
                          {item.subtitle}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            );
          })}

          {query.trim() && !searching && groupedHits.length === 0 && (
            <div className="rounded-xl bg-azota-canvas border border-azota-borderSubtle p-4 text-center text-xs text-azota-muted">
              Không tìm thấy mục nào khớp &quot;{query.trim()}&quot;. Nhấn Enter để mở mã đề trực
              tiếp.
            </div>
          )}

          {/* Quick Actions */}
          {filteredActions.length > 0 && (
            <div className="space-y-1">
              <h3 className="px-2 text-[11px] font-bold uppercase tracking-wider text-azota-muted">
                Hành động nhanh
              </h3>
              {filteredActions.map((a) => {
                runningIdx += 1;
                const idx = runningIdx;
                const active = idx === activeIndex;
                const Icon = a.icon;
                return (
                  <button
                    key={a.id}
                    type="button"
                    onMouseEnter={() => setActiveIndex(idx)}
                    onClick={a.run}
                    className={`w-full text-left px-3 py-2 rounded-xl flex items-center gap-3 transition ${
                      active ? "bg-azota-purple/15 text-azota-text" : "hover:bg-azota-canvas"
                    }`}
                  >
                    <span className="w-8 h-8 rounded-lg bg-azota-canvas border border-azota-borderSubtle flex items-center justify-center text-azota-muted shrink-0">
                      <Icon className="w-4 h-4" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-semibold text-azota-text truncate">
                        {a.label}
                      </div>
                      <div className="text-[11px] text-azota-muted truncate">{a.subtitle}</div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div className="px-4 py-2 border-t border-azota-borderSubtle bg-azota-canvas/60 text-[11px] text-azota-muted flex items-center justify-between gap-2 shrink-0">
          <span>↑/↓ di chuyển · Enter mở · Esc đóng</span>
          <span>Nhấn ? để xem mọi phím tắt</span>
        </div>
      </div>
    </div>
  );
}
