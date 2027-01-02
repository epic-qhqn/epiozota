export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSec: number;
}

const buckets = new Map<string, number[]>();
let lastPruneMs = 0;

function pruneStale(now: number, maxAgeMs: number) {
  if (now - lastPruneMs < 60_000) return;
  lastPruneMs = now;
  const cutoff = now - maxAgeMs;
  for (const [k, arr] of buckets.entries()) {
    const fresh = arr.filter((t) => t > cutoff);
    if (fresh.length === 0) buckets.delete(k);
    else buckets.set(k, fresh);
  }
}

export function checkRateLimit(
  key: string,
  limit: number,
  windowMs: number
): RateLimitResult {
  const now = Date.now();
  pruneStale(now, Math.max(windowMs, 60_000));

  const cutoff = now - windowMs;
  const prev = buckets.get(key) || [];
  const active = prev.filter((t) => t > cutoff);

  if (active.length >= limit) {
    buckets.set(key, active);
    const oldest = active[0] ?? now;
    const retryAfterSec = Math.max(1, Math.ceil((oldest + windowMs - now) / 1000));
    return {
      allowed: false,
      remaining: 0,
      retryAfterSec,
    };
  }

  active.push(now);
  buckets.set(key, active);
  return {
    allowed: true,
    remaining: Math.max(0, limit - active.length),
    retryAfterSec: 0,
  };
}

export function resetRateLimiterForTesting() {
  buckets.clear();
  lastPruneMs = 0;
}
