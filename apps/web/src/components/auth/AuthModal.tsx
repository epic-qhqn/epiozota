"use client";

import { X } from "lucide-react";
import React, { useState } from "react";
import type { UserDTO } from "@/lib/types";
import { BrandLogo } from "../layout/BrandLogo";

export function AuthModal({
  onClose,
  onSuccess,
  defaultMode = "login",
  standalone = false,
  initialError = "",
}: {
  onClose?: () => void;
  onSuccess: (user: UserDTO) => void;
  defaultMode?: "login" | "register";
  standalone?: boolean;
  initialError?: string;
}) {
  const [mode, setMode] = useState<"login" | "register">(defaultMode);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [role, setRole] = useState<"student" | "teacher">("student");
  const [inviteCode, setInviteCode] = useState("");
  const [error, setError] = useState(initialError);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const endpoint = mode === "login" ? "/api/auth/login" : "/api/auth/register";
      const payload =
        mode === "login"
          ? { email, password }
          : {
              email,
              password,
              display_name: displayName,
              role,
              invite_code: role === "teacher" ? inviteCode : undefined,
            };
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Có lỗi xảy ra.");
        return;
      }
      onSuccess(data.user);
    } catch {
      setError("Không kết nối được máy chủ.");
    } finally {
      setLoading(false);
    }
  };

  const cardContent = (
    <div className="w-full max-w-md rounded-2xl bg-azota-card border border-azota-border p-6 shadow-2xl relative">
      {!standalone && onClose && (
        <button
          onClick={onClose}
          className="absolute right-4 top-4 p-1 rounded-lg text-azota-muted hover:text-azota-text hover:bg-white/5"
        >
          <X className="w-5 h-5" />
        </button>
      )}

      <h2 className="text-xl font-semibold text-azota-text mb-1">
        {mode === "login" ? "Đăng nhập Epiozota" : "Tạo tài khoản miễn phí"}
      </h2>
      <p className="text-sm text-azota-muted mb-5">
        {standalone
          ? "Vui lòng đăng nhập tài khoản Giáo viên, Học sinh hoặc Quản trị để sử dụng hệ thống."
          : "Mọi tài khoản đều có thể tự tạo đề từ file và chia sẻ cho bạn bè."}
      </p>

        {/* Google OAuth 2.0 (Authorization Code + PKCE) */}
        <a
          href={`/api/auth/google?callbackUrl=${encodeURIComponent(
            typeof window !== "undefined" ? window.location.pathname + window.location.search : "/"
          )}`}
          className="w-full h-11 rounded-xl bg-white hover:bg-slate-100 text-slate-900 font-semibold text-sm flex items-center justify-center gap-2.5 transition shadow-sm mb-4"
        >
          <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0" aria-hidden="true">
            <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
            <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
            <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
            <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
          </svg>
          <span>Tiếp tục với Google</span>
        </a>

        <div className="relative flex items-center gap-3 mb-4">
          <div className="h-px flex-1 bg-azota-borderSubtle" />
          <span className="text-[11px] uppercase tracking-wider text-azota-muted">hoặc</span>
          <div className="h-px flex-1 bg-azota-borderSubtle" />
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5">
          {mode === "register" && (
            <>
              <div>
                <label className="block text-xs font-medium text-azota-muted mb-1.5">
                  Loại tài khoản
                </label>
                <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-azota-canvas border border-azota-border">
                  <button
                    type="button"
                    onClick={() => setRole("student")}
                    className={`h-8 rounded-lg text-xs font-semibold transition ${
                      role === "student"
                        ? "bg-azota-purple text-white shadow-sm"
                        : "text-azota-muted hover:text-azota-text"
                    }`}
                  >
                    Học sinh
                  </button>
                  <button
                    type="button"
                    onClick={() => setRole("teacher")}
                    className={`h-8 rounded-lg text-xs font-semibold transition ${
                      role === "teacher"
                        ? "bg-azota-purple text-white shadow-sm"
                        : "text-azota-muted hover:text-azota-text"
                    }`}
                  >
                    Giáo viên
                  </button>
                </div>
              </div>

              {role === "teacher" && (
                <div>
                  <label className="block text-xs font-medium text-azota-muted mb-1">
                    Mã mời giáo viên *
                  </label>
                  <input
                    required
                    value={inviteCode}
                    onChange={(e) => setInviteCode(e.target.value)}
                    placeholder="Nhập mã mời giáo viên"
                    className="w-full h-10 rounded-lg bg-azota-canvas border border-azota-border px-3 text-sm font-mono text-azota-text focus:outline-none focus:border-azota-purple"
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-azota-muted mb-1">
                  Tên hiển thị
                </label>
                <input
                  required
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="VD: Phan Anh Khoa"
                  className="w-full h-10 rounded-lg bg-azota-canvas border border-azota-border px-3 text-sm text-azota-text focus:outline-none focus:border-azota-blue"
                />
              </div>
            </>
          )}

          <div>
            <label className="block text-xs font-medium text-azota-muted mb-1">Email</label>
            <input
              required
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="ban@example.com"
              className="w-full h-10 rounded-lg bg-azota-canvas border border-azota-border px-3 text-sm text-azota-text focus:outline-none focus:border-azota-blue"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-azota-muted mb-1">
              Mật khẩu
            </label>
            <input
              required
              type="password"
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Tối thiểu 6 ký tự"
              className="w-full h-10 rounded-lg bg-azota-canvas border border-azota-border px-3 text-sm text-azota-text focus:outline-none focus:border-azota-blue"
            />
          </div>

          {error && (
            <div className="rounded-lg bg-rose-500/15 border border-rose-500/30 px-3 py-2 text-xs text-rose-200">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full h-10 rounded-lg bg-azota-orange hover:bg-azota-orangeHover disabled:opacity-60 font-medium text-sm text-white transition"
          >
            {loading ? "Đang xử lý..." : mode === "login" ? "Đăng nhập" : "Đăng ký"}
          </button>
        </form>

        <div className="mt-4 text-center text-xs text-azota-muted">
          {mode === "login" ? (
            <>
              Chưa có tài khoản?{" "}
              <button
                onClick={() => {
                  setMode("register");
                  setError("");
                }}
                className="text-blue-400 hover:underline font-medium"
              >
                Đăng ký ngay
              </button>
            </>
          ) : (
            <>
              Đã có tài khoản?{" "}
              <button
                onClick={() => {
                  setMode("login");
                  setError("");
                }}
                className="text-blue-400 hover:underline font-medium"
              >
                Đăng nhập
              </button>
            </>
          )}
        </div>
      </div>
  );

  if (standalone) {
    return (
      <div className="min-h-screen bg-azota-canvas flex flex-col items-center justify-center p-4 gap-5">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-azota-purple flex items-center justify-center shadow-lg">
            <BrandLogo className="w-7 h-7" />
          </div>
          <div>
            <div className="text-xl font-bold tracking-tight text-azota-text leading-none">
              Epiozota
            </div>
            <div className="text-xs text-azota-muted mt-0.5">
              Nền tảng tạo &amp; làm đề thi trực tuyến
            </div>
          </div>
        </div>
        {cardContent}
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-sm p-4">
      {cardContent}
    </div>
  );
}
