import crypto from "node:crypto";

export const OAUTH_STATE_COOKIE = "epiozota_oauth_state";
export const OAUTH_VERIFIER_COOKIE = "epiozota_oauth_verifier";
export const OAUTH_NEXT_COOKIE = "epiozota_oauth_next";

/** Prevent open redirects: only allow same-origin relative paths starting with single '/'. */
export function sanitizeCallbackUrl(raw: string | null | undefined, fallback = "/"): string {
  if (!raw) return fallback;
  const trimmed = raw.trim();
  if (!trimmed.startsWith("/") || trimmed.startsWith("//") || trimmed.startsWith("/\\")) {
    return fallback;
  }
  if (/[\r\n\t\0]/.test(trimmed)) return fallback;
  return trimmed;
}

export function generateOAuthState(): string {
  return crypto.randomBytes(32).toString("hex");
}

export function generatePkcePair(): { verifier: string; challenge: string } {
  const verifier = crypto.randomBytes(32).toString("base64url");
  const challenge = crypto.createHash("sha256").update(verifier).digest("base64url");
  return { verifier, challenge };
}

export function timingSafeEqualStr(a: string, b: string): boolean {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  if (ab.length !== bb.length) return false;
  return crypto.timingSafeEqual(ab, bb);
}

export function getGoogleOAuthConfig(reqUrl?: string) {
  const clientId = (process.env.GOOGLE_CLIENT_ID || "").trim();
  const clientSecret = (process.env.GOOGLE_CLIENT_SECRET || "").trim();
  let origin = (process.env.APP_URL || "").trim().replace(/\/+$/, "");
  if (!origin && reqUrl) {
    try {
      origin = new URL(reqUrl).origin;
    } catch {
      origin = "http://localhost:3000";
    }
  }
  if (!origin) origin = "http://localhost:3000";
  const redirectUri =
    (process.env.GOOGLE_REDIRECT_URI || "").trim() || `${origin}/api/auth/google/callback`;
  return {
    configured: Boolean(clientId && clientSecret),
    clientId,
    clientSecret,
    redirectUri,
    origin,
  };
}

export function buildGoogleAuthUrl(params: {
  clientId: string;
  redirectUri: string;
  state: string;
  codeChallenge: string;
}): string {
  const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  url.searchParams.set("client_id", params.clientId);
  url.searchParams.set("redirect_uri", params.redirectUri);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("scope", "openid email profile");
  url.searchParams.set("state", params.state);
  url.searchParams.set("code_challenge", params.codeChallenge);
  url.searchParams.set("code_challenge_method", "S256");
  url.searchParams.set("access_type", "online");
  url.searchParams.set("prompt", "select_account");
  return url.toString();
}

export function getTempOAuthCookieOptions() {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.COOKIE_SECURE === "true",
    path: "/",
    maxAge: 60 * 10, // 10 minutes
  };
}
