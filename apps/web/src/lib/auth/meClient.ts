import type { UserDTO } from "@/lib/types";
import type { UiPreferences } from "@/lib/ui/preferences";

export interface AuthMePayload {
  user: UserDTO | null;
  announcement_banner?: string;
  ui_preferences?: Partial<UiPreferences> | null;
}

const CACHE_TTL_MS = 5000;
let cachedAt = 0;
let cachedData: AuthMePayload | null = null;
let inflight: Promise<AuthMePayload> | null = null;
let listenersAttached = false;

export function invalidateAuthMeCache() {
  cachedAt = 0;
  cachedData = null;
}

function attachListeners() {
  if (listenersAttached || typeof window === "undefined") return;
  listenersAttached = true;
  window.addEventListener("epiozota:auth-change", () => invalidateAuthMeCache());
  window.addEventListener("epiozota:prefs-change", () => invalidateAuthMeCache());
}

export function fetchAuthMeCached(force = false): Promise<AuthMePayload> {
  attachListeners();
  const now = Date.now();
  if (!force && cachedData && now - cachedAt < CACHE_TTL_MS) {
    return Promise.resolve(cachedData);
  }
  if (!force && inflight) {
    return inflight;
  }

  inflight = fetch("/api/auth/me", { cache: "no-store" })
    .then((r) => (r.ok ? r.json() : { user: null }))
    .then((d: AuthMePayload) => {
      cachedData = d;
      cachedAt = Date.now();
      return d;
    })
    .catch(() => ({ user: null }))
    .finally(() => {
      inflight = null;
    });

  return inflight;
}
