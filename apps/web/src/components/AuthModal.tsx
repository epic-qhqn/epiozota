"use client";

import { X } from "lucide-react";
import React, { useState } from "react";
import type { UserDTO } from "@/lib/types";

export function AuthModal({
  onClose,
  onSuccess,
  defaultMode = "login",
}: {
  onClose: () => void;
  onSuccess: (user: UserDTO) => void;
  defaultMode?: "login" | "register";
}) {
  const [mode, setMode] = useState<"login" | "register">(defaultMode);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [error, setError] = useState("");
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
          : { email, password, display_name: displayName };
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

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-sm p-4">
      <div className="w-full max-w-md rounded-2xl bg-azota-card border border-azota-border p-6 shadow-2xl relative">
        <button
          onClick={onClose}
          className="absolute right-4 top-4 p-1 rounded-lg text-azota-muted hover:text-azota-strong hover:bg-azota-overlay/5"
        >
          <X className="w-5 h-5" />
        </button>

        <h2 className="text-xl font-semibold text-azota-strong mb-1">
          {mode === "login" ? "Đăng nhập Epizota" : "Tạo tài khoản miễn phí"}
        </h2>
        <p className="text-sm text-azota-muted mb-5">
          Mọi tài khoản đều có thể tự tạo đề từ file và chia sẻ cho bạn bè.
        </p>

        <form onSubmit={handleSubmit} className="space-y-3.5">
          {mode === "register" && (
            <div>
              <label className="block text-xs font-medium text-azota-muted mb-1">
                Tên hiển thị
              </label>
              <input
                required
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="VD: Phan Anh Khoa"
                className="w-full h-10 rounded-lg bg-azota-canvas border border-azota-border px-3 text-sm text-azota-strong focus:outline-none focus:border-azota-blue"
              />
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-azota-muted mb-1">Email</label>
            <input
              required
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="ban@example.com"
              className="w-full h-10 rounded-lg bg-azota-canvas border border-azota-border px-3 text-sm text-azota-strong focus:outline-none focus:border-azota-blue"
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
              className="w-full h-10 rounded-lg bg-azota-canvas border border-azota-border px-3 text-sm text-azota-strong focus:outline-none focus:border-azota-blue"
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
    </div>
  );
}
