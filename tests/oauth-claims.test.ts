import { describe, expect, it } from "vitest";
import { SignJWT } from "jose";
import { verifyAccessToken } from "../lib/auth/oauth";
import { getStore } from "../lib/store";

const key = new TextEncoder().encode(process.env.OAUTH_SIGNING_SECRET!);
const audience = "https://topstar.ai/api/mcp/fresher";

async function makeAccessToken(claims: { sub: string; jti: string; scope: string; aud?: string }) {
  return new SignJWT({ scope: claims.scope })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(claims.sub)
    .setIssuer("https://topstar.ai")
    .setAudience(claims.aud ?? audience)
    .setJti(claims.jti)
    .setIssuedAt()
    .setExpirationTime("5m")
    .sign(key);
}

describe("OAuth access-token database binding", () => {
  it("rejects a JWT subject that differs from the persisted token owner", async () => {
    const store = await getStore();
    const jti = crypto.randomUUID();
    const storedUser = crypto.randomUUID();
    await store.insert("oauth_tokens", {
      jti, user_id: storedUser, client_id: "client", family_id: crypto.randomUUID(),
      refresh_hash: crypto.randomUUID(), scopes: ["careers.fresher"], resource: audience,
      revoked: false, refresh_used: false, refresh_expires_at: new Date(Date.now() + 60_000).toISOString(),
    });
    const token = await makeAccessToken({ sub: crypto.randomUUID(), jti, scope: "careers.fresher" });
    await expect(verifyAccessToken(token, audience)).rejects.toThrow("binding mismatch");
  });

  it("rejects a JWT whose scope differs from the persisted token scopes", async () => {
    const store = await getStore();
    const jti = crypto.randomUUID();
    const userId = crypto.randomUUID();
    await store.insert("oauth_tokens", {
      jti, user_id: userId, client_id: "client", family_id: crypto.randomUUID(),
      refresh_hash: crypto.randomUUID(), scopes: ["careers.employer"], resource: audience,
      revoked: false, refresh_used: false, refresh_expires_at: new Date(Date.now() + 60_000).toISOString(),
    });
    const token = await makeAccessToken({ sub: userId, jti, scope: "careers.fresher" });
    await expect(verifyAccessToken(token, audience)).rejects.toThrow("scope mismatch");
  });

  it("rejects a persisted resource that differs from the requested audience", async () => {
    const store = await getStore();
    const jti = crypto.randomUUID();
    const userId = crypto.randomUUID();
    await store.insert("oauth_tokens", {
      jti, user_id: userId, client_id: "client", family_id: crypto.randomUUID(),
      refresh_hash: crypto.randomUUID(), scopes: ["careers.fresher"],
      resource: "https://topstar.ai/api/mcp/employer", revoked: false, refresh_used: false,
      refresh_expires_at: new Date(Date.now() + 60_000).toISOString(),
    });
    const token = await makeAccessToken({ sub: userId, jti, scope: "careers.fresher" });
    await expect(verifyAccessToken(token, audience)).rejects.toThrow("binding mismatch");
  });
});
