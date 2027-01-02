"use client";

import { useRouter } from "next/navigation";
import React, { useCallback, useEffect, useState } from "react";
import { fetchAuthMeCached, invalidateAuthMeCache } from "@/lib/auth/meClient";
import type { UserDTO } from "@/lib/types";
import { BrandLogo } from "../layout/BrandLogo";
import { AuthModal } from "./AuthModal";

const OAUTH_ERROR_MAP: Record<string, string> = {
  google_not_configured:
    "Chưa cấu hình GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET trong file .env.",
  google_cancelled: "Bạn đã hủy đăng nhập Google.",
  google_invalid_state:
    "Phiên xác thực OAuth không hợp lệ hoặc đã hết hạn. Vui lòng thử lại.",
  google_email_unverified: "Email Google này chưa được xác minh.",
  google_token_failed: "Không trao đổi được mã xác thực với Google.",
  google_profile_failed: "Không lấy được thông tin tài khoản Google.",
  google_failed: "Đăng nhập Google thất bại. Vui lòng thử lại.",
  account_archived:
    "Tài khoản này đang trong mục lưu trữ 30 ngày. Vui lòng liên hệ quản trị viên để khôi phục.",
  account_banned: "Tài khoản này hiện đang bị khóa bởi quản trị viên.",
  registration_disabled: "Hệ thống hiện đang tạm đóng đăng ký tài khoản mới.",
};

export function AuthGate({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [user, setUser] = useState<UserDTO | null>(null);
  const [checked, setChecked] = useState(false);
  const [oauthError, setOauthError] = useState("");

  const refreshAuth = useCallback((force = false) => {
    fetchAuthMeCached(force)
      .then((d) => setUser(d.user || null))
      .catch(() => setUser(null))
      .finally(() => setChecked(true));
  }, []);

  useEffect(() => {
    try {
      const th = localStorage.getItem("epio_ui_theme") || "dark";
      const resolved =
        th === "system"
          ? window.matchMedia("(prefers-color-scheme: light)").matches
            ? "light"
            : "dark"
          : th;
      document.documentElement.dataset.theme = resolved;
      const errCode = new URLSearchParams(window.location.search).get("auth_error");
      if (errCode) {
        setOauthError(OAUTH_ERROR_MAP[errCode] || "Không thể đăng nhập bằng Google.");
      }
    } catch {}

    refreshAuth();
    const onAuthChange = () => {
      invalidateAuthMeCache();
      refreshAuth(true);
    };
    window.addEventListener("epiozota:auth-change", onAuthChange);
    return () => window.removeEventListener("epiozota:auth-change", onAuthChange);
  }, [refreshAuth]);

  if (!checked) {
    return (
      <div className="min-h-screen bg-azota-canvas flex flex-col items-center justify-center gap-3 p-4 text-azota-muted">
        <div className="w-11 h-11 rounded-2xl bg-azota-purple flex items-center justify-center shadow-lg">
          <BrandLogo className="w-9 h-9" />
        </div>
        <div className="text-xs font-medium">Đang kiểm tra phiên đăng nhập...</div>
      </div>
    );
  }

  if (!user) {
    return (
      <AuthModal
        standalone
        initialError={oauthError}
        onSuccess={(u) => {
          setOauthError("");
          setUser(u);
          window.dispatchEvent(new Event("epiozota:auth-change"));
          router.refresh();
        }}
      />
    );
  }

  return <>{children}</>;
}
