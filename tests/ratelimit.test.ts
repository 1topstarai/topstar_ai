import { afterEach, describe, expect, it, vi } from "vitest";
import { checkRate, resetRateLimits } from "../mcp/shared/ratelimit";

describe("distributed MCP rate limiting", () => {
  afterEach(() => {
    resetRateLimits();
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("uses in-memory limiting only outside production when Redis is not configured", async () => {
    vi.stubEnv("NODE_ENV", "test");
    vi.stubEnv("UPSTASH_REDIS_REST_URL", "");
    vi.stubEnv("UPSTASH_REDIS_REST_TOKEN", "");
    expect(await checkRate("test-user", 1000)).toBe(true);
  });

  it("fails closed in production when Redis is not configured", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("UPSTASH_REDIS_REST_URL", "");
    vi.stubEnv("UPSTASH_REDIS_REST_TOKEN", "");
    await expect(checkRate("test-user")).rejects.toThrow(/not configured/);
  });

  it("uses one atomic Redis script and enforces the shared limit", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("UPSTASH_REDIS_REST_URL", "https://redis.example");
    vi.stubEnv("UPSTASH_REDIS_REST_TOKEN", "test-token");
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ result: 121 }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    expect(await checkRate("user-1:admin")).toBe(false);
    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(init.method).toBe("POST");
    expect(String(init.body)).toContain('"EVAL"');
    expect(String(init.body)).toContain("PEXPIRE");
  });

  it("fails closed when Redis is unavailable", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("UPSTASH_REDIS_REST_URL", "https://redis.example");
    vi.stubEnv("UPSTASH_REDIS_REST_TOKEN", "test-token");
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("offline")));
    await expect(checkRate("test-user")).rejects.toThrow("offline");
  });
});
