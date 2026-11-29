import { describe, expect, it } from "vitest";
import { SignJWT } from "jose";
import { revokeToken } from "../lib/auth/oauth";
import { getStore } from "../lib/store";

const signingKey = new TextEncoder().encode(process.env.OAUTH_SIGNING_SECRET!);

describe("OAuth token revocation", () => {
  it("revokes a valid access token by its verified jti", async () => {
    const store = await getStore();
    const jti = crypto.randomUUID();
    const userId = crypto.randomUUID();
    await store.insert("oauth_tokens", {
      jti, user_id: userId, client_id: "client", family_id: "family",
      refresh_hash: "unrelated-hash", scopes: ["careers.fresher"], resource: "https://topstar.ai/api/mcp/fresher",
      revoked: false, refresh_used: false, refresh_expires_at: new Date(Date.now() + 60_000).toISOString(),
    });
    const access = await new SignJWT({ scope: "careers.fresher" })
      .setProtectedHeader({ alg: "HS256" })
      .setSubject(userId)
      .setIssuer("https://topstar.ai")
      .setAudience("https://topstar.ai/api/mcp/fresher")
      .setJti(jti)
      .setIssuedAt()
      .setExpirationTime("5m")
      .sign(signingKey);

    await revokeToken(access);
    const [row] = await store.select("oauth_tokens", { jti });
    expect(row.revoked).toBe(true);
  });

  it("continues to revoke opaque refresh tokens by hash", async () => {
    const store = await getStore();
    const token = "opaque-refresh-token";
    const { sha256 } = await import("../lib/crypto");
    const [row] = [await store.insert("oauth_tokens", {
      jti: crypto.randomUUID(), user_id: crypto.randomUUID(), client_id: "client", family_id: "family",
      refresh_hash: sha256(token), scopes: ["careers.fresher"], resource: "https://topstar.ai/api/mcp/fresher",
      revoked: false, refresh_used: false, refresh_expires_at: new Date(Date.now() + 60_000).toISOString(),
    })];
    await revokeToken(token);
    const [updated] = await store.select("oauth_tokens", { id: row.id });
    expect(updated.revoked).toBe(true);
  });
});
