import { createHash } from "node:crypto";

export const RATE_LIMIT = { windowMs: 60_000, max: 120 };
const hits = new Map<string, number[]>();
const SCRIPT = "local n = redis.call('INCR', KEYS[1]); if n == 1 then redis.call('PEXPIRE', KEYS[1], ARGV[1]); end; return n;";

function memoryCheck(key: string, now = Date.now()): boolean {
  const arr = (hits.get(key) ?? []).filter((t) => now - t < RATE_LIMIT.windowMs);
  if (arr.length >= RATE_LIMIT.max) { hits.set(key, arr); return false; }
  arr.push(now); hits.set(key, arr); return true;
}

/** Shared, atomic fixed-window limit across serverless instances. Production never silently falls back to per-instance memory. */
export async function checkRate(key: string, now = Date.now()): Promise<boolean> {
  const url = process.env.UPSTASH_REDIS_REST_URL?.replace(/\/$/, "");
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !token) {
    if (process.env.NODE_ENV === "production") throw new Error("Distributed MCP rate limiter is not configured");
    return memoryCheck(key, now);
  }

  const digest = createHash("sha256").update(key).digest("hex");
  const redisKey = `topstar:mcp:rate:${digest}`;
  const response = await fetch(url, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify(["EVAL", SCRIPT, "1", redisKey, String(RATE_LIMIT.windowMs)]),
    cache: "no-store",
    signal: AbortSignal.timeout(2500),
  });
  if (!response.ok) throw new Error(`Distributed MCP rate limiter failed (${response.status})`);
  const payload = await response.json() as { result?: unknown; error?: string };
  if (payload.error || typeof payload.result !== "number" || !Number.isSafeInteger(payload.result)) throw new Error("Invalid distributed rate limiter response");
  return (payload.result as number) <= RATE_LIMIT.max;
}

export const resetRateLimits = () => hits.clear();
