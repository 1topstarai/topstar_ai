import { getStore } from "../store";
import { AppError } from "../errors";
import { env, config } from "../config";
import { decryptSecret, encryptSecret, hmac256, randomToken, sha256, safeEqual } from "../crypto";
import { upsertSkill } from "../learning";

type GhFetch = (url: string, init?: RequestInit) => Promise<Response>;
let gh: GhFetch = (u, i) => fetch(u, i);
export const setGhFetch = (f: GhFetch | null) => { gh = f ?? ((u, i) => fetch(u, i)); };

const api = (token: string): RequestInit => ({ headers: { authorization: `Bearer ${token}`, accept: "application/vnd.github+json", "x-github-api-version": "2022-11-28" } });

/** Default: no scope (public data only). Private repositories need separate, explicit authorization. */
export async function startConnect(userId: string, includePrivate = false) {
  const clientId = env("GITHUB_CLIENT_ID");
  if (!clientId) throw new AppError("unavailable", "GitHub integration is not configured (awaiting GITHUB_CLIENT_ID/SECRET)");
  const nonce = randomToken(16);
  const exp = Date.now() + 10 * 60e3;
  const body = `${userId}.${nonce}.${exp}.${includePrivate ? 1 : 0}`;
  const state = `${Buffer.from(body).toString("base64url")}.${hmac256(env("OAUTH_SIGNING_SECRET"), body)}`;
  const s = await getStore();
  const [c] = await s.select("github_connections", { user_id: userId });
  const patch = { pending_state_hash: sha256(nonce), status: "pending", private_access: includePrivate };
  if (c) await s.update("github_connections", { id: c.id }, patch); else await s.insert("github_connections", { user_id: userId, ...patch });
  const u = new URL("https://github.com/login/oauth/authorize");
  u.searchParams.set("client_id", clientId);
  u.searchParams.set("redirect_uri", `${config.appUrl}/api/github/callback`);
  u.searchParams.set("state", state);
  u.searchParams.set("scope", includePrivate ? "repo" : "");
  return { authorize_url: u.toString() };
}

export async function completeConnect(state: string, code: string) {
  const [b64, sig] = state.split(".");
  const body = Buffer.from(b64 ?? "", "base64url").toString();
  if (!sig || !safeEqual(hmac256(env("OAUTH_SIGNING_SECRET"), body), sig)) throw new AppError("forbidden", "Invalid state");
  const [userId, nonce, exp, priv] = body.split(".");
  if (Number(exp) < Date.now()) throw new AppError("forbidden", "State expired");
  const s = await getStore();
  const [c] = await s.select("github_connections", { user_id: userId });
  if (!c || c.pending_state_hash !== sha256(nonce)) throw new AppError("forbidden", "State already used or unknown");
  await s.update("github_connections", { id: c.id }, { pending_state_hash: null });
  const r = await gh("https://github.com/login/oauth/access_token", {
    method: "POST", headers: { accept: "application/json", "content-type": "application/json" },
    body: JSON.stringify({ client_id: env("GITHUB_CLIENT_ID"), client_secret: env("GITHUB_CLIENT_SECRET"), code, redirect_uri: `${config.appUrl}/api/github/callback` }),
  });
  const t: any = await r.json();
  if (!t.access_token) throw new AppError("forbidden", "GitHub did not return a token");
  const me: any = await (await gh("https://api.github.com/user", api(t.access_token))).json();
  await s.update("github_connections", { id: c.id }, {
    status: "connected", github_login: me.login, github_user_id: String(me.id), token_enc: encryptSecret(t.access_token),
    private_access: priv === "1", connected_at: new Date().toISOString(),
  });
  return { connected: true, login: me.login };
}

async function token(userId: string) {
  const s = await getStore();
  const [c] = await s.select("github_connections", { user_id: userId, status: "connected" });
  if (!c?.token_enc) throw new AppError("conflict", "GitHub is not connected");
  return { c, token: decryptSecret(c.token_enc) };
}

/** Never returns the token. */
export async function connection(userId: string) {
  const s = await getStore();
  const [c] = await s.select("github_connections", { user_id: userId });
  if (!c) return { connected: false };
  return { connected: c.status === "connected", login: c.github_login ?? null, private_access: !!c.private_access, connected_at: c.connected_at ?? null };
}

export async function listRepos(userId: string) {
  const { c, token: t } = await token(userId);
  const r = await gh(`https://api.github.com/user/repos?per_page=100&visibility=${c.private_access ? "all" : "public"}`, api(t));
  if (!r.ok) throw new AppError("unavailable", "GitHub request failed");
  const repos: any[] = await r.json();
  const s = await getStore();
  const out = [];
  for (const x of repos) {
    if (x.private && !c.private_access) continue;
    const [e] = await s.select("github_repositories", { user_id: userId, repo_id: String(x.id) });
    const row = { user_id: userId, repo_id: String(x.id), full_name: x.full_name, is_private: !!x.private, description: x.description ?? null, language: x.language ?? null };
    if (e) await s.update("github_repositories", { id: e.id }, row); else await s.insert("github_repositories", row);
    out.push({ repo_id: String(x.id), name: x.private ? "(private repository)" : x.full_name, private: !!x.private, language: x.language });
  }
  return out;
}

export async function selectRepos(userId: string, select: string[], exclude: string[] = [], approveForEmployers: string[] = []) {
  const s = await getStore();
  const repos = await s.select("github_repositories", { user_id: userId });
  const known = new Set(repos.map((r) => r.repo_id));
  for (const id of [...select, ...exclude]) if (!known.has(id)) throw new AppError("invalid", `Unknown repository ${id}; list repositories first`);
  for (const id of select) {
    const [e] = await s.select("github_selected_projects", { user_id: userId, repo_id: id });
    const approved = approveForEmployers.includes(id);
    if (e) await s.update("github_selected_projects", { id: e.id }, { excluded: false, share_with_employers: approved });
    else await s.insert("github_selected_projects", { user_id: userId, repo_id: id, excluded: false, share_with_employers: approved });
  }
  for (const id of exclude) {
    await s.delete("github_selected_projects", { user_id: userId, repo_id: id });
    await s.delete("github_evidence", { candidate_id: userId, repo_id: id });
  }
  return { selected: select, excluded: exclude };
}

const LANG_SKILLS: Record<string, string> = { Python: "Python", JavaScript: "JavaScript", TypeScript: "TypeScript", Java: "Java", SQL: "SQL", "C#": "C#", Go: "Go", HTML: "HTML", CSS: "CSS", "Jupyter Notebook": "Python" };

/**
 * Reviews only selected repos. Stars/commits/followers are deliberately ignored.
 * Evidence is 'reviewed' with 'inferred' skills; it never makes a skill 'demonstrated' on its own.
 */
export async function refreshEvidence(userId: string) {
  const { token: t } = await token(userId);
  const s = await getStore();
  const selected = await s.select("github_selected_projects", { user_id: userId });
  const out = [];
  for (const sel of selected) {
    if (sel.excluded) continue;
    const [repo] = await s.select("github_repositories", { user_id: userId, repo_id: sel.repo_id });
    if (!repo) continue;
    const langs: Record<string, number> = await (await gh(`https://api.github.com/repos/${repo.full_name}/languages`, api(t))).json();
    const tree: any[] = await (await gh(`https://api.github.com/repos/${repo.full_name}/contents`, api(t))).json();
    const names = (Array.isArray(tree) ? tree : []).map((f) => String(f.name).toLowerCase());
    const indicators = {
      readme: names.some((n) => n.startsWith("readme")),
      tests: names.some((n) => /^(tests?|__tests__|spec)$/.test(n)),
      ci: names.includes(".github"),
      package_manifest: names.some((n) => ["package.json", "requirements.txt", "pyproject.toml", "pom.xml", "go.mod"].includes(n)),
      structure_dirs: names.filter((n) => ["src", "lib", "app", "docs"].includes(n)).length,
    };
    const quality = Math.min(100, (indicators.readme ? 25 : 0) + (indicators.tests ? 30 : 0) + (indicators.ci ? 15 : 0) + (indicators.package_manifest ? 15 : 0) + Math.min(indicators.structure_dirs, 3) * 5);
    const skills = [...new Set(Object.keys(langs).map((l) => LANG_SKILLS[l]).filter(Boolean))];
    const row = {
      candidate_id: userId, repo_id: repo.repo_id, title: repo.is_private ? "Private project" : repo.full_name, skills, indicators, quality_score: quality,
      status: "reviewed", approved: !!sel.share_with_employers, is_private: repo.is_private,
    };
    const [e] = await s.select("github_evidence", { candidate_id: userId, repo_id: repo.repo_id });
    if (e) await s.update("github_evidence", { id: e.id }, row); else await s.insert("github_evidence", row);
    for (const k of skills) await upsertSkill(userId, k, "inferred", null);
    out.push({ repo: repo.is_private ? "(private)" : repo.full_name, skills_inferred: skills, indicators, quality_score: quality });
  }
  return out;
}

export async function evidence(userId: string) {
  const s = await getStore();
  return (await s.select("github_evidence", { candidate_id: userId })).map((e) => ({ title: e.title, skills_inferred: e.skills, indicators: e.indicators, quality_score: e.quality_score, status: e.status, shared_with_employers: e.approved, dispute_note: e.dispute_note ?? null }));
}

export async function disconnect(userId: string, opts: { deleteDerived?: boolean } = {}) {
  const s = await getStore();
  const [c] = await s.select("github_connections", { user_id: userId });
  if (!c) return { disconnected: true };
  if (c.token_enc) {
    try {
      const tok = decryptSecret(c.token_enc);
      await gh(`https://api.github.com/applications/${env("GITHUB_CLIENT_ID")}/grant`, {
        method: "DELETE", headers: { accept: "application/vnd.github+json", authorization: `Basic ${Buffer.from(`${env("GITHUB_CLIENT_ID")}:${env("GITHUB_CLIENT_SECRET")}`).toString("base64")}`, "content-type": "application/json" },
        body: JSON.stringify({ access_token: tok }),
      });
    } catch { /* best-effort provider revocation */ }
  }
  await s.delete("github_connections", { user_id: userId });
  await s.delete("github_repositories", { user_id: userId });
  await s.delete("github_selected_projects", { user_id: userId });
  // Employers must stop seeing evidence once the connection is gone; full deletion is optional.
  if (opts.deleteDerived !== false) await s.delete("github_evidence", { candidate_id: userId });
  else await s.update("github_evidence", { candidate_id: userId }, { approved: false });
  return { disconnected: true, derived_data_deleted: opts.deleteDerived !== false };
}
