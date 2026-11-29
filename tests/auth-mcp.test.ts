import { describe, expect, it } from "vitest";
import { createHash } from "node:crypto";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { SignJWT } from "jose";
import { all, call, ctx, mkEmployer, mkUser, payFresher } from "./helpers";
import { authServerMetadata, exchangeCode, issueAuthorizationCode, protectedResourceMetadata, refreshTokens, registerClient, verifyAccessToken, mcpResource, revokeToken } from "../lib/auth/oauth";
import { buildServer, handleMcpRequest } from "../mcp/shared/server";
import { getStore } from "../lib/store";
import { WIDGET_MIME, WIDGET_URI } from "../mcp/shared/widget";
import { RATE_LIMIT } from "../mcp/shared/ratelimit";

const pkce = () => { const v = "v".repeat(50); return { v, c: createHash("sha256").update(v).digest("base64url") }; };
async function client(redirect = "https://chatgpt.com/connector/oauth/abc123") {
  const c = await registerClient({ redirect_uris: [redirect], client_name: "ChatGPT" });
  return { id: c.client_id, redirect };
}
async function flow(userId: string, email: string | null, scope?: string) {
  const cl = await client(); const { v, c } = pkce();
  const code = await issueAuthorizationCode(userId, email, { client_id: cl.id, redirect_uri: cl.redirect, code_challenge: c, code_challenge_method: "S256", scope });
  return { cl, v, code };
}

describe("OAuth (authorization code + PKCE)", () => {
  it("metadata advertises S256, DCR, CIMD and RFC 9207", () => {
    const m = authServerMetadata();
    expect(m.code_challenge_methods_supported).toEqual(["S256"]);
    expect(m.registration_endpoint).toBe("https://topstar.ai/oauth/register");
    expect(m.authorization_response_iss_parameter_supported).toBe(true);
    expect(protectedResourceMetadata("fresher")).toMatchObject({ resource: "https://topstar.ai/api/mcp/fresher", authorization_servers: ["https://topstar.ai"] });
  });

  it("issues a user-specific token bound to the right audience and verifies it", async () => {
    const uid = await mkUser("fresher");
    const { cl, v, code } = await flow(uid, null);
    const t = await exchangeCode({ code, client_id: cl.id, redirect_uri: cl.redirect, code_verifier: v });
    const a = await verifyAccessToken(t.access_token, mcpResource("fresher"));
    expect(a.userId).toBe(uid); expect(a.scopes).toContain("careers.fresher");
    await expect(verifyAccessToken(t.access_token, mcpResource("admin"))).rejects.toThrow(); // wrong audience
  });

  it("codes are single-use; replay revokes issued tokens", async () => {
    const uid = await mkUser("fresher");
    const { cl, v, code } = await flow(uid, null);
    const args = { code, client_id: cl.id, redirect_uri: cl.redirect, code_verifier: v };
    const t = await exchangeCode(args);
    await expect(exchangeCode(args)).rejects.toThrow();
    await expect(verifyAccessToken(t.access_token, mcpResource("fresher"))).rejects.toThrow(/revoked/i);
  });

  it("rejects wrong PKCE verifier, wrong redirect_uri, wrong client", async () => {
    const uid = await mkUser("fresher");
    for (const bad of [{ code_verifier: "w".repeat(50) }, { redirect_uri: "https://evil.example/cb" }, { client_id: "ec_other" }]) {
      const { cl, v, code } = await flow(uid, null);
      await expect(exchangeCode({ code, client_id: cl.id, redirect_uri: cl.redirect, code_verifier: v, ...bad })).rejects.toThrow();
    }
  });

  it("refuses unregistered redirect URIs and non-S256 PKCE", async () => {
    const uid = await mkUser("fresher"); const cl = await client();
    await expect(issueAuthorizationCode(uid, null, { client_id: cl.id, redirect_uri: "https://evil.example/cb", code_challenge: "x", code_challenge_method: "S256" })).rejects.toThrow();
    await expect(issueAuthorizationCode(uid, null, { client_id: cl.id, redirect_uri: cl.redirect, code_challenge: "x", code_challenge_method: "plain" })).rejects.toThrow();
  });

  it("accepts ChatGPT's CIMD client id with its stable redirect", async () => {
    const uid = await mkUser("fresher");
    const code = await issueAuthorizationCode(uid, null, { client_id: "https://chatgpt.com/oauth/client.json", redirect_uri: "https://chatgpt.com/connector_platform_oauth_redirect", code_challenge: "abc", code_challenge_method: "S256" });
    expect(code.length).toBeGreaterThan(30);
  });

  it("a fresher can never obtain the admin scope; ADMIN_EMAILS can", async () => {
    const uid = await mkUser("fresher");
    const { cl, v, code } = await flow(uid, null, "careers.admin careers.fresher");
    const t = await exchangeCode({ code, client_id: cl.id, redirect_uri: cl.redirect, code_verifier: v });
    expect(t.scope).toBe("careers.fresher");
    const boss = await mkUser("fresher", "boss@example.com");
    const f2 = await flow(boss, "boss@example.com", "careers.admin");
    const t2 = await exchangeCode({ code: f2.code, client_id: f2.cl.id, redirect_uri: f2.cl.redirect, code_verifier: f2.v });
    expect(t2.scope).toBe("careers.admin");
  });

  it("refresh tokens rotate; reuse revokes the family", async () => {
    const uid = await mkUser("fresher");
    const { cl, v, code } = await flow(uid, null);
    const t = await exchangeCode({ code, client_id: cl.id, redirect_uri: cl.redirect, code_verifier: v });
    const t2 = await refreshTokens({ refresh_token: t.refresh_token, client_id: cl.id });
    await expect(refreshTokens({ refresh_token: t.refresh_token, client_id: cl.id })).rejects.toThrow();
    await expect(verifyAccessToken(t2.access_token, mcpResource("fresher"))).rejects.toThrow();
  });

  it("expired tokens are rejected", async () => {
    const uid = await mkUser("fresher");
    const k = new TextEncoder().encode(process.env.OAUTH_SIGNING_SECRET!);
    const jwt = await new SignJWT({ scope: "careers.fresher" }).setProtectedHeader({ alg: "HS256" }).setSubject(uid).setIssuer("https://topstar.ai")
      .setAudience(mcpResource("fresher")).setJti("j1").setIssuedAt(Math.floor(Date.now() / 1000) - 3600).setExpirationTime(Math.floor(Date.now() / 1000) - 60).sign(k);
    await expect(verifyAccessToken(jwt, mcpResource("fresher"))).rejects.toThrow(/expired|invalid/i);
  });

  it("revoked tokens and suspended users are rejected on the next request", async () => {
    const uid = await mkUser("fresher");
    const { cl, v, code } = await flow(uid, null);
    const t = await exchangeCode({ code, client_id: cl.id, redirect_uri: cl.redirect, code_verifier: v });
    await verifyAccessToken(t.access_token, mcpResource("fresher"));
    await (await getStore()).update("profiles", { id: uid }, { suspended: true });
    await expect(verifyAccessToken(t.access_token, mcpResource("fresher"))).rejects.toThrow(/suspended/i);
    await (await getStore()).update("profiles", { id: uid }, { suspended: false });
    await revokeToken(t.refresh_token);
    await expect(verifyAccessToken(t.access_token, mcpResource("fresher"))).rejects.toThrow(/revoked/i);
  });
});

describe("MCP registration and HTTP boundary", () => {
  it("registers every required tool with schemas and annotations", async () => {
    const required = {
      fresher: "search_jobs get_job_details save_candidate_profile get_candidate_profile assess_candidate create_learning_path get_course teach_lesson submit_assignment evaluate_assignment get_candidate_progress get_skill_profile build_candidate_portfolio match_jobs apply_for_job get_application_status get_payment_status get_subscription_status get_account_entitlements get_candidate_dashboard get_privacy_settings update_privacy_settings connect_github disconnect_github get_github_connection list_github_repositories select_github_repositories get_github_project_evidence get_learning_path_score get_score_evidence get_employer_share_requests approve_employer_share_request reject_employer_share_request configure_employer_share_request revoke_employer_consent get_candidate_access_history get_available_plans create_fresher_payment start_chatgpt_authorization",
      employer: "create_employer_profile get_employer_profile create_company_profile post_job update_job close_job get_employer_jobs search_anonymous_candidates get_anonymous_candidate_skills get_candidate_portfolio request_candidate_introduction get_candidate_shared_profile get_candidate_consent_status shortlist_candidate get_job_applications update_application_status get_employer_subscription get_employer_dashboard get_available_plans create_employer_subscription get_payment_status get_subscription_status get_account_entitlements start_chatgpt_authorization",
      admin: "admin_dashboard admin_list_users admin_get_user admin_update_user admin_suspend_user admin_restore_user admin_list_employers admin_verify_employer admin_suspend_employer admin_list_jobs admin_create_job admin_update_job admin_delete_job admin_approve_job admin_reject_job admin_list_courses admin_create_course admin_update_course admin_publish_course admin_archive_course admin_list_assignments admin_review_assignment admin_list_payments admin_get_payment admin_refund_payment admin_list_subscriptions admin_cancel_subscription admin_update_pricing admin_get_revenue_report admin_get_platform_analytics admin_manage_languages admin_manage_categories admin_manage_skills admin_get_audit_logs admin_update_platform_settings admin_get_consent_audit admin_get_privacy_metrics admin_manage_score_weights admin_review_score_dispute admin_manage_github_integration admin_manage_payment_settings",
    } as Record<"fresher" | "employer" | "admin", string>;
    for (const ns of ["fresher", "employer", "admin"] as const) {
      const server = buildServer(ns, all[ns], ctx("u", ns));
      const [a, b] = InMemoryTransport.createLinkedPair();
      const c = new Client({ name: "t", version: "1" });
      await Promise.all([server.connect(a), c.connect(b)]);
      const tools = (await c.listTools()).tools;
      const names = tools.map((t) => t.name);
      for (const n of required[ns].split(" ")) expect(names, `${ns}:${n}`).toContain(n);
      expect(new Set(names).size).toBe(names.length);
      for (const t of tools) {
        expect(t.description!.length).toBeGreaterThan(10);
        expect(t.inputSchema.type).toBe("object");
        expect(t.annotations).toHaveProperty("readOnlyHint");
        expect((t._meta as any).ui.resourceUri).toBe(WIDGET_URI);
        expect((t._meta as any).securitySchemes[0]).toEqual({ type: "oauth2", scopes: [`careers.${ns}`] });
      }
      const res = await c.readResource({ uri: WIDGET_URI });
      expect(res.contents[0].mimeType).toBe(WIDGET_MIME);
      expect(String((res.contents[0] as any).text)).toContain("Find your next opportunity.");
      expect(String((res.contents[0] as any).text)).toContain("What job do you want?");
    }
  });

  it("calls over the real MCP protocol return validated structured output", async () => {
    const uid = await mkUser("fresher"); await payFresher(uid);
    const server = buildServer("fresher", all.fresher, ctx(uid, "fresher"));
    const [a, b] = InMemoryTransport.createLinkedPair(); const c = new Client({ name: "t", version: "1" });
    await Promise.all([server.connect(a), c.connect(b)]);
    const r: any = await c.callTool({ name: "get_privacy_settings", arguments: {} });
    expect(r.structuredContent.view).toBe("privacy"); expect(r.structuredContent.settings.level).toBe("private");
    const bad: any = await c.callTool({ name: "update_privacy_settings", arguments: { level: "everyone" } });
    expect(bad.isError).toBe(true);
  });

  it("HTTP endpoint answers 401 with resource_metadata when unauthenticated", async () => {
    const res = await handleMcpRequest(new Request("https://topstar.ai/api/mcp/fresher", { method: "POST", body: "{}" }), "fresher", all.fresher);
    expect(res.status).toBe(401);
    expect(res.headers.get("www-authenticate")).toContain('resource_metadata="https://topstar.ai/.well-known/oauth-protected-resource/api/mcp/fresher"');
  });

  it("HTTP endpoint serves tools/list for a valid user token (stateless streamable HTTP)", async () => {
    const uid = await mkUser("fresher");
    const { cl, v, code } = await flow(uid, null);
    const t = await exchangeCode({ code, client_id: cl.id, redirect_uri: cl.redirect, code_verifier: v });
    const res = await handleMcpRequest(new Request("https://topstar.ai/api/mcp/fresher", {
      method: "POST", headers: { "content-type": "application/json", accept: "application/json, text/event-stream", authorization: `Bearer ${t.access_token}` },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list", params: {} }),
    }), "fresher", all.fresher);
    expect(res.status).toBe(200);
    const body: any = await res.json();
    expect(body.result.tools.length).toBeGreaterThan(30);
  });

  it("a fresher token cannot call the admin endpoint", async () => {
    const uid = await mkUser("fresher");
    const { cl, v, code } = await flow(uid, null);
    const t = await exchangeCode({ code, client_id: cl.id, redirect_uri: cl.redirect, code_verifier: v });
    const res = await handleMcpRequest(new Request("https://topstar.ai/api/mcp/admin", { method: "POST", headers: { authorization: `Bearer ${t.access_token}`, "content-type": "application/json" }, body: "{}" }), "admin", all.admin);
    expect(res.status).toBe(401);
  });
});

describe("authorization on every call", () => {
  it("unauthenticated calls fail with a challenge", async () => {
    const r = await call("fresher", "get_privacy_settings", null);
    expect(r.isError).toBe(true);
  });

  it("fresher cannot call employer or admin tools; employer cannot call fresher tools", async () => {
    const f = await mkUser("fresher"); await payFresher(f);
    const e = await mkEmployer();
    expect((await call("admin", "admin_dashboard", ctx(f, "fresher"))).isError).toBe(true);
    expect((await call("employer", "get_employer_dashboard", ctx(f, "fresher"))).isError).toBe(true);
    expect((await call("fresher", "get_candidate_profile", ctx(e.uid, "employer"))).isError).toBe(true);
    // even with a forged scope, the role is checked from the database-derived roles
    expect((await call("admin", "admin_dashboard", { ...ctx(f, "fresher"), scopes: ["careers.admin"] })).isError).toBe(true);
  });

  it("admin works for admins, audits every call, and high-risk actions need confirm", async () => {
    const adm = await mkUser("admin"); const u = await mkUser("fresher");
    const a = ctx(adm, "admin");
    expect((await call("admin", "admin_dashboard", a)).isError).toBeUndefined();
    expect((await call("admin", "admin_suspend_user", a, { user_id: u, reason: "abuse" })).isError).toBe(true); // no confirm
    expect((await call("admin", "admin_suspend_user", a, { user_id: u, reason: "abuse", confirm: true })).isError).toBeUndefined();
    expect((await (await getStore()).select("profiles", { id: u }))[0].suspended).toBe(true);
    const logs = (await (await getStore()).select("audit_logs")).map((l) => l.action);
    expect(logs).toContain("mcp.admin.admin_dashboard"); expect(logs).toContain("user.suspended");
  });

  it("admin consent audit shows pseudonyms, not names or emails", async () => {
    const adm = await mkUser("admin");
    const { mkDiscoverableCandidate } = await import("./helpers");
    const c = await mkDiscoverableCandidate(); const e = await mkEmployer();
    await call("employer", "request_candidate_introduction", ctx(e.uid, "employer"), { candidate_id: c.pseudonym, fields: ["email"], reason: "hiring now", purpose: "interview" });
    const r = await call("admin", "admin_get_consent_audit", ctx(adm, "admin"));
    expect(JSON.stringify(r)).toContain(c.pseudonym);
    expect(JSON.stringify(r)).not.toContain("Priya"); expect(JSON.stringify(r)).not.toContain(c.uid);
  });

  it("rejects unknown arguments (strict schemas) and rate limits abusive callers", async () => {
    const f = await mkUser("fresher"); await payFresher(f);
    expect((await call("fresher", "get_privacy_settings", ctx(f, "fresher"), { sneaky: 1 })).isError).toBe(true);
    let blocked = false;
    for (let i = 0; i < RATE_LIMIT.max + 5; i++) if ((await call("fresher", "get_account_entitlements", ctx(f, "fresher"))).isError) { blocked = true; break; }
    expect(blocked).toBe(true);
  });
});
