import { NextResponse } from "next/server";
import {
  buildGoogleAuthUrl,
  generateOAuthState,
  generatePkcePair,
  getGoogleOAuthConfig,
  getTempOAuthCookieOptions,
  OAUTH_NEXT_COOKIE,
  OAUTH_STATE_COOKIE,
  OAUTH_VERIFIER_COOKIE,
  sanitizeCallbackUrl,
} from "@/lib/auth/oauth";

export async function GET(req: Request) {
  const reqUrl = new URL(req.url);
  const nextPath = sanitizeCallbackUrl(reqUrl.searchParams.get("callbackUrl"), "/");
  const cfg = getGoogleOAuthConfig(req.url);

  if (!cfg.configured) {
    const errUrl = new URL("/", cfg.origin);
    errUrl.searchParams.set("auth_error", "google_not_configured");
    return NextResponse.redirect(errUrl);
  }

  const state = generateOAuthState();
  const { verifier, challenge } = generatePkcePair();
  const authUrl = buildGoogleAuthUrl({
    clientId: cfg.clientId,
    redirectUri: cfg.redirectUri,
    state,
    codeChallenge: challenge,
  });

  const opts = getTempOAuthCookieOptions();
  const res = NextResponse.redirect(authUrl);
  res.cookies.set(OAUTH_STATE_COOKIE, state, opts);
  res.cookies.set(OAUTH_VERIFIER_COOKIE, verifier, opts);
  res.cookies.set(OAUTH_NEXT_COOKIE, nextPath, opts);
  return res;
}
