"use client";

import {
  Bell,
  BookOpen,
  ChevronDown,
  ClipboardList,
  Sigma,
  FilePlus2,
  History,
  Home,
  LogOut,
  Search,
  User as UserIcon,
} from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import React, { useEffect, useState } from "react";
import type { UserDTO } from "@/lib/types";
import { AppearanceMenu } from "./AppearanceMenu";
import { AuthModal } from "./AuthModal";
import { FestiveDecor } from "./FestiveDecor";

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
  const [searchCode, setSearchCode] = useState("");
  const [showSearch, setShowSearch] = useState(false);

  useEffect(() => {
    fetch("/api/auth/me")
      .then((r) => r.json())
      .then((d) => setUser(d.user || null))
      .catch(() => {});
  }, [pathname]);

  const handleLogout = async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    setUser(null);
    setMenuOpen(false);
    router.refresh();
  };

  const handleQuickJump = (e: React.FormEvent) => {
    e.preventDefault();
    const code = searchCode.trim();
    if (!code) return;
    setShowSearch(false);
    setSearchCode("");
    router.push(`/exam/${encodeURIComponent(code)}`);
  };

  const navItems = [
    { href: "/", icon: Home, label: "Trang chủ", active: pathname === "/" },
    { href: "/formulas", icon: Sigma, label: "Công thức", active: pathname === "/formulas" },
    {
      href: "/exams",
      icon: ClipboardList,
      label: "Đề thi của tôi",
      active: pathname.startsWith("/exams") || pathname.startsWith("/exam/"),
    },
    {
      href: "/exams/new",
      icon: FilePlus2,
      label: "Tạo đề từ file",
      active: pathname === "/exams/new",
    },
    {
      href: "/history",
      icon: History,
      label: "Lịch sử làm bài",
      active: pathname === "/history",
    },
  ];

  return (
    <div className="min-h-screen flex bg-azota-canvas text-azota-text">
      {/* Narrow icon rail matching Azota screenshot 0 */}
      <aside className="w-[72px] shrink-0 bg-azota-sidebar dark:border-r dark:border-azota-borderSubtle flex flex-col items-center py-4 sticky top-0 h-screen z-30">
        <FestiveDecor />
        <Link
          href="/"
          className="mb-8 flex items-center justify-center w-10 h-10 rounded-xl relative text-white bg-white/5 hover:bg-white/10 transition"
          title="Epizota"
        >
          {/* Minimal triangular A-like brand mark inspired by Azota rail */}
          <svg viewBox="0 0 36 36" className="w-7 h-7" fill="none">
            <path
              d="M18 4L31 28H23.5L18 17.5L12.5 28H5L18 4Z"
              fill="currentColor"
            />
            <circle cx="18" cy="26" r="3" fill="#f97316" />
          </svg>
        </Link>

        <nav className="relative flex flex-col gap-3 flex-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                title={item.label}
                className={`w-11 h-11 rounded-xl flex items-center justify-center transition ${
                  item.active
                    ? "bg-white/20 text-white"
                    : "text-white/75 hover:text-white hover:bg-white/10"
                }`}
              >
                <Icon className="w-5 h-5" strokeWidth={1.8} />
              </Link>
            );
          })}
        </nav>

        <Link
          href="/exams/new"
          title="Hướng dẫn định dạng file"
          className="relative w-10 h-10 mb-2 rounded-xl flex items-center justify-center text-white/75 hover:text-white hover:bg-white/10 transition"
        >
          <BookOpen className="w-5 h-5" strokeWidth={1.7} />
        </Link>

        <AppearanceMenu placement="rail" />
      </aside>

      {/* Main area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Topbar matching Azota screenshot 0 */}
        <header className="h-[60px] shrink-0 px-6 bg-azota-canvas border-b border-azota-borderSubtle flex items-center justify-between gap-4 sticky top-0 z-20">
          <div className="flex items-center gap-3 min-w-0">
            {backHref ? (
              <Link
                href={backHref}
                className="inline-flex items-center gap-1.5 text-sm font-medium text-azota-text hover:text-azota-strong transition"
              >
                <span>&lt;</span>
                <span>{backLabel}</span>
              </Link>
            ) : (
              <span className="text-base font-semibold tracking-tight text-azota-strong">
                Epizota
              </span>
            )}
          </div>

          {headerCenter && <div className="hidden md:flex items-center">{headerCenter}</div>}

          <div className="flex items-center gap-3">
            {showSearch ? (
              <form onSubmit={handleQuickJump} className="flex items-center gap-1.5">
                <input
                  autoFocus
                  value={searchCode}
                  onChange={(e) => setSearchCode(e.target.value)}
                  placeholder="Nhập mã đề..."
                  className="h-9 w-36 rounded-lg bg-azota-card border border-azota-border px-3 text-sm text-azota-strong placeholder:text-azota-muted focus:outline-none focus:border-azota-blue"
                />
                <button
                  type="submit"
                  className="h-9 px-3 rounded-lg bg-azota-blue hover:bg-azota-blueHover text-xs font-medium text-white"
                >
                  Vào
                </button>
              </form>
            ) : (
              <button
                onClick={() => setShowSearch(true)}
                className="p-2 rounded-lg text-azota-muted hover:text-azota-strong hover:bg-azota-overlay/5 transition"
                title="Tìm nhanh theo mã đề"
              >
                <Search className="w-[18px] h-[18px]" />
              </button>
            )}

            <button
              className="p-2 rounded-lg text-azota-muted hover:text-azota-strong hover:bg-azota-overlay/5 transition"
              title="Thông báo"
            >
              <Bell className="w-[18px] h-[18px]" />
            </button>

            {user ? (
              <div className="relative">
                <button
                  onClick={() => setMenuOpen((v) => !v)}
                  className="flex items-center gap-2.5 pl-1 pr-2 py-1 rounded-lg hover:bg-azota-overlay/5 transition"
                >
                  <div className="w-8 h-8 rounded-full bg-azota-blue/30 border border-azota-blue/60 flex items-center justify-center text-xs font-semibold text-blue-200">
                    {user.display_name.slice(0, 1).toUpperCase()}
                  </div>
                  <div className="text-left hidden sm:block leading-tight">
                    <div className="text-sm font-medium text-azota-strong max-w-[140px] truncate">
                      {user.display_name}
                    </div>
                    <div className="text-[0.6875rem] text-azota-muted">Tạo & làm đề</div>
                  </div>
                  <ChevronDown className="w-4 h-4 text-azota-muted" />
                </button>
                {menuOpen && (
                  <div className="absolute right-0 mt-2 w-52 rounded-xl bg-azota-card border border-azota-border shadow-xl py-1.5 z-50">
                    <div className="px-3.5 py-2 border-b border-azota-borderSubtle text-xs text-azota-muted truncate">
                      {user.email}
                    </div>
                    <Link
                      href="/exams"
                      onClick={() => setMenuOpen(false)}
                      className="flex items-center gap-2 px-3.5 py-2 text-sm hover:bg-azota-cardHover"
                    >
                      <ClipboardList className="w-4 h-4 text-azota-muted" /> Đề thi của tôi
                    </Link>
                    <Link
                      href="/exams/new"
                      onClick={() => setMenuOpen(false)}
                      className="flex items-center gap-2 px-3.5 py-2 text-sm hover:bg-azota-cardHover"
                    >
                      <FilePlus2 className="w-4 h-4 text-azota-muted" /> Tạo đề mới
                    </Link>
                    <button
                      onClick={handleLogout}
                      className="w-full flex items-center gap-2 px-3.5 py-2 text-sm text-rose-300 hover:bg-azota-cardHover"
                    >
                      <LogOut className="w-4 h-4" /> Đăng xuất
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <button
                onClick={() => setShowAuth(true)}
                className="inline-flex items-center gap-2 h-9 px-3.5 rounded-lg bg-azota-card hover:bg-azota-cardHover border border-azota-border text-sm font-medium text-azota-strong transition"
              >
                <UserIcon className="w-4 h-4 text-azota-muted" />
                <span>Đăng nhập</span>
              </button>
            )}
          </div>
        </header>

        <main className="flex-1 min-w-0">{children}</main>
      </div>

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
    </div>
  );
}
