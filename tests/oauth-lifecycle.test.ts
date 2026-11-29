import { describe, expect, it } from "vitest";
import { exchangeCode, refreshTokens } from "../lib/auth/oauth";
import { sha256 } from "../lib/crypto";
import { getStore } from "../lib/store";

const makeCodeSession = async (code: string) => {
  const store = await getStore();
  const verifier = "test-verifier-with-enough-entropy";
  const challenge = Buffer.from(sha256(verifier), "hex").toString("base64url");
  const session = await store.insert("oauth_authorization_sessions", {
    code_hash: sha256(code), user_id: crypto.randomUUID(), client_id: "expected-client",
    redirect_uri: "https://client.example/callback", code_challenge: challenge,
    scopes: ["careers.fresher"], resource: "https://topstar.ai/api/mcp/fresher",
    expires_at: new Date(Date.now() + 60_000).toISOString(), used: false,
  });
  return { store, session, verifier };
};

describe("OAuth authorization-code lifecycle", () => {
  it("does not burn a code when client binding is invalid", async () => {
    const { store, session, verifier } = await makeCodeSession("one-time-test-code");
    await expect(exchangeCode({
      code: "one-time-test-code", client_id: "attacker-client",
      redirect_uri: "https://client.example/callback", code_verifier: verifier,
    })).rejects.toThrow("invalid_grant");
    const [unchanged] = await store.select("oauth_authorization_sessions", { id: session.id });
    expect(unchanged.used).toBe(false);

    const tokens = await exchangeCode({
      code: "one-time-test-code", client_id: "expected-client",
      redirect_uri: "https://client.example/callback", code_verifier: verifier,
    });
    expect(tokens.access_token).toBeTruthy();
    const [redeemed] = await store.select("oauth_authorization_sessions", { id: session.id });
    expect(redeemed.used).toBe(true);
  });

  it("revokes the complete family when an authorization code is replayed", async () => {
    const { store, session, verifier } = await makeCodeSession("replayed-code");
    await exchangeCode({
      code: "replayed-code", client_id: "expected-client",
      redirect_uri: "https://client.example/callback", code_verifier: verifier,
    });
    await expect(exchangeCode({
      code: "replayed-code", client_id: "expected-client",
      redirect_uri: "https://client.example/callback", code_verifier: verifier,
    })).rejects.toThrow("invalid_grant");
    const family = await store.select("oauth_tokens", { family_id: session.id });
    expect(family.length).toBeGreaterThan(0);
    expect(family.every((token) => token.revoked)).toBe(true);
  });
});

describe("OAuth refresh-token rotation", () => {

  it("revokes a family after simultaneous refresh attempts", async () => {
    const store = await getStore();
    const refresh = "concurrent-refresh-token";
    const familyId = crypto.randomUUID();
    await store.insert("oauth_tokens", {
      jti: crypto.randomUUID(), user_id: crypto.randomUUID(), client_id: "client",
      family_id: familyId, refresh_hash: sha256(refresh), scopes: ["careers.fresher"],
      resource: "https://topstar.ai/api/mcp/fresher", revoked: false, refresh_used: false,
      refresh_expires_at: new Date(Date.now() + 60_000).toISOString(),
    });

    const results = await Promise.allSettled([
      refreshTokens({ refresh_token: refresh, client_id: "client" }),
      refreshTokens({ refresh_token: refresh, client_id: "client" }),
    ]);
    expect(results.filter((result) => result.status === "fulfilled")).toHaveLength(1);
    expect(results.filter((result) => result.status === "rejected")).toHaveLength(1);
    const family = await store.select("oauth_tokens", { family_id: familyId });
    expect(family.length).toBe(2);
    expect(family.every((token) => token.revoked)).toBe(true);
  });

  it("revokes the family when a consumed refresh token is replayed", async () => {
    const store = await getStore();
    const refresh = "initial-refresh-token";
    const familyId = crypto.randomUUID();
    await store.insert("oauth_tokens", {
      jti: crypto.randomUUID(), user_id: crypto.randomUUID(), client_id: "client",
      family_id: familyId, refresh_hash: sha256(refresh), scopes: ["careers.fresher"],
      resource: "https://topstar.ai/api/mcp/fresher", revoked: false, refresh_used: false,
      refresh_expires_at: new Date(Date.now() + 60_000).toISOString(),
    });

    const replacement = await refreshTokens({ refresh_token: refresh, client_id: "client" });
    expect(replacement.refresh_token).toBeTruthy();
    await expect(refreshTokens({ refresh_token: refresh, client_id: "client" })).rejects.toThrow("invalid_grant");

    const family = await store.select("oauth_tokens", { family_id: familyId });
    expect(family.length).toBe(2);
    expect(family.every((token) => token.revoked)).toBe(true);
  });
});
