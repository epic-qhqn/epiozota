"use client";

import {
  BarChart3,
  BookOpen,
  Calculator,
  ChevronDown,
  ClipboardList,
  FilePlus2,
  FileText,
  FolderOpen,
  History,
  Home,
  Keyboard,
  KeyRound,
  Landmark,
  Layers,
  LogOut,
  Menu,
  MessageSquare,
  Palette,
  PanelLeftClose,
  PanelLeftOpen,
  RefreshCw,
  Search,
  Settings,
  Shield,
  Trash2,
  User as UserIcon,
  Users,
  X,
} from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import React, { useCallback, useEffect, useRef, useState } from "react";
import { Drawer } from "vaul";
import { fetchAuthMeCached } from "@/lib/auth/meClient";
import type { UserDTO } from "@/lib/types";
import {
  DEFAULT_UI_PREFERENCES,
  applyUiPreferencesToDom,
  normalizeUiPreferences,
  readLocalUiPreferences,
  writeLocalUiPreferences,
  type UiPreferences,
} from "@/lib/ui/preferences";
import { AuthModal } from "../auth/AuthModal";
import { AppearanceControls } from "./AppearanceControls";
import { BrandLogo } from "./BrandLogo";
import { NotificationBell } from "./NotificationBell";
import { QuickSearchModal } from "./QuickSearchModal";

export function AppShell({
  children,
  backHref,
  backLabel = "Quay lại",
  headerCenter,
}: {
  children: React.ReactNode;
  backHref?: string;
  backLabel?: string;
  headerCenter?: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [user, setUser] = useState<UserDTO | null>(null);
  const [showAuth, setShowAuth] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [showSearch, setShowSearch] = useState(false);
  const [showShortcuts, setShowShortcuts] = useState(false);
  const [showTheme, setShowTheme] = useState(false);
  const [showMobileTheme, setShowMobileTheme] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [prefs, setPrefs] = useState<UiPreferences>(DEFAULT_UI_PREFERENCES);
  const [authErrorMsg, setAuthErrorMsg] = useState<string>("");
  const [announcementBanner, setAnnouncementBanner] = useState<string>("");
  const [dismissedBanner, setDismissedBanner] = useState<string>("");
  const [switchingMode, setSwitchingMode] = useState(false);
  const [showTeacherUnlockModal, setShowTeacherUnlockModal] = useState(false);
  const [teacherInviteCode, setTeacherInviteCode] = useState("");
  const [teacherUnlockError, setTeacherUnlockError] = useState("");
  const saveTimerRef = useRef<number | null>(null);
  const userRef = useRef<UserDTO | null>(null);
  userRef.current = user;
  const festiveMode = prefs.festive;

  const persistPrefsToServer = useCallback((next: UiPreferences) => {
    if (!userRef.current) return;
    if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
    saveTimerRef.current = window.setTimeout(() => {
      fetch("/api/account/preferences", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(next),
      }).catch(() => {});
    }, 350);
  }, []);

  const updatePrefs = useCallback(
    (patch: Partial<UiPreferences>) => {
      setPrefs((prev) => {
        const next = normalizeUiPreferences({ ...prev, ...patch });
        applyUiPreferencesToDom(next);
        writeLocalUiPreferences(next);
        if (typeof window !== "undefined") {
          window.dispatchEvent(new CustomEvent("epiozota:prefs-change", { detail: next }));
          if (patch.festive !== undefined) {
            window.dispatchEvent(new CustomEvent("epiozota:festive-change", { detail: next.festive }));
          }
        }
        persistPrefsToServer(next);
        return next;
      });
    },
    [persistPrefsToServer]
  );

  const resetPrefs = useCallback(() => {
    const next = { ...DEFAULT_UI_PREFERENCES };
    setPrefs(next);
    applyUiPreferencesToDom(next);
    writeLocalUiPreferences(next);
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("epiozota:prefs-change", { detail: next }));
      window.dispatchEvent(new CustomEvent("epiozota:festive-change", { detail: next.festive }));
    }
    persistPrefsToServer(next);
  }, [persistPrefsToServer]);

  useEffect(() => {
    fetchAuthMeCached()
      .then((d) => {
        setUser(d.user || null);
        setAnnouncementBanner(typeof d.announcement_banner === "string" ? d.announcement_banner : "");
        if (d.ui_preferences) {
          const synced = normalizeUiPreferences(d.ui_preferences);
          setPrefs(synced);
          applyUiPreferencesToDom(synced);
          writeLocalUiPreferences(synced);
        }
      })
      .catch(() => {});
  }, [pathname]);

  useEffect(() => {
    try {
      const initial = readLocalUiPreferences();
      setPrefs(initial);
      applyUiPreferencesToDom(initial);

      const errCode = new URLSearchParams(window.location.search).get("auth_error");
      if (errCode) {
        const map: Record<string, string> = {
          google_not_configured:
            "Chưa cấu hình GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET trong file .env.",
          google_cancelled: "Bạn đã hủy đăng nhập Google.",
          google_invalid_state: "Phiên xác thực OAuth không hợp lệ hoặc đã hết hạn. Vui lòng thử lại.",
          google_email_unverified: "Email Google này chưa được xác minh.",
          google_token_failed: "Không trao đổi được mã xác thực với Google.",
          google_profile_failed: "Không lấy được thông tin tài khoản Google.",
          google_failed: "Đăng nhập Google thất bại. Vui lòng thử lại.",
          account_archived:
            "Tài khoản này đang trong mục lưu trữ 30 ngày. Liên hệ quản trị viên để khôi phục.",
          account_banned: "Tài khoản này hiện đang bị khóa bởi quản trị viên.",
          registration_disabled: "Hệ thống hiện đang tạm đóng đăng ký tài khoản mới.",
        };
        setAuthErrorMsg(map[errCode] || "Không thể đăng nhập bằng Google.");
      }
    } catch {}
  }, []);

  useEffect(() => {
    const onPrefsChange = (ev: Event) => {
      const detail = (ev as CustomEvent<UiPreferences>).detail;
      if (!detail) return;
      const next = normalizeUiPreferences(detail);
      setPrefs(next);
      applyUiPreferencesToDom(next);
    };
    const mql = window.matchMedia("(prefers-color-scheme: light)");
    const onSchemeChange = () => {
      setPrefs((cur) => {
        if (cur.theme === "system") applyUiPreferencesToDom(cur);
        return cur;
      });
    };
    window.addEventListener("epiozota:prefs-change", onPrefsChange);
    mql.addEventListener("change", onSchemeChange);
    return () => {
      window.removeEventListener("epiozota:prefs-change", onPrefsChange);
      mql.removeEventListener("change", onSchemeChange);
    };
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inEditable =
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable);

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setShowSearch(true);
      } else if (e.key === "?" && !inEditable && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        setShowShortcuts((v) => !v);
      } else if (e.key === "Escape") {
        setShowSearch(false);
        setShowTheme(false);
        setShowShortcuts(false);
      }
    };
    const onOpenAuth = () => setShowAuth(true);
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("epiozota:open-auth", onOpenAuth);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("epiozota:open-auth", onOpenAuth);
    };
  }, []);

  const handleLogout = async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    setUser(null);
    setMenuOpen(false);
    window.dispatchEvent(new Event("epiozota:auth-change"));
    router.refresh();
  };

  const handleSwitchMode = async (
    mode: "teacher" | "student",
    options?: { invite_code?: string; revoke_teacher?: boolean }
  ) => {
    if (!user || switchingMode) return;
    if (options?.revoke_teacher) {
      const ok = window.confirm(
        "Bạn có chắc chắn muốn bỏ quyền giáo viên? Bạn sẽ chuyển về tài khoản Học sinh và cần mã mời nếu muốn bật lại."
      );
      if (!ok) return;
    }
    setSwitchingMode(true);
    setTeacherUnlockError("");
    try {
      const res = await fetch("/api/account/switch-mode", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode,
          invite_code: options?.invite_code,
          revoke_teacher: options?.revoke_teacher,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        if (showTeacherUnlockModal) {
          setTeacherUnlockError(data.error || "Không thể chuyển chế độ.");
        } else {
          setAuthErrorMsg(data.error || "Không thể chuyển chế độ.");
        }
        return;
      }
      setUser(data.user);
      setMenuOpen(false);
      setShowTeacherUnlockModal(false);
      setTeacherInviteCode("");
      router.push("/");
      router.refresh();
    } catch {
      if (showTeacherUnlockModal) {
        setTeacherUnlockError("Lỗi kết nối máy chủ.");
      } else {
        setAuthErrorMsg("Lỗi kết nối máy chủ.");
      }
    } finally {
      setSwitchingMode(false);
    }
  };

  const onClickEnterTeacher = () => {
    if (!user) return;
    if (user.can_teach) {
      void handleSwitchMode("teacher");
    } else {
      setMenuOpen(false);
      setTeacherUnlockError("");
      setTeacherInviteCode("");
      setShowTeacherUnlockModal(true);
    }
  };

  const isStudent = user?.role === "student";
  const isTeacherOnlyPath =
    pathname === "/exams" ||
    pathname.startsWith("/exams/") ||
    pathname === "/analytics" ||
    pathname.startsWith("/analytics/") ||
    pathname === "/trash" ||
    pathname.startsWith("/trash/") ||
    pathname === "/assignments" ||
    pathname.startsWith("/assignments/") ||
    pathname === "/classes" ||
    pathname.startsWith("/classes/") ||
    pathname === "/bank" ||
    pathname.startsWith("/bank/") ||
    pathname === "/teachers" ||
    pathname.startsWith("/teachers/") ||
    pathname === "/admin" ||
    pathname.startsWith("/admin/");

  const navItems = isStudent
    ? [
        { href: "/", icon: Home, label: "Trang chủ", active: pathname === "/" },
        {
          href: "/student/assigned",
          icon: ClipboardList,
          label: "Được giao",
          active:
            pathname.startsWith("/student/assigned") ||
            pathname.startsWith("/history") ||
            pathname.startsWith("/exam/"),
        },
        {
          href: "/courses",
          icon: BookOpen,
          label: "Khóa học",
          active: pathname.startsWith("/courses"),
        },
        {
          href: "/student/feed",
          icon: MessageSquare,
          label: "Bảng tin",
          active: pathname.startsWith("/student/feed"),
        },
        {
          href: "/formulas",
          icon: Calculator,
          label: "Công thức & Casio",
          active: pathname.startsWith("/formulas"),
        },
      ]
    : [
        { href: "/", icon: Home, label: "Trang chủ", active: pathname === "/" },
        {
          href: "/assignments",
          icon: FileText,
          label: "Bài tập",
          active: pathname.startsWith("/assignments"),
        },
        {
          href: "/exams",
          icon: FolderOpen,
          label: "Đề thi & Thư mục",
          active: pathname.startsWith("/exams") || pathname.startsWith("/exam/"),
        },
        {
          href: "/analytics",
          icon: BarChart3,
          label: "Thống kê",
          active: pathname.startsWith("/analytics"),
        },
        {
          href: "/trash",
          icon: Trash2,
          label: "Thùng rác",
          active: pathname.startsWith("/trash"),
        },
        {
          href: "/classes",
          icon: Layers,
          label: "Danh sách lớp",
          active: pathname.startsWith("/classes"),
        },
        {
          href: "/teachers",
          icon: Users,
          label: "Nhóm & Thành viên",
          active: pathname.startsWith("/teachers"),
        },
        {
          href: "/history",
          icon: History,
          label: "Lịch sử làm bài",
          active: pathname.startsWith("/history"),
        },
        {
          href: "/bank",
          icon: Landmark,
          label: "Ngân hàng câu hỏi",
          active: pathname.startsWith("/bank"),
        },
        {
          href: "/courses",
          icon: BookOpen,
          label: "Khóa học",
          active: pathname.startsWith("/courses"),
        },
        {
          href: "/formulas",
          icon: Calculator,
          label: "Công thức & Casio",
          active: pathname.startsWith("/formulas"),
        },
        ...(user?.is_admin
          ? [
              {
                href: "/admin",
                icon: Shield,
                label: "Quản trị hệ thống",
                active: pathname.startsWith("/admin"),
              },
            ]
          : []),
      ];

  const mobileBottomItems = isStudent
    ? [
        { href: "/", icon: Home, label: "Trang chủ", active: pathname === "/" },
        {
          href: "/student/assigned",
          icon: ClipboardList,
          label: "Được giao",
          active:
            pathname.startsWith("/student/assigned") ||
            pathname.startsWith("/history") ||
            pathname.startsWith("/exam/"),
        },
        {
          href: "/courses",
          icon: BookOpen,
          label: "Khóa học",
          active: pathname.startsWith("/courses"),
        },
        {
          href: "/student/feed",
          icon: MessageSquare,
          label: "Bảng tin",
          active: pathname.startsWith("/student/feed"),
        },
        {
          href: "/formulas",
          icon: Calculator,
          label: "Casio",
          active: pathname.startsWith("/formulas"),
        },
      ]
    : [
        { href: "/", icon: Home, label: "Trang chủ", active: pathname === "/" },
        {
          href: "/assignments",
          icon: FileText,
          label: "Bài tập",
          active: pathname.startsWith("/assignments"),
        },
        {
          href: "/exams",
          icon: FolderOpen,
          label: "Đề thi",
          active: pathname.startsWith("/exams") || pathname.startsWith("/exam/"),
        },
        {
          href: "/classes",
          icon: Layers,
          label: "Lớp học",
          active: pathname.startsWith("/classes"),
        },
      ];

  const renderThemeControls = (showNavPosition = true) => (
    <AppearanceControls
      prefs={prefs}
      onChange={updatePrefs}
      onReset={resetPrefs}
      showNavPosition={showNavPosition}
    />
  );

  const isRightRail = prefs.navPosition === "right-rail";
  const isTopBar = prefs.navPosition === "top-bar";
  const isExpandedSidebar = prefs.navPosition === "left-sidebar" && !prefs.sidebarCollapsed;
  const sideWidthClass = isExpandedSidebar ? "w-[232px]" : "w-[74px]";
  const popoverPosClass = isRightRail
    ? "right-[68px] bottom-2"
    : isExpandedSidebar
      ? "left-[226px] bottom-2"
      : "left-[68px] bottom-2";

  const shellOuterClass = isTopBar
    ? "min-h-screen flex flex-col bg-azota-canvas md:bg-azota-rail text-azota-text"
    : isRightRail
      ? "min-h-screen flex md:flex-row-reverse bg-azota-canvas md:bg-azota-rail text-azota-text"
      : "min-h-screen flex bg-azota-canvas md:bg-azota-rail text-azota-text";

  const mainOuterPadClass = isTopBar
    ? "md:px-2 md:pb-2 md:pt-1"
    : isRightRail
      ? "md:pt-2 md:pl-2 md:pb-2"
      : "md:pt-2 md:pr-2 md:pb-2";

  const mainCardRadiusClass = isTopBar
    ? "md:rounded-[22px]"
    : isRightRail
      ? "md:rounded-tr-[28px] md:rounded-tl-[22px] md:rounded-br-[24px] md:rounded-bl-[22px]"
      : "md:rounded-tl-[28px] md:rounded-tr-[22px] md:rounded-bl-[24px] md:rounded-br-[22px]";

  const headerRadiusClass = isTopBar
    ? "md:rounded-t-[22px]"
    : isRightRail
      ? "md:rounded-tr-[28px] md:rounded-tl-[22px]"
      : "md:rounded-tl-[28px] md:rounded-tr-[22px]";

  return (
    <div className={shellOuterClass}>
      {/* Desktop Top Navigation Bar mode */}
      {isTopBar && (
        <nav
          aria-label="Điều hướng chính"
          className="hidden md:flex h-[54px] shrink-0 bg-azota-rail px-4 items-center justify-between gap-3 sticky top-0 z-30 select-none"
        >
          <div className="flex items-center gap-3 min-w-0 flex-1">
            <Link
              href="/"
              className="flex items-center gap-2 shrink-0 pr-2 hover:opacity-90 transition"
              title="Epiozota"
            >
              <span className="w-8 h-8 rounded-lg bg-black/30 border border-white/15 flex items-center justify-center">
                <BrandLogo className="w-5 h-5" />
              </span>
              <span className="text-sm font-bold tracking-tight text-white">Epiozota</span>
            </Link>
            <div className="flex items-center gap-1 overflow-x-auto no-scrollbar min-w-0">
              {navItems.map((item) => {
                const Icon = item.icon;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={`h-9 px-3 rounded-xl inline-flex items-center gap-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60 ${
                      item.active
                        ? "bg-azota-canvas text-azota-purple font-semibold shadow-sm"
                        : "text-white/75 hover:text-white hover:bg-white/10"
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" strokeWidth={item.active ? 2.1 : 1.7} />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </div>
          </div>

          <div className="relative shrink-0">
            <button
              type="button"
              onClick={() => setShowTheme((v) => !v)}
              title="Tùy chỉnh giao diện"
              aria-label="Tùy chỉnh giao diện"
              className={`h-9 px-3 rounded-xl inline-flex items-center gap-1.5 text-xs font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60 ${
                showTheme
                  ? "bg-white/15 text-white"
                  : "text-white/75 hover:text-white hover:bg-white/10"
              }`}
            >
              <Palette className="w-4 h-4" strokeWidth={1.7} />
              <span>Giao diện</span>
            </button>
            {showTheme && (
              <>
                <div role="presentation" className="fixed inset-0 z-40" onClick={() => setShowTheme(false)} />
                <div className="absolute right-0 top-full mt-2 z-50 w-[332px] max-h-[82vh] overflow-y-auto rounded-3xl bg-azota-card border border-azota-border p-5 shadow-2xl">
                  {renderThemeControls(true)}
                </div>
              </>
            )}
          </div>
        </nav>
      )}

      {/* Desktop Left Rail / Right Rail / Expanded Left Sidebar */}
      {!isTopBar && (
      <aside
        className={`hidden md:flex ${sideWidthClass} shrink-0 bg-azota-rail flex-col ${
          isExpandedSidebar ? "items-stretch px-2.5" : "items-center"
        } pt-4 pb-4 sticky top-0 h-screen z-30 select-none overflow-visible transition-[width] duration-200`}
      >
        <div
          className={`mb-5 flex items-center ${
            isExpandedSidebar ? "justify-between px-1.5" : "justify-center"
          }`}
        >
          <Link
            href="/"
            className="flex items-center gap-2.5 group"
            title="Epiozota"
          >
            <span className="flex items-center justify-center w-10 h-10 rounded-[13px] bg-black/30 group-hover:bg-black/45 border border-white/15 transition shrink-0">
              <BrandLogo className="w-9 h-9" />
            </span>
            {isExpandedSidebar && (
              <span className="text-base font-bold tracking-tight text-white truncate">
                Epiozota
              </span>
            )}
          </Link>
          {isExpandedSidebar && (
            <button
              type="button"
              onClick={() => updatePrefs({ sidebarCollapsed: true })}
              title="Thu gọn thanh bên"
              aria-label="Thu gọn thanh bên"
              className="w-8 h-8 rounded-lg text-white/70 hover:text-white hover:bg-white/10 inline-flex items-center justify-center transition"
            >
              <PanelLeftClose className="w-4 h-4" />
            </button>
          )}
        </div>

        <nav
          aria-label="Điều hướng chính"
          className={`flex flex-col gap-1 flex-1 w-full ${
            isExpandedSidebar
              ? "px-0 overflow-y-auto no-scrollbar"
              : isRightRail
                ? "pr-2.5"
                : "pl-2.5"
          }`}
        >
          {navItems.map((item) => {
            const Icon = item.icon;
            if (isExpandedSidebar) {
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  title={item.label}
                  className={`h-10 w-full px-3 rounded-xl flex items-center gap-3 text-xs font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60 ${
                    item.active
                      ? "bg-azota-canvas text-azota-purple font-semibold shadow-sm"
                      : "text-white/75 hover:text-white hover:bg-white/[0.08]"
                  }`}
                >
                  <Icon className="w-[18px] h-[18px] shrink-0" strokeWidth={item.active ? 2.1 : 1.7} />
                  <span className="truncate">{item.label}</span>
                </Link>
              );
            }
            return (
              <Link
                key={item.href}
                href={item.href}
                title={item.label}
                aria-label={item.label}
                className={`h-11 w-full flex items-center justify-center ${
                  isRightRail ? "pl-2.5" : "pr-2.5"
                } transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60 ${
                  item.active
                    ? isRightRail
                      ? "rail-item-active-right"
                      : "rail-item-active"
                    : `text-white/70 hover:text-white ${
                        isRightRail ? "rounded-r-2xl" : "rounded-l-2xl"
                      } hover:bg-white/[0.06]`
                }`}
              >
                <Icon className="w-[21px] h-[21px]" strokeWidth={item.active ? 2.1 : 1.7} />
              </Link>
            );
          })}
        </nav>

        {/* Bottom controls: expand button (when collapsed sidebar) + Theme popover trigger */}
        <div
          className={`relative w-full flex ${
            isExpandedSidebar ? "items-center justify-between px-1" : "flex-col items-center gap-1"
          } pt-3`}
        >
          {prefs.navPosition === "left-sidebar" && prefs.sidebarCollapsed && (
            <button
              type="button"
              onClick={() => updatePrefs({ sidebarCollapsed: false })}
              title="Mở rộng thanh bên"
              aria-label="Mở rộng thanh bên"
              className="w-10 h-10 rounded-xl flex items-center justify-center text-white/70 hover:text-white hover:bg-white/10 transition"
            >
              <PanelLeftOpen className="w-[19px] h-[19px]" strokeWidth={1.7} />
            </button>
          )}
          <button
            type="button"
            onClick={() => setShowTheme((v) => !v)}
            title="Tùy chỉnh giao diện"
            aria-label="Tùy chỉnh giao diện"
            className={`${
              isExpandedSidebar ? "h-10 px-3 w-full justify-start gap-2.5 text-xs font-medium" : "w-10 h-10 justify-center"
            } rounded-xl flex items-center transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60 ${
              showTheme
                ? "bg-white/15 text-white"
                : "text-white/75 hover:text-white hover:bg-white/10"
            }`}
          >
            <Palette className="w-[19px] h-[19px] shrink-0" strokeWidth={1.7} />
            {isExpandedSidebar && <span>Bảng màu &amp; Giao diện</span>}
          </button>

          {showTheme && (
            <>
              <div role="presentation" className="fixed inset-0 z-40" onClick={() => setShowTheme(false)} />
              <div
                className={`absolute ${popoverPosClass} z-50 w-[332px] max-h-[82vh] overflow-y-auto rounded-3xl bg-azota-card border border-azota-border p-5 shadow-2xl`}
              >
                {renderThemeControls(true)}
              </div>
            </>
          )}

          {/* Exact Azota-style Christmas bottom rail artwork (shown on narrow rails) */}
          {festiveMode && !isExpandedSidebar && (
            <>
              <div className="pointer-events-none absolute -top-24 left-0 right-0 h-28 overflow-hidden">
                <svg viewBox="0 0 74 110" className="w-full h-full" fill="none">
                  <path d="M18 14L19.5 18L23.5 19.5L19.5 21L18 25L16.5 21L12.5 19.5L16.5 18L18 14Z" fill="rgba(255,255,255,0.85)" />
                  <path d="M24 23L25 25.5L27.5 26.5L25 27.5L24 30L23 27.5L20.5 26.5L23 25.5L24 23Z" fill="rgba(255,255,255,0.6)" />
                  <path d="M18 58L19.5 62L23.5 63.5L19.5 65L18 69L16.5 65L12.5 63.5L16.5 62L18 58Z" fill="rgba(255,255,255,0.85)" />
                  <path d="M24 67L25 69.5L27.5 70.5L25 71.5L24 74L23 71.5L20.5 70.5L23 69.5L24 67Z" fill="rgba(255,255,255,0.6)" />
                  <circle cx="48" cy="24" r="1.1" fill="rgba(255,255,255,0.65)" />
                  <circle cx="62" cy="18" r="1.3" fill="rgba(255,255,255,0.75)" />
                  <circle cx="56" cy="36" r="0.9" fill="rgba(255,255,255,0.5)" />
                  <circle cx="10" cy="40" r="1.2" fill="rgba(255,255,255,0.65)" />
                  <circle cx="46" cy="72" r="1.1" fill="rgba(255,255,255,0.6)" />
                  <circle cx="63" cy="64" r="1.2" fill="rgba(255,255,255,0.7)" />
                  <circle cx="58" cy="80" r="0.9" fill="rgba(255,255,255,0.55)" />
                  <circle cx="12" cy="92" r="1.0" fill="rgba(255,255,255,0.5)" />
                  <line x1="16" y1="96" x2="58" y2="96" stroke="rgba(255,255,255,0.18)" strokeWidth="0.8" />
                </svg>
              </div>
              <svg
                viewBox="0 0 112 72"
                className={`pointer-events-none absolute -bottom-4 ${
                  isRightRail ? "right-0 -scale-x-100" : "left-0"
                } w-[112px] h-[72px] z-10`}
                fill="none"
              >
                <g fill="rgba(255,255,255,0.2)">
                  <polygon points="24,10 17,24 31,24" />
                  <polygon points="24,20 14,38 34,38" />
                  <polygon points="24,31 11,54 37,54" />
                </g>
                <g fill="rgba(255,255,255,0.12)">
                  <polygon points="10,28 5,38 15,38" />
                  <polygon points="10,35 3,47 17,47" />
                  <polygon points="10,43 1,56 19,56" />
                </g>
                <g fill="rgba(255,255,255,0.13)">
                  <polygon points="36,34 32,42 40,42" />
                  <polygon points="36,40 30,50 42,50" />
                  <polygon points="36,47 28,58 44,58" />
                </g>
                <g fill="rgba(255,255,255,0.14)">
                  <polygon points="48,30 43,40 53,40" />
                  <polygon points="48,38 41,50 55,50" />
                  <polygon points="48,46 39,59 57,59" />
                </g>
                <g fill="rgba(255,255,255,0.19)">
                  <polygon points="65,18 59,30 71,30" />
                  <polygon points="65,27 56,42 74,42" />
                  <polygon points="65,37 53,58 77,58" />
                </g>
                <path
                  d="M0 53C10 46 22 48 34 54C46 60 56 48 70 50C84 52 98 62 112 72"
                  stroke="#bae6fd"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  fill="none"
                />
                <path
                  d="M0 54C10 47 22 49 34 55C46 61 56 49 70 51C84 53 98 63 112 72H0V54Z"
                  fill="#ffffff"
                />
              </svg>
            </>
          )}
        </div>
      </aside>
      )}

      {/* Subtle falling snow overlay when Christmas mode is ON */}
      {festiveMode && (
        <div className="pointer-events-none fixed inset-0 z-40 overflow-hidden" aria-hidden="true">
          {[
            { l: "4%", d: "9s", dl: "0s", s: "10px" },
            { l: "12%", d: "13s", dl: "-2s", s: "8px" },
            { l: "21%", d: "11s", dl: "-4s", s: "12px" },
            { l: "33%", d: "14s", dl: "-1s", s: "9px" },
            { l: "45%", d: "10s", dl: "-5s", s: "11px" },
            { l: "58%", d: "12s", dl: "-3s", s: "8px" },
            { l: "69%", d: "15s", dl: "-6s", s: "12px" },
            { l: "78%", d: "11s", dl: "-2s", s: "9px" },
            { l: "88%", d: "13s", dl: "-4s", s: "10px" },
            { l: "94%", d: "9.5s", dl: "-1s", s: "8px" },
          ].map((f, i) => (
            <span
              key={i}
              className="epio-snowflake"
              style={{
                left: f.l,
                fontSize: f.s,
                animationDuration: f.d,
                animationDelay: f.dl,
              }}
            >
              ❄
            </span>
          ))}
        </div>
      )}

      {/* Main container with dynamic rounded corners matching active nav mode */}
      <div className={`flex-1 flex flex-col min-w-0 ${mainOuterPadClass} bg-azota-canvas md:bg-azota-rail`}>
        <div
          className={`flex-1 flex flex-col min-w-0 bg-azota-canvas ${mainCardRadiusClass} md:border md:border-white/[0.06] overflow-x-clip md:shadow-card`}
        >
          {/* Topbar */}
          <header
            className={`h-[56px] md:h-[64px] shrink-0 px-3 sm:px-6 bg-azota-canvas/95 backdrop-blur border-b border-azota-borderSubtle/80 ${headerRadiusClass} flex items-center justify-between gap-2 sm:gap-4 sticky ${
              isTopBar ? "top-0 md:top-[54px]" : "top-0"
            } z-20`}
          >
            <div className="flex items-center gap-2 sm:gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setMobileNavOpen(true)}
                className="md:hidden p-2 -ml-1 rounded-xl text-azota-text hover:bg-azota-pill transition shrink-0"
                aria-label="Mở menu điều hướng"
              >
                <Menu className="w-5 h-5" />
              </button>
              {backHref ? (
                <Link
                  href={backHref}
                  className="inline-flex items-center gap-1.5 text-sm font-medium text-azota-text hover:text-azota-purple transition truncate"
                >
                  <span>&lt;</span>
                  <span className="truncate">{backLabel}</span>
                </Link>
              ) : (
                <Link href="/" className="inline-flex items-center gap-2 min-w-0">
                  <span className="md:hidden w-9 h-9 rounded-lg bg-azota-purple flex items-center justify-center shrink-0">
                    <BrandLogo className="w-5 h-5" />
                  </span>
                  <span className="text-base font-bold tracking-tight text-azota-text truncate">
                    Epiozota
                  </span>
                </Link>
              )}
            </div>

            {headerCenter && <div className="hidden md:flex items-center">{headerCenter}</div>}

            <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
              <button
                type="button"
                onClick={() => setShowSearch(true)}
                className="hidden md:flex items-center gap-2.5 h-9 px-3.5 rounded-xl bg-azota-card/80 hover:bg-azota-card border border-azota-border/80 text-xs text-azota-muted hover:text-azota-text transition w-64"
                title="Tra cứu nhanh (Ctrl + K)"
              >
                <Search className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate flex-1 text-left">
                  {isStudent ? "Tìm bài, khóa học, giáo viên..." : "Tra cứu mã đề, link đề..."}
                </span>
                <kbd className="px-1.5 py-0.5 rounded-md bg-azota-canvas border border-azota-borderSubtle text-[10px] font-mono text-azota-muted">
                  Ctrl K
                </kbd>
              </button>
              <button
                type="button"
                onClick={() => setShowSearch(true)}
                className="md:hidden p-2 rounded-xl text-azota-muted hover:text-azota-text hover:bg-azota-pill transition"
                title="Tra cứu nhanh"
                aria-label="Tra cứu nhanh"
              >
                <Search className="w-[18px] h-[18px]" />
              </button>

              <button
                type="button"
                onClick={() => setShowMobileTheme(true)}
                className="md:hidden p-2 rounded-xl text-azota-muted hover:text-azota-text hover:bg-azota-pill transition"
                title="Tùy chỉnh giao diện"
                aria-label="Tùy chỉnh giao diện"
              >
                <Palette className="w-[18px] h-[18px]" />
              </button>

              {user?.role !== "student" && (
                <Link
                  href="/exams/new"
                  className="hidden sm:inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg bg-azota-purple hover:bg-azota-purpleHover text-xs font-semibold shadow-glowPurple transition"
                  style={{ color: "#ffffff" }}
                >
                  <FilePlus2 className="w-3.5 h-3.5" />
                  <span>Tạo đề thi</span>
                </Link>
              )}

              <NotificationBell user={user} />

              {user ? (
                <div className="relative">
                  <button
                    onClick={() => setMenuOpen((v) => !v)}
                    className="flex items-center gap-2 pl-1 pr-1.5 sm:pr-2 py-1 rounded-xl hover:bg-azota-pill/60 border border-transparent hover:border-azota-borderSubtle transition"
                  >
                    {user.avatar_url ? (
                      <img
                        src={user.avatar_url}
                        alt={user.display_name}
                        className="w-8 h-8 rounded-full border border-purple-400/50 object-cover"
                      />
                    ) : (
                      <div
                        className="w-8 h-8 rounded-full bg-azota-purple flex items-center justify-center text-xs font-bold"
                        style={{ color: "#ffffff" }}
                      >
                        {user.display_name.slice(0, 1).toUpperCase()}
                      </div>
                    )}
                    <div className="text-left hidden sm:block leading-tight">
                      <div className="text-sm font-semibold text-azota-text max-w-[140px] truncate">
                        {user.display_name}
                      </div>
                      <div className="text-[11px] text-azota-muted">
                        {user.role === "student" ? "Học sinh" : "Giáo viên"}
                      </div>
                    </div>
                    <ChevronDown className="hidden sm:block w-4 h-4 text-azota-muted" />
                  </button>

                  {menuOpen && (
                    <div className="absolute right-0 mt-2 w-60 rounded-2xl bg-azota-card border border-azota-border shadow-2xl py-2 z-50">
                      <div className="px-4 py-2 border-b border-azota-borderSubtle text-xs text-azota-muted truncate">
                        {user.email}
                      </div>
                      {user.role === "student" ? (
                        <>
                          <button
                            type="button"
                            disabled={switchingMode}
                            onClick={onClickEnterTeacher}
                            className="w-full flex items-center gap-2.5 px-4 py-2 text-sm font-medium text-azota-purple hover:bg-azota-cardHover disabled:opacity-50"
                          >
                            <Users className="w-4 h-4" /> Vào màn giáo viên
                          </button>
                          <Link
                            href="/account"
                            onClick={() => setMenuOpen(false)}
                            className="flex items-center gap-2.5 px-4 py-2 text-sm text-azota-text hover:bg-azota-cardHover"
                          >
                            <UserIcon className="w-4 h-4 text-azota-muted" /> Trang cá nhân
                          </Link>
                          <Link
                            href="/student/assigned"
                            onClick={() => setMenuOpen(false)}
                            className="flex items-center gap-2.5 px-4 py-2 text-sm text-azota-text hover:bg-azota-cardHover"
                          >
                            <ClipboardList className="w-4 h-4 text-azota-muted" /> Được giao
                          </Link>
                          <Link
                            href="/history"
                            onClick={() => setMenuOpen(false)}
                            className="flex items-center gap-2.5 px-4 py-2 text-sm text-azota-text hover:bg-azota-cardHover"
                          >
                            <History className="w-4 h-4 text-azota-muted" /> Lịch sử làm bài
                          </Link>
                        </>
                      ) : (
                        <>
                          <Link
                            href="/account"
                            onClick={() => setMenuOpen(false)}
                            className="flex items-center gap-2.5 px-4 py-2 text-sm text-azota-text hover:bg-azota-cardHover"
                          >
                            <UserIcon className="w-4 h-4 text-azota-muted" /> Tài khoản
                          </Link>
                          <button
                            type="button"
                            disabled={switchingMode}
                            onClick={() => void handleSwitchMode("student")}
                            className="w-full flex items-center gap-2.5 px-4 py-2 text-sm font-medium text-azota-purple hover:bg-azota-cardHover disabled:opacity-50"
                          >
                            <BookOpen className="w-4 h-4" /> Vào màn học sinh
                          </button>
                          {user.is_admin ? (
                            <Link
                              href="/admin"
                              onClick={() => setMenuOpen(false)}
                              className="flex items-center gap-2.5 px-4 py-2 text-sm font-medium text-amber-400 hover:bg-azota-cardHover"
                            >
                              <Shield className="w-4 h-4" /> Quản trị (Admin)
                            </Link>
                          ) : (
                            <button
                              type="button"
                              disabled={switchingMode}
                              onClick={() =>
                                void handleSwitchMode("student", { revoke_teacher: true })
                              }
                              className="w-full flex items-center gap-2.5 px-4 py-2 text-sm text-azota-muted hover:bg-azota-cardHover disabled:opacity-50"
                            >
                              <KeyRound className="w-4 h-4" /> Bỏ quyền giáo viên
                            </button>
                          )}
                          <Link
                            href="/exams"
                            onClick={() => setMenuOpen(false)}
                            className="flex items-center gap-2.5 px-4 py-2 text-sm text-azota-text hover:bg-azota-cardHover"
                          >
                            <ClipboardList className="w-4 h-4 text-azota-muted" /> Đề thi của tôi
                          </Link>
                          <Link
                            href="/history"
                            onClick={() => setMenuOpen(false)}
                            className="flex items-center gap-2.5 px-4 py-2 text-sm text-azota-text hover:bg-azota-cardHover"
                          >
                            <History className="w-4 h-4 text-azota-muted" /> Lịch sử làm bài
                          </Link>
                          <Link
                            href="/account?tab=password"
                            onClick={() => setMenuOpen(false)}
                            className="flex items-center gap-2.5 px-4 py-2 text-sm text-azota-text hover:bg-azota-cardHover"
                          >
                            <KeyRound className="w-4 h-4 text-azota-muted" /> Đổi mật khẩu
                          </Link>
                          <Link
                            href="/account?tab=units"
                            onClick={() => setMenuOpen(false)}
                            className="flex items-center gap-2.5 px-4 py-2 text-sm text-azota-text hover:bg-azota-cardHover"
                          >
                            <Settings className="w-4 h-4 text-azota-muted" /> Đơn vị đo
                          </Link>
                        </>
                      )}
                      <button
                        onClick={() => {
                          setMenuOpen(false);
                          setShowShortcuts(true);
                        }}
                        className="w-full flex items-center gap-2.5 px-4 py-2 text-sm text-azota-text hover:bg-azota-cardHover"
                      >
                        <Keyboard className="w-4 h-4 text-azota-muted" /> Phím tắt (?)
                      </button>
                      <button
                        onClick={() => {
                          setMenuOpen(false);
                          window.location.reload();
                        }}
                        className="w-full flex items-center gap-2.5 px-4 py-2 text-sm text-azota-text hover:bg-azota-cardHover"
                      >
                        <RefreshCw className="w-4 h-4 text-azota-muted" /> Refresh
                      </button>
                      <div className="my-1 border-t border-azota-borderSubtle" />
                      <button
                        onClick={handleLogout}
                        className="w-full flex items-center gap-2.5 px-4 py-2 text-sm text-rose-400 hover:bg-azota-cardHover"
                      >
                        <LogOut className="w-4 h-4" /> Đăng xuất
                      </button>
                    </div>
                  )}
                </div>
              ) : (
                <button
                  onClick={() => setShowAuth(true)}
                  className="inline-flex items-center gap-1.5 sm:gap-2 h-9 px-2.5 sm:px-3.5 rounded-lg bg-azota-card hover:bg-azota-cardHover border border-azota-border text-xs sm:text-sm font-medium text-azota-text transition"
                >
                  <UserIcon className="w-4 h-4 text-azota-muted" />
                  <span className="hidden sm:inline">Đăng nhập</span>
                </button>
              )}
            </div>
          </header>

          <main className="flex-1 min-w-0 pb-20 md:pb-0">
            {announcementBanner && announcementBanner !== dismissedBanner && (
              <div className="max-w-6xl mx-auto px-3.5 sm:px-6 pt-3">
                <div className="rounded-xl bg-azota-purple/15 border border-azota-purple/35 px-4 py-2 text-xs text-azota-text flex items-center justify-between gap-3">
                  <span className="truncate">{announcementBanner}</span>
                  <button
                    type="button"
                    onClick={() => setDismissedBanner(announcementBanner)}
                    className="text-azota-muted hover:text-azota-text font-semibold shrink-0"
                  >
                    Đóng
                  </button>
                </div>
              </div>
            )}
            {authErrorMsg && (
              <div className="max-w-4xl mx-auto px-3.5 sm:px-6 pt-4">
                <div className="rounded-2xl bg-rose-500/15 border border-rose-500/30 px-4 py-2.5 text-xs text-rose-700 dark:text-rose-300 flex items-center justify-between gap-3">
                  <span>{authErrorMsg}</span>
                  <button
                    type="button"
                    onClick={() => setAuthErrorMsg("")}
                    className="text-rose-700 dark:text-rose-300 hover:text-azota-text font-semibold shrink-0"
                  >
                    Đóng
                  </button>
                </div>
              </div>
            )}
            {isStudent && isTeacherOnlyPath ? (
              <div className="max-w-lg mx-auto px-4 py-16">
                <div className="rounded-2xl bg-azota-card border border-azota-border p-8 text-center space-y-4 shadow-card">
                  <div className="w-12 h-12 rounded-2xl bg-azota-purple/15 text-azota-purple flex items-center justify-center mx-auto">
                    <Shield className="w-6 h-6" />
                  </div>
                  <div className="space-y-1.5">
                    <h2 className="text-lg font-bold text-azota-text">Khu vực dành cho Giáo viên</h2>
                    <p className="text-xs text-azota-muted leading-relaxed">
                      Bạn đang ở chế độ Học sinh nên không thể truy cập trang quản lý này. Hãy quay lại trang chủ học sinh hoặc chuyển sang màn giáo viên.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
                    <Link
                      href="/"
                      className="h-9 px-4 rounded-xl bg-azota-pill hover:bg-azota-cardHover border border-azota-border text-xs font-semibold text-azota-text inline-flex items-center justify-center"
                    >
                      Về trang chủ học sinh
                    </Link>
                    <button
                      type="button"
                      onClick={onClickEnterTeacher}
                      disabled={switchingMode}
                      className="h-9 px-4 rounded-xl bg-azota-purple hover:bg-azota-purpleHover text-xs font-semibold inline-flex items-center justify-center disabled:opacity-60"
                      style={{ color: "#ffffff" }}
                    >
                      Vào màn giáo viên
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              children
            )}
          </main>
        </div>
      </div>

      {/* Azota Mobile Bottom Navigation Bar */}
      <nav
        aria-label="Điều hướng di động"
        className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-azota-card/95 backdrop-blur border-t border-azota-borderSubtle"
        style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
      >
        <div className="grid grid-cols-5 h-16 px-1">
          {mobileBottomItems.map((item) => {
            const Icon = item.icon;
            return (
              <Link
                key={`mob-${item.href}`}
                href={item.href}
                className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium transition rounded-xl my-1 ${
                  item.active ? "text-azota-purple font-semibold" : "text-azota-muted hover:text-azota-text"
                }`}
              >
                <span
                  className={`flex items-center justify-center w-9 h-6 rounded-full transition ${
                    item.active ? "bg-azota-purple/15" : ""
                  }`}
                >
                  <Icon className="w-[18px] h-[18px]" strokeWidth={item.active ? 2.2 : 1.7} />
                </span>
                <span className="truncate max-w-full px-0.5">{item.label}</span>
              </Link>
            );
          })}
          {!isStudent && (
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              className="flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium text-azota-muted hover:text-azota-text transition rounded-xl my-1"
            >
              <span className="flex items-center justify-center w-9 h-6 rounded-full">
                <Menu className="w-[18px] h-[18px]" strokeWidth={1.7} />
              </span>
              <span>Thêm</span>
            </button>
          )}
        </div>
      </nav>

      {/* Mobile Vaul Navigation Drawer */}
      <Drawer.Root open={mobileNavOpen} onOpenChange={setMobileNavOpen} direction="left">
        <Drawer.Portal>
          <Drawer.Overlay className="fixed inset-0 z-50 bg-black/60 " />
          <Drawer.Content className="fixed inset-y-0 left-0 z-50 w-[290px] max-w-[85vw] bg-azota-card border-r border-azota-border flex flex-col focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-azota-blue shadow-2xl">
            <Drawer.Title className="sr-only">Menu điều hướng Epiozota</Drawer.Title>
            <div className="h-[58px] px-4 border-b border-azota-borderSubtle flex items-center justify-between gap-2 shrink-0">
              <Link
                href="/"
                onClick={() => setMobileNavOpen(false)}
                className="inline-flex items-center gap-2.5"
              >
                <BrandLogo className="w-9 h-9" />
                <span className="text-base font-bold text-azota-text">Epiozota</span>
              </Link>
              <button
                type="button"
                onClick={() => setMobileNavOpen(false)}
                className="p-1.5 rounded-xl text-azota-muted hover:text-azota-text hover:bg-azota-pill"
                aria-label="Đóng menu"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-3 space-y-3">
              {user && (
                <div className="rounded-2xl bg-azota-canvas border border-azota-borderSubtle p-3 flex items-center gap-3">
                  <div
                    className="w-9 h-9 rounded-full bg-azota-purple flex items-center justify-center text-sm font-bold shrink-0"
                    style={{ color: "#ffffff" }}
                  >
                    {user.display_name.slice(0, 1).toUpperCase()}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-semibold text-azota-text truncate">
                      {user.display_name}
                    </div>
                    <div className="text-[11px] text-azota-muted">
                      {user.role === "student" ? "Chế độ Học sinh" : "Chế độ Giáo viên"}
                    </div>
                  </div>
                </div>
              )}

              {user?.role !== "student" && (
                <Link
                  href="/exams/new"
                  onClick={() => setMobileNavOpen(false)}
                  className="w-full h-10 rounded-xl bg-azota-purple hover:bg-azota-purpleHover text-sm font-semibold flex items-center justify-center gap-2 shadow-glowPurple"
                  style={{ color: "#ffffff" }}
                >
                  <FilePlus2 className="w-4 h-4" />
                  <span>Tạo đề thi mới</span>
                </Link>
              )}

              <div className="space-y-1">
                {navItems.map((item) => {
                  const Icon = item.icon;
                  return (
                    <Link
                      key={`drawer-${item.href}`}
                      href={item.href}
                      onClick={() => setMobileNavOpen(false)}
                      className={`flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition ${
                        item.active
                          ? "bg-azota-purple/15 text-azota-purple font-semibold"
                          : "text-azota-text hover:bg-azota-pill"
                      }`}
                    >
                      <Icon className="w-[18px] h-[18px] shrink-0" />
                      <span className="truncate">{item.label}</span>
                    </Link>
                  );
                })}
              </div>

              <div className="pt-2 border-t border-azota-borderSubtle space-y-1">
                <button
                  type="button"
                  onClick={() => {
                    setMobileNavOpen(false);
                    setShowMobileTheme(true);
                  }}
                  className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium text-azota-text hover:bg-azota-pill"
                >
                  <Palette className="w-[18px] h-[18px] text-azota-purple shrink-0" />
                  <span>Tùy chỉnh giao diện</span>
                </button>
                {user && user.role === "student" && (
                  <button
                    type="button"
                    disabled={switchingMode}
                    onClick={() => {
                      setMobileNavOpen(false);
                      onClickEnterTeacher();
                    }}
                    className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium text-azota-purple hover:bg-azota-pill"
                  >
                    <Users className="w-[18px] h-[18px] shrink-0" />
                    <span>Vào màn giáo viên</span>
                  </button>
                )}
                {user && user.role !== "student" && (
                  <button
                    type="button"
                    disabled={switchingMode}
                    onClick={() => {
                      setMobileNavOpen(false);
                      void handleSwitchMode("student");
                    }}
                    className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium text-azota-purple hover:bg-azota-pill"
                  >
                    <BookOpen className="w-[18px] h-[18px] shrink-0" />
                    <span>Vào màn học sinh</span>
                  </button>
                )}
              </div>
            </div>

            {user ? (
              <div className="p-3 border-t border-azota-borderSubtle">
                <button
                  type="button"
                  onClick={() => {
                    setMobileNavOpen(false);
                    void handleLogout();
                  }}
                  className="w-full flex items-center justify-center gap-2 h-10 rounded-xl bg-rose-500/10 border border-rose-500/25 text-sm font-medium text-rose-400"
                >
                  <LogOut className="w-4 h-4" />
                  <span>Đăng xuất</span>
                </button>
              </div>
            ) : (
              <div className="p-3 border-t border-azota-borderSubtle">
                <button
                  type="button"
                  onClick={() => {
                    setMobileNavOpen(false);
                    setShowAuth(true);
                  }}
                  className="w-full h-10 rounded-xl bg-azota-purple text-sm font-semibold"
                  style={{ color: "#ffffff" }}
                >
                  Đăng nhập
                </button>
              </div>
            )}
          </Drawer.Content>
        </Drawer.Portal>
      </Drawer.Root>

      {/* Mobile Vaul Theme Bottom Sheet */}
      <Drawer.Root open={showMobileTheme} onOpenChange={setShowMobileTheme}>
        <Drawer.Portal>
          <Drawer.Overlay className="fixed inset-0 z-50 bg-black/60 " />
          <Drawer.Content className="fixed inset-x-0 bottom-0 z-50 max-h-[85vh] rounded-t-3xl bg-azota-card border-t border-azota-border flex flex-col focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-azota-blue shadow-2xl">
            <div className="mx-auto mt-3 mb-1 h-1.5 w-12 rounded-full bg-azota-border" />
            <div className="px-5 py-2 border-b border-azota-borderSubtle flex items-center justify-between">
              <Drawer.Title className="text-sm font-bold text-azota-text">
                Tùy chỉnh giao diện
              </Drawer.Title>
              <button
                type="button"
                onClick={() => setShowMobileTheme(false)}
                className="p-1.5 rounded-lg text-azota-muted hover:text-azota-text hover:bg-azota-pill"
                aria-label="Đóng"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="overflow-y-auto px-5 py-4 pb-8">{renderThemeControls()}</div>
          </Drawer.Content>
        </Drawer.Portal>
      </Drawer.Root>

      {showSearch && (
        <QuickSearchModal
          onClose={() => setShowSearch(false)}
          isStudent={isStudent}
          isAdmin={Boolean(user?.is_admin)}
        />
      )}

      {showShortcuts && (
        <div role="presentation"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60  p-4"
          onClick={() => setShowShortcuts(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl bg-azota-card border border-azota-border p-6 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-azota-text flex items-center gap-2">
                <Keyboard className="w-4 h-4 text-azota-purple" />
                <span>Phím tắt nhanh</span>
              </h3>
              <button
                type="button"
                onClick={() => setShowShortcuts(false)}
                className="p-1 text-azota-muted hover:text-azota-text"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="divide-y divide-azota-borderSubtle text-xs">
              {[
                { key: "Ctrl + K", desc: "Tìm kiếm & hành động nhanh" },
                { key: "?", desc: "Mở / đóng bảng phím tắt này" },
                { key: "Ctrl + S", desc: "Lưu nháp nhanh trong Editor" },
                { key: "A-D / 1-4", desc: "Chọn đáp án trắc nghiệm trong phòng thi" },
                { key: "← / →", desc: "Chuyển câu trước / sau trong phòng thi" },
                { key: "F", desc: "Cắm cờ / bỏ cắm cờ câu hỏi" },
                { key: "C", desc: "Mở / ẩn máy tính Casio khi làm bài" },
                { key: "Esc", desc: "Đóng hộp thoại đang mở" },
              ].map((s) => (
                <div key={s.key} className="py-2.5 flex items-center justify-between gap-3">
                  <span className="text-azota-muted">{s.desc}</span>
                  <kbd className="px-2 py-0.5 rounded-md bg-azota-canvas border border-azota-border font-mono text-[11px] font-semibold text-azota-text shrink-0">
                    {s.key}
                  </kbd>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {showAuth && (
        <AuthModal
          onClose={() => setShowAuth(false)}
          onSuccess={(u) => {
            setUser(u);
            setShowAuth(false);
            router.refresh();
          }}
        />
      )}

      {showTeacherUnlockModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65  p-4">
          <div className="w-full max-w-md rounded-2xl bg-azota-card border border-azota-border p-6 shadow-2xl space-y-4">
            <div className="space-y-1">
              <h3 className="text-lg font-bold text-azota-text">Bật chế độ Giáo viên</h3>
              <p className="text-xs text-azota-muted">
                Nhập mã mời giáo viên để mở khóa quyền tạo đề, giao bài tập và quản lý lớp. Sau khi bật, bạn có thể chuyển qua lại giữa màn Giáo viên và Học sinh ngay lập tức.
              </p>
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void handleSwitchMode("teacher", { invite_code: teacherInviteCode });
              }}
              className="space-y-3"
            >
              <input
                required
                autoFocus
                value={teacherInviteCode}
                onChange={(e) => setTeacherInviteCode(e.target.value)}
                placeholder="Nhập mã mời giáo viên..."
                className="w-full h-10 rounded-xl bg-azota-canvas border border-azota-border px-3 text-sm font-mono text-azota-text focus:outline-none focus:border-azota-purple"
              />
              {teacherUnlockError && (
                <div className="rounded-lg bg-rose-500/15 border border-rose-500/30 px-3 py-2 text-xs text-rose-400">
                  {teacherUnlockError}
                </div>
              )}
              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setShowTeacherUnlockModal(false)}
                  className="h-9 px-4 rounded-xl bg-azota-pill border border-azota-border text-xs font-medium text-azota-text hover:bg-azota-cardHover"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={switchingMode}
                  className="h-9 px-4 rounded-xl bg-azota-purple hover:bg-azota-purpleHover disabled:opacity-60 text-xs font-semibold text-white"
                  style={{ color: "#ffffff" }}
                >
                  {switchingMode ? "Đang xác nhận..." : "Kích hoạt & Chuyển"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
