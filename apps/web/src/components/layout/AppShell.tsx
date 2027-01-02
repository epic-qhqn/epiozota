"use client";

import {
  Bell,
  BookOpen,
  Calculator,
  ChevronDown,
  ClipboardList,
  FilePlus2,
  FileText,
  FolderOpen,
  History,
  Home,
  KeyRound,
  Landmark,
  Layers,
  LogOut,
  MessageSquare,
  Palette,
  RefreshCw,
  Search,
  Settings,
  Shield,
  User as UserIcon,
  Users,
} from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import React, { useEffect, useState } from "react";
import type { UserDTO } from "@/lib/types";
import { AuthModal } from "../auth/AuthModal";
import { BrandLogo } from "./BrandLogo";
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
  const [showTheme, setShowTheme] = useState(false);
  const [uiScale, setUiScale] = useState<"md" | "lg">("md");
  const [uiBorder, setUiBorder] = useState<"soft" | "md" | "strong">("md");
  const [uiContrast, setUiContrast] = useState<"normal" | "high">("normal");
  const [uiWidth, setUiWidth] = useState<"boxed" | "full">("boxed");
  const [festiveMode, setFestiveMode] = useState<boolean>(false);
  const [uiTheme, setUiTheme] = useState<"light" | "dark" | "system">("dark");
  const [accentHex, setAccentHex] = useState("#7c3aed");
  const [authErrorMsg, setAuthErrorMsg] = useState<string>("");
  const [switchingMode, setSwitchingMode] = useState(false);
  const [showTeacherUnlockModal, setShowTeacherUnlockModal] = useState(false);
  const [teacherInviteCode, setTeacherInviteCode] = useState("");
  const [teacherUnlockError, setTeacherUnlockError] = useState("");

  const resolveAndApplyTheme = (mode: "light" | "dark" | "system") => {
    const resolved =
      mode === "system"
        ? typeof window !== "undefined" && window.matchMedia("(prefers-color-scheme: light)").matches
          ? "light"
          : "dark"
        : mode;
    document.documentElement.dataset.theme = resolved;
  };

  useEffect(() => {
    fetch("/api/auth/me")
      .then((r) => r.json())
      .then((d) => setUser(d.user || null))
      .catch(() => {});
  }, [pathname]);

  useEffect(() => {
    try {
      const th = (localStorage.getItem("epio_ui_theme") as "light" | "dark" | "system") || "dark";
      const s = (localStorage.getItem("epio_ui_scale") as "md" | "lg") || "md";
      const b = (localStorage.getItem("epio_ui_border") as "soft" | "md" | "strong") || "md";
      const ct = (localStorage.getItem("epio_ui_contrast") as "normal" | "high") || "normal";
      const w = (localStorage.getItem("epio_ui_width") as "boxed" | "full") || "boxed";
      const fm = localStorage.getItem("epio_ui_festive") === "1";
      const a = localStorage.getItem("epio_ui_accent") || "#7c3aed";
      setUiTheme(th);
      resolveAndApplyTheme(th);
      setUiScale(s);
      setUiBorder(b);
      setUiContrast(ct);
      setUiWidth(w);
      setFestiveMode(fm);
      setAccentHex(a);
      document.documentElement.dataset.uiScale = s;
      document.documentElement.dataset.uiBorder = b;
      document.documentElement.dataset.uiContrast = ct;
      document.documentElement.dataset.uiWidth = w;
      applyAccentTokens(a);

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
        };
        setAuthErrorMsg(map[errCode] || "Không thể đăng nhập bằng Google.");
      }
    } catch {}
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setShowSearch(true);
      } else if (e.key === "Escape") {
        setShowSearch(false);
        setShowTheme(false);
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

  const hexToRgbTuple = (hex: string, darken = 0): string => {
    const clean = hex.replace("#", "");
    if (clean.length !== 6) return "124 58 237";
    const clamp = (n: number) => Math.max(0, Math.min(255, Math.round(n)));
    const r = clamp(parseInt(clean.slice(0, 2), 16) * (1 - darken));
    const g = clamp(parseInt(clean.slice(2, 4), 16) * (1 - darken));
    const b = clamp(parseInt(clean.slice(4, 6), 16) * (1 - darken));
    return `${r} ${g} ${b}`;
  };

  const THEME_PALETTES = [
    { hex: "#7c3aed", railLight: "#2d1444", railDark: "#14101e", label: "Mận chín" },
    { hex: "#2563eb", railLight: "#16306e", railDark: "#0e1b3d", label: "Xanh dương" },
    { hex: "#0d9488", railLight: "#13424a", railDark: "#0c262b", label: "Xanh ngọc" },
    { hex: "#16a34a", railLight: "#16432b", railDark: "#0d2618", label: "Xanh lá" },
    { hex: "#e11d48", railLight: "#501624", railDark: "#2d0d16", label: "Đỏ rượu" },
    { hex: "#475569", railLight: "#1f2633", railDark: "#141922", label: "Than chì" },
  ];

  const applyAccentTokens = (hex: string, themeMode?: "light" | "dark" | "system") => {
    const root = document.documentElement.style;
    root.setProperty("--epio-accent", hex);
    root.setProperty("--az-purple", hexToRgbTuple(hex, 0));
    root.setProperty("--az-purple-hover", hexToRgbTuple(hex, 0.16));
    const pal = THEME_PALETTES.find((p) => p.hex === hex) || THEME_PALETTES[0];
    const mode = themeMode || document.documentElement.dataset.theme || "dark";
    const railHex = mode === "light" ? pal.railLight : pal.railDark;
    root.setProperty("--az-rail", hexToRgbTuple(railHex, 0));
    document.documentElement.dataset.accentCustom = hex.toLowerCase() === "#7c3aed" ? "0" : "1";
  };

  const applyTheme = (mode: "light" | "dark" | "system") => {
    setUiTheme(mode);
    resolveAndApplyTheme(mode);
    applyAccentTokens(accentHex, mode);
    try { localStorage.setItem("epio_ui_theme", mode); } catch {}
  };

  const applyScale = (s: "md" | "lg") => {
    setUiScale(s);
    document.documentElement.dataset.uiScale = s;
    try { localStorage.setItem("epio_ui_scale", s); } catch {}
  };

  const applyBorder = (b: "soft" | "md" | "strong") => {
    setUiBorder(b);
    document.documentElement.dataset.uiBorder = b;
    try { localStorage.setItem("epio_ui_border", b); } catch {}
  };

  const applyAccent = (hex: string) => {
    setAccentHex(hex);
    applyAccentTokens(hex);
    try { localStorage.setItem("epio_ui_accent", hex); } catch {}
  };

  const applyContrast = (ct: "normal" | "high") => {
    setUiContrast(ct);
    document.documentElement.dataset.uiContrast = ct;
    try { localStorage.setItem("epio_ui_contrast", ct); } catch {}
  };

  const applyWidth = (w: "boxed" | "full") => {
    setUiWidth(w);
    document.documentElement.dataset.uiWidth = w;
    try { localStorage.setItem("epio_ui_width", w); } catch {}
  };

  const toggleFestive = () => {
    setFestiveMode((prev) => {
      const next = !prev;
      try { localStorage.setItem("epio_ui_festive", next ? "1" : "0"); } catch {}
      if (typeof window !== "undefined") {
        window.dispatchEvent(new CustomEvent("epiozota:festive-change", { detail: next }));
      }
      return next;
    });
  };

  const handleLogout = async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    setUser(null);
    setMenuOpen(false);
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

  return (
    <div className="min-h-screen flex bg-azota-rail text-azota-text">
      {/* Left rail with seamless curved active notch matching Azota screenshots */}
      <aside className="w-[74px] shrink-0 bg-azota-rail flex flex-col items-center pt-4 pb-4 sticky top-0 h-screen z-30 select-none overflow-visible">
        <Link
          href="/"
          className="mb-6 flex items-center justify-center w-10 h-10 rounded-[13px] bg-black/30 hover:bg-black/45 border border-white/15 hover:scale-105 transition"
          title="Epiozota"
        >
          <BrandLogo className="w-7 h-7" />
        </Link>

        <nav className="flex flex-col gap-1.5 flex-1 w-full pl-2.5">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                title={item.label}
                className={`h-11 w-full flex items-center justify-center pr-2.5 transition ${
                  item.active
                    ? "rail-item-active"
                    : "text-slate-400 hover:text-white rounded-l-2xl hover:bg-white/[0.04]"
                }`}
              >
                <Icon className="w-[21px] h-[21px]" strokeWidth={item.active ? 2.1 : 1.7} />
              </Link>
            );
          })}
        </nav>

        {/* Theme popover trigger at bottom of rail */}
        <div className="relative w-full flex flex-col items-center pt-4">
          <button
            type="button"
            onClick={() => setShowTheme((v) => !v)}
            title="Tùy chỉnh giao diện"
            className={`w-10 h-10 rounded-xl flex items-center justify-center transition ${
              showTheme
                ? "bg-white/10 text-purple-300"
                : "text-slate-400 hover:text-white hover:bg-white/5"
            }`}
          >
            <Palette className="w-[19px] h-[19px]" strokeWidth={1.7} />
          </button>

          {showTheme && (
            <>
              <div className="fixed inset-0 z-40" onClick={() => setShowTheme(false)} />
              <div className="absolute left-[68px] bottom-2 z-50 w-[310px] rounded-3xl bg-azota-card border border-azota-border p-5 shadow-2xl space-y-4">
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between text-xs font-semibold text-azota-text">
                    <span className="inline-flex items-center gap-1.5">
                      <Palette className="w-3.5 h-3.5 text-azota-purple" /> Màu chủ đạo
                    </span>
                    <span className="text-[11px] font-normal text-azota-muted">
                      {uiTheme === "light" ? "Sáng" : uiTheme === "system" ? "Hệ thống" : "Tối"}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    {THEME_PALETTES.map((sw) => (
                      <button
                        key={sw.hex}
                        type="button"
                        title={sw.label}
                        onClick={() => applyAccent(sw.hex)}
                        style={{ backgroundColor: sw.hex }}
                        className={`w-8 h-8 rounded-full transition flex items-center justify-center ${
                          accentHex === sw.hex
                            ? "ring-2 ring-white ring-offset-2 ring-offset-azota-card scale-105"
                            : "opacity-85 hover:opacity-100"
                        }`}
                      >
                        {accentHex === sw.hex && <span className="w-2 h-2 rounded-full bg-white" />}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="pt-3 border-t border-azota-borderSubtle space-y-2">
                  <div className="text-xs font-medium text-azota-text">Chế độ hiển thị</div>
                  <div className="grid grid-cols-3 gap-1 rounded-xl bg-azota-canvas p-1 border border-azota-borderSubtle">
                    {(
                      [
                        { id: "light", label: "Sáng" },
                        { id: "dark", label: "Tối" },
                        { id: "system", label: "Hệ thống" },
                      ] as const
                    ).map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => applyTheme(m.id)}
                        className={`py-1.5 rounded-lg text-[11px] font-semibold transition ${
                          uiTheme === m.id
                            ? "bg-azota-card text-azota-text shadow"
                            : "text-azota-muted hover:text-azota-text"
                        }`}
                      >
                        {m.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="pt-3 border-t border-azota-borderSubtle flex items-center justify-between gap-3">
                  <span className="text-xs font-medium text-azota-text">Độ đậm viền</span>
                  <div className="inline-flex rounded-xl bg-azota-canvas p-1 border border-azota-borderSubtle">
                    {(["soft", "md", "strong"] as const).map((b) => (
                      <button
                        key={b}
                        type="button"
                        onClick={() => applyBorder(b)}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-medium ${
                          uiBorder === b ? "bg-azota-card text-azota-text shadow" : "text-azota-muted hover:text-azota-text"
                        }`}
                      >
                        {b === "soft" ? "Nhẹ" : b === "md" ? "Vừa" : "Đậm"}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex items-center justify-between gap-3">
                  <span className="text-xs font-medium text-azota-text">Cỡ hiển thị</span>
                  <div className="inline-flex rounded-xl bg-azota-canvas p-1 border border-azota-borderSubtle">
                    {(["md", "lg"] as const).map((s) => (
                      <button
                        key={s}
                        type="button"
                        onClick={() => applyScale(s)}
                        className={`px-3 py-1 rounded-lg text-[11px] font-medium ${
                          uiScale === s ? "bg-azota-card text-azota-text shadow" : "text-azota-muted hover:text-azota-text"
                        }`}
                      >
                        {s === "md" ? "Vừa" : "Lớn"}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex items-center justify-between gap-3">
                  <span className="text-xs font-medium text-azota-text">Độ rõ chữ</span>
                  <div className="inline-flex rounded-xl bg-azota-canvas p-1 border border-azota-borderSubtle">
                    {(["normal", "high"] as const).map((ct) => (
                      <button
                        key={ct}
                        type="button"
                        onClick={() => applyContrast(ct)}
                        className={`px-3 py-1 rounded-lg text-[11px] font-medium ${
                          uiContrast === ct ? "bg-azota-card text-azota-text shadow" : "text-azota-muted hover:text-azota-text"
                        }`}
                      >
                        {ct === "normal" ? "Thường" : "Rõ"}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="pt-3 border-t border-azota-borderSubtle flex items-center justify-between gap-3">
                  <span className="text-xs font-medium text-azota-text">Giao diện dịp lễ, Tết</span>
                  <button
                    type="button"
                    onClick={toggleFestive}
                    className={`w-11 h-6 rounded-full transition relative shrink-0 ${
                      festiveMode ? "bg-azota-purple" : "bg-slate-500/50"
                    }`}
                    title="Bật/tắt chế độ Giáng sinh (tuyết rơi + cây thông)"
                  >
                    <span
                      className={`absolute top-0.5 w-5 h-5 rounded-full bg-white shadow transition ${
                        festiveMode ? "left-[22px]" : "left-0.5"
                      }`}
                    />
                  </button>
                </div>

                <div className="flex items-center justify-between gap-3">
                  <span className="text-xs font-medium text-azota-text shrink-0">Độ rộng nội dung</span>
                  <div className="inline-flex rounded-xl bg-azota-canvas p-1 border border-azota-borderSubtle">
                    {(["full", "boxed"] as const).map((w) => (
                      <button
                        key={w}
                        type="button"
                        onClick={() => applyWidth(w)}
                        className={`px-2 py-1 rounded-lg text-[11px] font-medium whitespace-nowrap ${
                          uiWidth === w ? "bg-azota-card text-azota-text shadow" : "text-azota-muted hover:text-azota-text"
                        }`}
                      >
                        {w === "full" ? "Toàn màn hình" : "Vừa khung"}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </>
          )}

          {/* Exact Azota-style Christmas bottom rail artwork (sparkles, divider, layered pine trees, snowbank) */}
          {festiveMode && (
            <>
              <div className="pointer-events-none absolute -top-24 left-0 right-0 h-28 overflow-hidden">
                <svg viewBox="0 0 74 110" className="w-full h-full" fill="none">
                  {/* 4-point sparkle stars */}
                  <path d="M18 14L19.5 18L23.5 19.5L19.5 21L18 25L16.5 21L12.5 19.5L16.5 18L18 14Z" fill="rgba(255,255,255,0.85)" />
                  <path d="M24 23L25 25.5L27.5 26.5L25 27.5L24 30L23 27.5L20.5 26.5L23 25.5L24 23Z" fill="rgba(255,255,255,0.6)" />
                  <path d="M18 58L19.5 62L23.5 63.5L19.5 65L18 69L16.5 65L12.5 63.5L16.5 62L18 58Z" fill="rgba(255,255,255,0.85)" />
                  <path d="M24 67L25 69.5L27.5 70.5L25 71.5L24 74L23 71.5L20.5 70.5L23 69.5L24 67Z" fill="rgba(255,255,255,0.6)" />
                  {/* Tiny snow dots */}
                  <circle cx="48" cy="24" r="1.1" fill="rgba(255,255,255,0.65)" />
                  <circle cx="62" cy="18" r="1.3" fill="rgba(255,255,255,0.75)" />
                  <circle cx="56" cy="36" r="0.9" fill="rgba(255,255,255,0.5)" />
                  <circle cx="10" cy="40" r="1.2" fill="rgba(255,255,255,0.65)" />
                  <circle cx="46" cy="72" r="1.1" fill="rgba(255,255,255,0.6)" />
                  <circle cx="63" cy="64" r="1.2" fill="rgba(255,255,255,0.7)" />
                  <circle cx="58" cy="80" r="0.9" fill="rgba(255,255,255,0.55)" />
                  <circle cx="12" cy="92" r="1.0" fill="rgba(255,255,255,0.5)" />
                  {/* Subtle divider line */}
                  <line x1="16" y1="96" x2="58" y2="96" stroke="rgba(255,255,255,0.18)" strokeWidth="0.8" />
                </svg>
              </div>
              <svg
                viewBox="0 0 112 72"
                className="pointer-events-none absolute -bottom-4 left-0 w-[112px] h-[72px] z-10"
                fill="none"
              >
                {/* Realistic 3-tier pine tree #1 (tall hero left, behind palette icon) */}
                <g fill="rgba(255,255,255,0.2)">
                  <polygon points="24,10 17,24 31,24" />
                  <polygon points="24,20 14,38 34,38" />
                  <polygon points="24,31 11,54 37,54" />
                </g>
                {/* Smaller blurred background pine tree #2 (far left edge) */}
                <g fill="rgba(255,255,255,0.12)">
                  <polygon points="10,28 5,38 15,38" />
                  <polygon points="10,35 3,47 17,47" />
                  <polygon points="10,43 1,56 19,56" />
                </g>
                {/* Small pine tree #3 (mid-left gap) */}
                <g fill="rgba(255,255,255,0.13)">
                  <polygon points="36,34 32,42 40,42" />
                  <polygon points="36,40 30,50 42,50" />
                  <polygon points="36,47 28,58 44,58" />
                </g>
                {/* Small pine tree #4 (center) */}
                <g fill="rgba(255,255,255,0.14)">
                  <polygon points="48,30 43,40 53,40" />
                  <polygon points="48,38 41,50 55,50" />
                  <polygon points="48,46 39,59 57,59" />
                </g>
                {/* Medium 3-tier pine tree #5 (right side near rounded canvas curve) */}
                <g fill="rgba(255,255,255,0.19)">
                  <polygon points="65,18 59,30 71,30" />
                  <polygon points="65,27 56,42 74,42" />
                  <polygon points="65,37 53,58 77,58" />
                </g>
                {/* Ice-blue crest glow rim */}
                <path
                  d="M0 53C10 46 22 48 34 54C46 60 56 48 70 50C84 52 98 62 112 72"
                  stroke="#bae6fd"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  fill="none"
                />
                {/* Pure-white curved snowbank sweeping softly under the bottom-left corner */}
                <path
                  d="M0 54C10 47 22 49 34 55C46 61 56 49 70 51C84 53 98 63 112 72H0V54Z"
                  fill="#ffffff"
                />
              </svg>
            </>
          )}
        </div>
      </aside>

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

      {/* Main container with smooth curved top-left corner */}
      <div className="flex-1 flex flex-col min-w-0 pt-2 pr-2 pb-2 bg-azota-rail">
        <div className="flex-1 flex flex-col min-w-0 bg-azota-canvas rounded-tl-[28px] rounded-tr-[22px] rounded-bl-[24px] rounded-br-[22px] border border-white/[0.06] overflow-x-clip shadow-card">
          {/* Topbar */}
          <header className="h-[64px] shrink-0 px-6 bg-azota-canvas/90 backdrop-blur border-b border-azota-borderSubtle/80 rounded-tl-[28px] rounded-tr-[22px] flex items-center justify-between gap-4 sticky top-0 z-20">
            <div className="flex items-center gap-3 min-w-0">
              {backHref ? (
                <Link
                  href={backHref}
                  className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-200 hover:text-white transition"
                >
                  <span>&lt;</span>
                  <span>{backLabel}</span>
                </Link>
              ) : (
                <span className="text-base font-bold tracking-tight text-white">
                  Epiozota
                </span>
              )}
            </div>

            {headerCenter && <div className="hidden md:flex items-center">{headerCenter}</div>}

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => setShowSearch(true)}
                className="hidden md:flex items-center gap-2.5 h-9 px-3.5 rounded-xl bg-azota-card/80 hover:bg-azota-card border border-azota-border/80 text-xs text-azota-muted hover:text-slate-200 transition w-64"
                title="Tra cứu nhanh (Ctrl + K)"
              >
                <Search className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate flex-1 text-left">
                  {isStudent ? "Tìm bài, khóa học, giáo viên..." : "Tra cứu mã đề, link đề..."}
                </span>
                <kbd className="px-1.5 py-0.5 rounded-md bg-azota-canvas border border-azota-borderSubtle text-[10px] font-mono text-slate-400">
                  Ctrl K
                </kbd>
              </button>
              <button
                type="button"
                onClick={() => setShowSearch(true)}
                className="md:hidden p-2 rounded-xl text-slate-300 hover:text-white hover:bg-white/5 transition"
                title="Tra cứu nhanh"
              >
                <Search className="w-[18px] h-[18px]" />
              </button>

              {user?.role !== "student" && (
                <Link
                  href="/exams/new"
                  className="hidden sm:inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg bg-azota-purple hover:bg-azota-purpleHover text-xs font-semibold text-white shadow-glowPurple transition"
                >
                  <FilePlus2 className="w-3.5 h-3.5" />
                  <span>Tạo đề thi</span>
                </Link>
              )}

              <button
                className="p-2 rounded-lg text-slate-300 hover:text-white hover:bg-white/5 transition"
                title="Thông báo"
              >
                <Bell className="w-[18px] h-[18px]" />
              </button>

              {user ? (
                <div className="relative">
                  <button
                    onClick={() => setMenuOpen((v) => !v)}
                    className="flex items-center gap-2.5 pl-1 pr-2 py-1 rounded-xl hover:bg-white/5 border border-transparent hover:border-azota-borderSubtle transition"
                  >
                    {user.avatar_url ? (
                      <img
                        src={user.avatar_url}
                        alt={user.display_name}
                        className="w-8 h-8 rounded-full border border-purple-400/50 object-cover"
                      />
                    ) : (
                      <div className="w-8 h-8 rounded-full bg-gradient-to-br from-purple-500/40 to-blue-500/40 border border-purple-400/50 flex items-center justify-center text-xs font-bold text-white">
                        {user.display_name.slice(0, 1).toUpperCase()}
                      </div>
                    )}
                    <div className="text-left hidden sm:block leading-tight">
                      <div className="text-sm font-semibold text-white max-w-[140px] truncate">
                        {user.display_name}
                      </div>
                      <div className="text-[11px] text-azota-muted">
                        {user.role === "student" ? "Học sinh" : "Giáo viên"}
                      </div>
                    </div>
                    <ChevronDown className="w-4 h-4 text-azota-muted" />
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
                  className="inline-flex items-center gap-2 h-9 px-3.5 rounded-lg bg-azota-card hover:bg-azota-cardHover border border-azota-border text-sm font-medium text-white transition"
                >
                  <UserIcon className="w-4 h-4 text-azota-muted" />
                  <span>Đăng nhập</span>
                </button>
              )}
            </div>
          </header>

          <main className="flex-1 min-w-0">
            {authErrorMsg && (
              <div className="max-w-4xl mx-auto px-6 pt-4">
                <div className="rounded-2xl bg-rose-500/15 border border-rose-500/30 px-4 py-2.5 text-xs text-rose-200 flex items-center justify-between gap-3">
                  <span>{authErrorMsg}</span>
                  <button
                    type="button"
                    onClick={() => setAuthErrorMsg("")}
                    className="text-rose-200 hover:text-white font-semibold shrink-0"
                  >
                    Đóng
                  </button>
                </div>
              </div>
            )}
            {children}
          </main>
        </div>
      </div>

      {showSearch && (
        <QuickSearchModal onClose={() => setShowSearch(false)} isStudent={isStudent} />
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
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-sm p-4">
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
