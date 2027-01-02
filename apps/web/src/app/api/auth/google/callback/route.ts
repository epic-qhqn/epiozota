import crypto from "node:crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { getSystemSettings, purgeExpiredArchivedUsers } from "@/lib/admin/adminService";
import {
  createSession,
  getBanStatus,
  getSessionCookieName,
  getSessionCookieOptions,
  hashPassword,
} from "@/lib/auth/session";
import { getDb } from "@/lib/db/sqlite";
import {
  getGoogleOAuthConfig,
  OAUTH_NEXT_COOKIE,
  OAUTH_STATE_COOKIE,
  OAUTH_VERIFIER_COOKIE,
  sanitizeCallbackUrl,
  timingSafeEqualStr,
} from "@/lib/auth/oauth";

function clearTempCookies(res: NextResponse) {
  res.cookies.delete(OAUTH_STATE_COOKIE);
  res.cookies.delete(OAUTH_VERIFIER_COOKIE);
  res.cookies.delete(OAUTH_NEXT_COOKIE);
}

function redirectError(origin: string, code: string) {
  const errUrl = new URL("/", origin);
  errUrl.searchParams.set("auth_error", code);
  const res = NextResponse.redirect(errUrl);
  clearTempCookies(res);
  return res;
}

export async function GET(req: Request) {
  const cfg = getGoogleOAuthConfig(req.url);
  if (!cfg.configured) {
    return redirectError(cfg.origin, "google_not_configured");
  }

  const reqUrl = new URL(req.url);
  const oauthErr = reqUrl.searchParams.get("error");
  if (oauthErr) {
    return redirectError(cfg.origin, oauthErr === "access_denied" ? "google_cancelled" : "google_failed");
  }

  const code = reqUrl.searchParams.get("code") || "";
  const state = reqUrl.searchParams.get("state") || "";
  if (!code || !state) {
    return redirectError(cfg.origin, "google_missing_params");
  }

  const jar = await cookies();
  const savedState = jar.get(OAUTH_STATE_COOKIE)?.value || "";
  const codeVerifier = jar.get(OAUTH_VERIFIER_COOKIE)?.value || "";
  const nextPath = sanitizeCallbackUrl(jar.get(OAUTH_NEXT_COOKIE)?.value, "/");

  if (!savedState || !codeVerifier || !timingSafeEqualStr(state, savedState)) {
    return redirectError(cfg.origin, "google_invalid_state");
  }

  try {
    // 1. Exchange authorization code + PKCE verifier for access token
    const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code,
        client_id: cfg.clientId,
        client_secret: cfg.clientSecret,
        redirect_uri: cfg.redirectUri,
        grant_type: "authorization_code",
        code_verifier: codeVerifier,
      }),
    });

    if (!tokenRes.ok) {
      console.error("Google token exchange failed:", tokenRes.status);
      return redirectError(cfg.origin, "google_token_failed");
    }

    const tokenJson = (await tokenRes.json()) as { access_token?: string };
    if (!tokenJson.access_token) {
      return redirectError(cfg.origin, "google_token_failed");
    }

    // 2. Fetch minimal OpenID Connect userinfo profile
    const infoRes = await fetch("https://openidconnect.googleapis.com/v1/userinfo", {
      headers: { Authorization: `Bearer ${tokenJson.access_token}` },
    });
    if (!infoRes.ok) {
      return redirectError(cfg.origin, "google_profile_failed");
    }

    const profile = (await infoRes.json()) as {
      sub?: string;
      email?: string;
      email_verified?: boolean;
      name?: string;
      picture?: string;
    };

    const sub = (profile.sub || "").trim();
    const email = (profile.email || "").trim().toLowerCase();
    if (!sub || !email) {
      return redirectError(cfg.origin, "google_profile_incomplete");
    }

    const displayName = (profile.name || email.split("@")[0] || "Người dùng Google").trim();
    const avatarUrl = profile.picture || null;
    purgeExpiredArchivedUsers();
    const db = getDb();
    const now = new Date().toISOString();

    // 3. Upsert or safely link existing verified email
    let userRow = db
      .prepare(
        "SELECT id, is_admin, banned_until, ban_reason, deleted_at FROM users WHERE provider = 'google' AND provider_account_id = ?"
      )
      .get(sub) as
      | {
          id: string;
          is_admin: number;
          banned_until: string | null;
          ban_reason: string | null;
          deleted_at: string | null;
        }
      | undefined;

    let userId: string;
    if (userRow) {
      if (!userRow.is_admin && userRow.deleted_at) {
        return redirectError(cfg.origin, "account_archived");
      }
      if (!userRow.is_admin && getBanStatus(userRow.banned_until, userRow.ban_reason).isBanned) {
        return redirectError(cfg.origin, "account_banned");
      }
      userId = userRow.id;
      db.prepare("UPDATE users SET display_name = ?, avatar_url = ? WHERE id = ?").run(
        displayName,
        avatarUrl,
        userId
      );
    } else {
      const byEmail = db
        .prepare(
          "SELECT id, is_admin, banned_until, ban_reason, deleted_at FROM users WHERE lower(email) = ?"
        )
        .get(email) as
        | {
            id: string;
            is_admin: number;
            banned_until: string | null;
            ban_reason: string | null;
            deleted_at: string | null;
          }
        | undefined;

      if (byEmail) {
        if (!profile.email_verified) {
          return redirectError(cfg.origin, "google_email_unverified");
        }
        if (!byEmail.is_admin && byEmail.deleted_at) {
          return redirectError(cfg.origin, "account_archived");
        }
        if (!byEmail.is_admin && getBanStatus(byEmail.banned_until, byEmail.ban_reason).isBanned) {
          return redirectError(cfg.origin, "account_banned");
        }
        userId = byEmail.id;
        db.prepare(
          "UPDATE users SET provider = 'google', provider_account_id = ?, avatar_url = COALESCE(?, avatar_url) WHERE id = ?"
        ).run(sub, avatarUrl, userId);
      } else {
        if (!getSystemSettings().allow_registration) {
          return redirectError(cfg.origin, "registration_disabled");
        }
        userId = crypto.randomUUID();
        const randomSecret = await hashPassword(crypto.randomBytes(32).toString("hex"));
        db.prepare(
          `INSERT INTO users (id, email, password_hash, display_name, provider, provider_account_id, avatar_url, created_at)
           VALUES (?, ?, ?, ?, 'google', ?, ?, ?)`
        ).run(userId, email, randomSecret, displayName, sub, avatarUrl, now);
      }
    }

    // 4. Issue HttpOnly session cookie & redirect safely
    const { token, expiresAt } = createSession(userId);
    const res = NextResponse.redirect(new URL(nextPath, cfg.origin));
    res.cookies.set(getSessionCookieName(), token, getSessionCookieOptions(expiresAt));
    clearTempCookies(res);
    return res;
  } catch (err) {
    console.error("Google OAuth callback error:", err);
    return redirectError(cfg.origin, "google_failed");
  }
}
