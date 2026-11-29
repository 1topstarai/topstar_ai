// Per-instance sliding window. On Vercel this limits per warm lambda; use Upstash/Redis for global limits (see docs/SECURITY.md).
const hits = new Map<string, number[]>();
export const RATE_LIMIT = { windowMs: 60_000, max: 120 };

export function checkRate(key: string, now = Date.now()): boolean {
  const arr = (hits.get(key) ?? []).filter((t) => now - t < RATE_LIMIT.windowMs);
  if (arr.length >= RATE_LIMIT.max) { hits.set(key, arr); return false; }
  arr.push(now); hits.set(key, arr); return true;
}
export const resetRateLimits = () => hits.clear();
