import { SignJWT, jwtVerify } from "jose";
import { getStore } from "../store";
import { AppError } from "../errors";
import { config, env } from "../config";
import { randomToken, sha256, safeEqual } from "../crypto";

export const SCOPES = ["careers.fresher", "careers.employer", "careers.admin"] as const;
export type Scope = (typeof SCOPES)[number];
export const ACCESS_TTL_S = 15 * 60;
export const CODE_TTL_S = 5 * 60;
export const REFRESH_TTL_S = 30 * 86400;

export const mcpResource = (ns: "fresher" | "employer" | "admin") => `${config.appUrl}/api/mcp/${ns}`;
const nsOfScope: Record<Scope, string> = { "careers.fresher": "fresher", "careers.employer": "employer", "careers.admin": "admin" };

const key = () => {
  const k = env("OAUTH_SIGNING_SECRET");
  if (k.length < 32) throw new AppError("unavailable", "OAUTH_SIGNING_SECRET must be at least 32 characters");
  return new TextEncoder().encode(k);
};

const CHATGPT_REDIRECTS = [/^https:\/\/chatgpt\.com\/connector_platform_oauth_redirect$/, /^https:\/\/chatgpt\.com\/connector\/oauth\/[A-Za-z0-9_-]+$/];
const isCimdClient = (id: string) => /^https:\/\/chatgpt\.com\/oauth\/([A-Za-z0-9_-]+\/)?client\.json$/.test(id);

/** RFC 7591 dynamic client registration. Redirect URIs must be https (or loopback http for dev). */
export async function registerClient(meta: { redirect_uris: string[]; client_name?: string }) {
  const ok = (u: string) => { try { const x = new URL(u); return x.protocol === "https:" || (x.protocol === "http:" && ["localhost", "127.0.0.1"].includes(x.hostname)); } catch { return false; } };
  if (!meta.redirect_uris?.length || !meta.redirect_uris.every(ok)) throw new AppError("invalid", "redirect_uris must be https URLs");
  const s = await getStore();
  const client_id = `ec_${randomToken(16)}`;
  await s.insert("oauth_clients", { client_id, client_name: meta.client_name ?? "MCP client", redirect_uris: meta.redirect_uris });
  return { client_id, client_name: meta.client_name, redirect_uris: meta.redirect_uris, token_endpoint_auth_method: "none", grant_types: ["authorization_code", "refresh_token"], response_types: ["code"] };
}

async function clientRedirectOk(client_id: string, redirect_uri: string) {
  if (isCimdClient(client_id)) return CHATGPT_REDIRECTS.some((r) => r.test(redirect_uri));
  const s = await getStore();
  const [c] = await s.select("oauth_clients", { client_id });
  return !!c && (c.redirect_uris as string[]).includes(redirect_uri);
}

export async function userScopes(userId: string, email?: string | null): Promise<Scope[]> {
  const s = await getStore();
  const roles = (await s.select("user_roles", { user_id: userId })).map((r) => r.role);
  const out: Scope[] = [];
  if (roles.includes("fresher")) out.push("careers.fresher");
  if (roles.includes("employer")) out.push("careers.employer");
  if (roles.includes("admin")) out.push("careers.admin");
  return out;
}

export type AuthorizeParams = { client_id: string; redirect_uri: string; code_challenge: string; code_challenge_method: string; scope?: string; resource?: string; state?: string };

export async function validateAuthorizeRequest(p: AuthorizeParams) {
  if (!(await clientRedirectOk(p.client_id, p.redirect_uri))) throw new AppError("invalid", "Unknown client or redirect_uri");
  if (p.code_challenge_method !== "S256" || !p.code_challenge) throw new AppError("invalid", "PKCE S256 is required");
}

/** Called after the signed-in user explicitly approves. Code is bound to user, client, redirect_uri, resource, PKCE challenge. */
export async function issueAuthorizationCode(userId: string, email: string | null, p: AuthorizeParams) {
  await validateAuthorizeRequest(p);
  const allowed = await userScopes(userId, email);
  const wanted = (p.scope ?? "").split(" ").filter(Boolean) as Scope[];
  const scopes = (wanted.length ? wanted : allowed).filter((x) => allowed.includes(x));
  if (!scopes.length) throw new AppError("forbidden", "Your account has no role that can be connected");
  const resource = p.resource ?? mcpResource(nsOfScope[scopes[0]] as any);
  const code = randomToken(32);
  const s = await getStore();
  await s.insert("oauth_authorization_sessions", {
    code_hash: sha256(code), user_id: userId, client_id: p.client_id, redirect_uri: p.redirect_uri, code_challenge: p.code_challenge,
    scopes, resource, expires_at: new Date(Date.now() + CODE_TTL_S * 1000).toISOString(), used: false,
  });
  await s.insert("user_consents", { user_id: userId, client_id: p.client_id, scopes });
  return code;
}

const b64u = (b: Buffer) => b.toString("base64url");
const pkceOk = (verifier: string, challenge: string) => safeEqual(b64u(Buffer.from(sha256(verifier), "hex")), challenge);

async function prepareTokenResponse(userId: string, client_id: string, scopes: string[], resource: string) {
  const jti = randomToken(12);
  const access_token = await new SignJWT({ scope: scopes.join(" ") })
    .setProtectedHeader({ alg: "HS256" }).setSubject(userId).setIssuer(config.issuer).setAudience(resource).setJti(jti)
    .setIssuedAt().setExpirationTime(`${ACCESS_TTL_S}s`).sign(key());
  const refresh = randomToken(32);
  return {
    response: { access_token, token_type: "Bearer", expires_in: ACCESS_TTL_S, refresh_token: refresh, scope: scopes.join(" ") },
    jti,
    refreshHash: sha256(refresh),
    refreshExpiresAt: new Date(Date.now() + REFRESH_TTL_S * 1000).toISOString(),
  };
}

export async function exchangeCode(p: { code: string; client_id: string; redirect_uri: string; code_verifier: string; resource?: string }) {
  const s = await getStore();
  const [sess] = await s.select("oauth_authorization_sessions", { code_hash: sha256(p.code) });
  if (!sess ||
      sess.client_id !== p.client_id || sess.redirect_uri !== p.redirect_uri ||
      !pkceOk(p.code_verifier, sess.code_challenge) || (p.resource && p.resource !== sess.resource))
    throw new AppError("invalid", "invalid_grant");

  const prepared = await prepareTokenResponse(sess.user_id, sess.client_id, sess.scopes, sess.resource);
  const result = await s.redeemOAuthAuthorizationCode({
    sessionId: sess.id,
    clientId: p.client_id,
    redirectUri: p.redirect_uri,
    resource: sess.resource,
    jti: prepared.jti,
    refreshHash: prepared.refreshHash,
    refreshExpiresAt: prepared.refreshExpiresAt,
  });
  if (!result.ok) throw new AppError("invalid", "invalid_grant");
  return prepared.response;
}

export async function refreshTokens(p: { refresh_token: string; client_id: string }) {
  const s = await getStore();
  const [t] = await s.select("oauth_tokens", { refresh_hash: sha256(p.refresh_token) });
  if (!t || t.client_id !== p.client_id)
    throw new AppError("invalid", "invalid_grant");

  const prepared = await prepareTokenResponse(t.user_id, t.client_id, t.scopes, t.resource);
  const result = await s.rotateOAuthRefreshToken({
    refreshHash: sha256(p.refresh_token),
    clientId: p.client_id,
    jti: prepared.jti,
    newRefreshHash: prepared.refreshHash,
    refreshExpiresAt: prepared.refreshExpiresAt,
  });
  if (!result.ok) throw new AppError("invalid", "invalid_grant");
  return prepared.response;
}

export async function revokeToken(token: string) {
  const s = await getStore();

  // RFC 7009 accepts either an access token or a refresh token. Access tokens
  // are signed JWTs, so verify the signature and issuer before trusting jti.
  // Expired access tokens are already unusable; malformed/unknown tokens remain
  // a successful no-op as required by the revocation endpoint's response contract.
  try {
    const { payload } = await jwtVerify(token, key(), { issuer: config.issuer });
    if (typeof payload.jti === "string" && typeof payload.sub === "string") {
      const [stored] = await s.select("oauth_tokens", { jti: payload.jti });
      const audiences = Array.isArray(payload.aud) ? payload.aud : [payload.aud];
      // Bind the signed JWT to the persisted token row before changing state.
      if (stored && stored.user_id === payload.sub && audiences.includes(stored.resource)) {
        await s.update("oauth_tokens", { jti: payload.jti, user_id: payload.sub }, { revoked: true });
      }
    }
  } catch {
    // Not a currently valid access token; it may still be a refresh token.
  }

  // Refresh tokens are opaque and are matched only by their one-way hash.
  await s.update("oauth_tokens", { refresh_hash: sha256(token) }, { revoked: true });
}

export type AuthContext = { userId: string; email: string | null; scopes: string[]; roles: string[] };

/** Verifies signature, issuer, audience, expiry, revocation, suspension; re-reads roles from the DB on each call. */
export async function verifyAccessToken(token: string, audience: string): Promise<AuthContext> {
  let payload;
  try { ({ payload } = await jwtVerify(token, key(), { issuer: config.issuer, audience })); }
  catch { throw new AppError("unauthenticated", "Invalid or expired token"); }

  if (typeof payload.sub !== "string" || !payload.sub ||
      typeof payload.jti !== "string" || !payload.jti ||
      typeof payload.scope !== "string" || !payload.scope)
    throw new AppError("unauthenticated", "Invalid token claims");

  const tokenScopes = payload.scope.split(" ").filter(Boolean);
  if (!tokenScopes.length || new Set(tokenScopes).size !== tokenScopes.length)
    throw new AppError("unauthenticated", "Invalid token scopes");

  const audiences = Array.isArray(payload.aud) ? payload.aud : [payload.aud];
  if (!audiences.includes(audience))
    throw new AppError("unauthenticated", "Invalid token audience");

  const s = await getStore();
  const [t] = await s.select("oauth_tokens", { jti: payload.jti });
  if (!t || t.revoked || t.user_id !== payload.sub || t.resource !== audience)
    throw new AppError("unauthenticated", "Token revoked or binding mismatch");

  const storedScopes = Array.isArray(t.scopes) ? t.scopes as string[] : [];
  if (storedScopes.length !== tokenScopes.length ||
      [...storedScopes].sort().some((scope, i) => scope !== [...tokenScopes].sort()[i]))
    throw new AppError("unauthenticated", "Token scope mismatch");

  const [prof] = await s.select("profiles", { id: payload.sub });
  if (!prof || prof.suspended) throw new AppError("forbidden", "Account suspended");
  const roles = (await s.select("user_roles", { user_id: payload.sub })).map((r) => r.role as string);
  return { userId: payload.sub, email: prof.email ?? null, scopes: tokenScopes, roles };
}

export function authServerMetadata() {
  return {
    issuer: config.issuer,
    authorization_endpoint: `${config.issuer}/oauth/authorize`,
    token_endpoint: `${config.issuer}/oauth/token`,
    registration_endpoint: `${config.issuer}/oauth/register`,
    revocation_endpoint: `${config.issuer}/oauth/revoke`,
    scopes_supported: [...SCOPES],
    response_types_supported: ["code"],
    grant_types_supported: ["authorization_code", "refresh_token"],
    code_challenge_methods_supported: ["S256"],
    token_endpoint_auth_methods_supported: ["none"],
    client_id_metadata_document_supported: true,
    authorization_response_iss_parameter_supported: true,
  };
}

export function protectedResourceMetadata(ns: "fresher" | "employer" | "admin") {
  return { resource: mcpResource(ns), authorization_servers: [config.issuer], scopes_supported: [`careers.${ns}`], bearer_methods_supported: ["header"] };
}
