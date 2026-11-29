import { describe, expect, it } from "vitest";
import { call, ctx, mkEmployer, mkUser, payFresher, mkDiscoverableCandidate } from "./helpers";
import { computeScore, DEFAULT_WEIGHTS, evaluateRubric, validateWeights } from "../lib/scoring";
import { createJob } from "../lib/jobs";
import { getStore } from "../lib/store";
import { completeConnect, setGhFetch, startConnect } from "../lib/github";
import { hmac256 } from "../lib/crypto";
import { setAIProvider } from "../lib/ai";

async function job(skills = ["SQL", "Excel"], extra: any = {}) {
  return createJob({ title: "Junior Data Analyst", company_name: "Acme", description: "Analyse data with SQL and Excel", location: "Chennai", skills, experience: "0-1 years", employment_type: "Full-time", application_process: "Via platform", source: "admin", ...extra }, { autoApprove: true });
}
async function paidFresher() { const uid = await mkUser("fresher"); await payFresher(uid); return { uid, a: ctx(uid, "fresher") }; }

describe("scoring", () => {
  it("weights default 40/30/20/10 and must sum to 1", () => {
    expect(DEFAULT_WEIGHTS).toEqual({ practical: 0.4, assessments: 0.3, coverage: 0.2, projects: 0.1 });
    expect(() => validateWeights({ practical: 0.5, assessments: 0.5, coverage: 0.5, projects: 0 })).toThrow();
  });
  it("full evidence uses configured weights", () => {
    const r = computeScore({ practical: 90, assessments: 80, coverage: 100, projects: 50 }, DEFAULT_WEIGHTS, 6);
    expect(r.overall).toBe(Math.round(90 * 0.4 + 80 * 0.3 + 100 * 0.2 + 50 * 0.1));
    expect(r.sources_missing).toEqual([]); expect(r.confidence).toBe("high"); expect(r.model_version).toBeTruthy();
  });
  it("no GitHub evidence is not penalised: weights are re-normalised and the missing source is listed", () => {
    const r = computeScore({ practical: 80, assessments: 80, coverage: 80, projects: null }, DEFAULT_WEIGHTS, 4);
    expect(r.overall).toBe(80); expect(r.sources_missing).toEqual(["projects"]); expect(r.sources_included).not.toContain("projects");
  });
  it("no evidence means score 0 with confidence 'none' (lessons alone count for nothing)", () => {
    const r = computeScore({}, DEFAULT_WEIGHTS, 0);
    expect(r.overall).toBe(0); expect(r.confidence).toBe("none");
  });
  it("rubric evaluation is deterministic and weighted", () => {
    const r = evaluateRubric("SELECT sum(x) FROM t because step one", [{ name: "a", weight: 50, keywords: ["select", "sum"] }, { name: "b", weight: 50, min_chars: 1000 }]);
    expect(r.score).toBeLessThan(60); expect(r.detail[0].earned).toBe(100);
  });
});

describe("learning engine", () => {
  it("builds a path from real job skills and stores a reviewable course", async () => {
    const { uid, a } = await paidFresher(); const j = await job();
    await call("fresher", "save_candidate_profile", a, { skills: ["Excel"] }); // only claimed, still a gap
    const r = await call("fresher", "create_learning_path", a, { job_id: j.id });
    const sc: any = r.structuredContent;
    expect(sc.skill_gaps.sort()).toEqual(["Excel", "SQL"]);
    expect(sc.course.status).toBe("generated"); expect(sc.course.reviewed).toBe(false);
    expect(sc.course.lessons).toHaveLength(2); expect(sc.course.assignments).toHaveLength(2);
    expect((await (await getStore()).select("courses"))[0].generated_by).toBe("template");
    expect(uid).toBeTruthy();
  });

  it("lessons alone never create a demonstrated skill or a score", async () => {
    const { uid, a } = await paidFresher(); const j = await job(["SQL"]);
    const p: any = (await call("fresher", "create_learning_path", a, { job_id: j.id })).structuredContent;
    const lesson = await call("fresher", "teach_lesson", a, { lesson_id: p.course.lessons[0].lesson_id });
    expect((lesson.structuredContent as any).questions[0]).not.toHaveProperty("answer");
    const skills = (await call("fresher", "get_skill_profile", a)).structuredContent as any;
    expect(skills.skills.filter((s: any) => s.level === "demonstrated")).toEqual([]);
    expect(((await call("fresher", "get_learning_path_score", a)).structuredContent as any).score).toBeNull();
    expect(uid).toBeTruthy();
  });

  it("assignment -> rubric evaluation -> demonstrated skill -> score with evidence & model version", async () => {
    const { a } = await paidFresher(); const j = await job(["SQL"]);
    const p: any = (await call("fresher", "create_learning_path", a, { job_id: j.id })).structuredContent;
    const sub: any = (await call("fresher", "submit_assignment", a, { assignment_id: p.course.assignments[0].assignment_id, content: "I used SQL because the task needs aggregation. Step 1: SELECT customer, SUM(amount) FROM orders GROUP BY customer. Step 2: sort the result and check totals against the source. Step 3: document assumptions. ".repeat(2) })).structuredContent;
    const ev: any = (await call("fresher", "evaluate_assignment", a, { submission_id: sub.submission_id })).structuredContent;
    expect(ev.score).toBeGreaterThanOrEqual(60); expect(ev.human_reviewed_rubric).toBe(false);
    const score: any = (await call("fresher", "get_learning_path_score", a)).structuredContent;
    expect(score.score.overall).toBeGreaterThan(0); expect(score.score.model_version).toBe("lps-1.0.0");
    expect(score.score.skills_demonstrated).toContain("SQL");
    expect(score.score.sources_included).not.toContain("projects");
    const evd: any = (await call("fresher", "get_score_evidence", a)).structuredContent;
    expect(evd.evidence.some((e: any) => e.kind === "assignment" && e.skill === "SQL")).toBe(true);
  });

  it("quiz assessment records independently assessed skills; wrong answers don't", async () => {
    const { a } = await paidFresher(); const j = await job(["SQL"]);
    await call("fresher", "create_learning_path", a, { job_id: j.id });
    const bad: any = (await call("fresher", "assess_candidate", a, { skill: "SQL", answers: [1, 1] })).structuredContent;
    expect(bad.passed).toBe(false);
    const good: any = (await call("fresher", "assess_candidate", a, { skill: "SQL", answers: [0, 0] })).structuredContent;
    expect(good.passed).toBe(true);
    const sk: any = (await call("fresher", "get_skill_profile", a)).structuredContent;
    expect(sk.skills.find((s: any) => s.skill === "SQL").level).toBe("independently_assessed");
  });

  it("AI provider output is bounded (±15) and labelled; failures fall back to the rubric", async () => {
    const { a } = await paidFresher(); const j = await job(["SQL"]);
    const p: any = (await call("fresher", "create_learning_path", a, { job_id: j.id })).structuredContent;
    const sub: any = (await call("fresher", "submit_assignment", a, { assignment_id: p.course.assignments[0].assignment_id, content: "short but meaningful sql answer text here" })).structuredContent;
    setAIProvider({ name: "fake", model: "m", complete: async () => '{"score_adjustment": 99, "feedback": "great"}' });
    const ev: any = (await call("fresher", "evaluate_assignment", a, { submission_id: sub.submission_id })).structuredContent;
    expect(ev.evaluator).toBe("rubric+ai"); expect(ev.score).toBeLessThanOrEqual(100);
    const base = ev.rubric.reduce((x: number, d: any) => x + d.earned * d.weight, 0) / 100;
    expect(ev.score - Math.round(base)).toBeLessThanOrEqual(15);
  });

  it("score disputes and hiding work; admin can resolve", async () => {
    const { uid, a } = await paidFresher();
    const s = await getStore();
    await s.insert("learning_path_scores", { candidate_id: uid, overall: 70, confidence: "low", model_version: "lps-1.0.0", skill_scores: {}, hidden: false });
    const d: any = (await call("fresher", "get_learning_path_score", a, { dispute_reason: "assignment 2 was mis-scored", hide: true })).structuredContent;
    expect(d.dispute.status).toBe("open"); expect(d.score.hidden).toBe(true);
    const adm = await mkUser("admin");
    const r = await call("admin", "admin_review_score_dispute", ctx(adm, "admin"), { dispute_id: d.dispute.dispute_id, resolution: "rejected" });
    expect(r.isError).toBeUndefined();
  });

  it("job application does not disclose identity; employer sees a pseudonym", async () => {
    const e = await mkEmployer(); const { a } = await paidFresher();
    const j = await createJob({ title: "Analyst", company_name: "Acme", description: "d", location: "Chennai", skills: ["SQL"], experience: "0", employment_type: "FT", application_process: "platform", source: "employer", employer_id: e.empId }, { autoApprove: true });
    await call("fresher", "save_candidate_profile", a, { full_name: "Secret Person", phone: "999" });
    await call("fresher", "apply_for_job", a, { job_id: j.id, note: "hello" });
    const r = await call("employer", "get_job_applications", ctx(e.uid, "employer"), { job_id: j.id });
    expect(JSON.stringify(r)).toMatch(/EC-\d{8}/); expect(JSON.stringify(r)).not.toContain("Secret Person");
  });
});

describe("jobs", () => {
  it("duplicates are detected; demo jobs are labelled; unapproved/expired are hidden", async () => {
    await job(["SQL"]);
    await expect(job(["SQL"])).rejects.toThrow(/Duplicate/);
    await createJob({ title: "Demo Role", company_name: "Demo Co", description: "d", location: "X", skills: ["Python"], experience: "0", employment_type: "FT", application_process: "demo", source: "demo" }, { autoApprove: true });
    await createJob({ title: "Old", company_name: "Old Co", description: "d", location: "X", skills: ["Python"], experience: "0", employment_type: "FT", application_process: "x", source: "admin", expires_at: new Date(Date.now() - 1000).toISOString() }, { autoApprove: true });
    await createJob({ title: "Pending", company_name: "P Co", description: "d", location: "X", skills: ["Python"], experience: "0", employment_type: "FT", application_process: "x", source: "employer" });
    const { a } = await paidFresher();
    const r: any = (await call("fresher", "search_jobs", a, {})).structuredContent;
    const titles = r.jobs.map((x: any) => x.title);
    expect(titles).toContain("Demo Role"); expect(titles).not.toContain("Old"); expect(titles).not.toContain("Pending");
    expect(r.jobs.find((x: any) => x.title === "Demo Role").demo_label).toMatch(/DEMO/);
    expect(r.jobs.find((x: any) => x.title === "Junior Data Analyst").is_demo).toBe(false);
  });
  it("jobs without an application route are refused", async () => {
    await expect(createJob({ title: "t", company_name: "c", description: "d", location: "l", skills: ["a"], experience: "0", employment_type: "FT", source: "admin" })).rejects.toThrow();
  });
  it("search with no data returns nothing rather than inventing vacancies", async () => {
    const { a } = await paidFresher();
    expect(((await call("fresher", "search_jobs", a, { query: "astronaut" })).structuredContent as any).jobs).toEqual([]);
  });
});

describe("employer", () => {
  it("posting goes through admin approval; employer manages only own jobs", async () => {
    const e1 = await mkEmployer(); const e2 = await mkEmployer();
    const posted: any = (await call("employer", "post_job", ctx(e1.uid, "employer"), { title: "Analyst", description: "desc", location: "Chennai", skills: ["SQL"], experience: "0-1", employment_type: "FT", application_process: "platform" })).structuredContent;
    expect(posted.status).toBe("pending");
    expect((await call("employer", "close_job", ctx(e2.uid, "employer"), { job_id: posted.job_id })).isError).toBe(true);
    const adm = await mkUser("admin");
    await call("admin", "admin_approve_job", ctx(adm, "admin"), { job_id: posted.job_id });
    const { a } = await paidFresher();
    expect(((await call("fresher", "search_jobs", a, { query: "analyst" })).structuredContent as any).jobs).toHaveLength(1);
    expect((await call("employer", "close_job", ctx(e1.uid, "employer"), { job_id: posted.job_id })).isError).toBeUndefined();
  });
  it("suspended employers and expired subscriptions are blocked", async () => {
    const e = await mkEmployer(); const c = await mkDiscoverableCandidate();
    await (await getStore()).update("employer_profiles", { id: e.empId }, { suspended: true });
    expect((await call("employer", "search_anonymous_candidates", ctx(e.uid, "employer"), {})).isError).toBe(true);
    const e2 = await mkEmployer(false);
    const r = await call("employer", "get_candidate_shared_profile", ctx(e2.uid, "employer"), { candidate_id: c.pseudonym, request_id: "00000000-0000-4000-8000-000000000001" });
    expect((r.structuredContent as any).error).toBe("payment_required");
  });
});

describe("github", () => {
  const fakeGithub = (calls: string[] = []) => async (url: string, init?: RequestInit) => {
    calls.push(`${init?.method ?? "GET"} ${url}`);
    const j = (o: unknown) => new Response(JSON.stringify(o), { status: 200, headers: { "content-type": "application/json" } });
    if (url.includes("login/oauth/access_token")) return j({ access_token: "gho_SECRET_TOKEN" });
    if (url.endsWith("/user")) return j({ login: "priya", id: 42 });
    if (url.includes("/user/repos")) return j([{ id: 1, full_name: "priya/analytics", private: false, language: "Python" }, { id: 2, full_name: "priya/secret", private: true, language: "Python" }]);
    if (url.endsWith("/languages")) return j({ Python: 1000, SQL: 10 });
    if (url.endsWith("/contents")) return j([{ name: "README.md" }, { name: "tests" }, { name: "src" }, { name: "requirements.txt" }]);
    if (url.includes("/grant")) return j({});
    return new Response("nope", { status: 404 });
  };
  async function connect(priv = false) {
    const { uid, a } = await paidFresher(); const calls: string[] = [];
    setGhFetch(fakeGithub(calls) as any);
    const c: any = (await call("fresher", "connect_github", a, { include_private: priv })).structuredContent;
    const u = new URL(c.authorize_url); const state = u.searchParams.get("state")!;
    await completeConnect(state, "code123");
    return { uid, a, calls, c, u, state };
  }

  it("authorize URL: public scope by default; private is a separate explicit scope; state bound to user", async () => {
    const { u } = await connect(false);
    expect(u.searchParams.get("scope")).toBe(""); expect(u.searchParams.get("redirect_uri")).toBe("https://topstar.ai/api/github/callback");
    const { u: u2 } = await connect(true);
    expect(u2.searchParams.get("scope")).toBe("repo");
  });

  it("token is encrypted at rest, never returned, and state is single-use", async () => {
    const { uid, a, state } = await connect();
    const [row] = await (await getStore()).select("github_connections", { user_id: uid });
    expect(row.token_enc).toBeTruthy(); expect(row.token_enc).not.toContain("gho_SECRET_TOKEN");
    const conn = await call("fresher", "get_github_connection", a);
    expect(JSON.stringify(conn)).not.toContain("gho_"); expect(JSON.stringify(conn)).not.toContain(row.token_enc);
    expect((conn.structuredContent as any).login).toBe("priya");
    await expect(completeConnect(state, "again")).rejects.toThrow();
  });

  it("rejects forged state", async () => {
    await paidFresher();
    const body = `${crypto.randomUUID()}.n.${Date.now() + 1e5}.0`;
    await expect(completeConnect(`${Buffer.from(body).toString("base64url")}.${"0".repeat(64)}`, "c")).rejects.toThrow();
    expect(hmac256("a", "b")).toHaveLength(64);
  });

  it("private repos are hidden unless private access was separately authorised", async () => {
    const pub = await connect(false);
    const l1: any = (await call("fresher", "list_github_repositories", pub.a)).structuredContent;
    expect(l1.repositories.map((r: any) => r.repo_id)).toEqual(["1"]);
    expect(pub.calls.find((c) => c.includes("/user/repos"))).toContain("visibility=public");
    const priv = await connect(true);
    const l2: any = (await call("fresher", "list_github_repositories", priv.a)).structuredContent;
    expect(l2.repositories).toHaveLength(2);
    expect(JSON.stringify(l2)).not.toContain("priya/secret"); // private names masked
  });

  it("selected repos yield inferred skills (not demonstrated) and ignore stars/commits", async () => {
    const { uid, a, calls } = await connect(true);
    await call("fresher", "list_github_repositories", a);
    await call("fresher", "select_github_repositories", a, { select: ["1", "2"], share_with_employers: ["1"] });
    const ev: any = (await call("fresher", "get_github_project_evidence", a, { refresh: true })).structuredContent;
    expect(ev.evidence).toHaveLength(2);
    const pubEv = ev.evidence.find((e: any) => e.shared_with_employers);
    expect(pubEv.skills_inferred).toContain("Python"); expect(pubEv.indicators.tests).toBe(true);
    const priv = ev.evidence.find((e: any) => !e.shared_with_employers);
    expect(priv.shared_with_employers).toBe(false);
    const skills = await (await getStore()).select("candidate_skills", { candidate_id: uid });
    expect(skills.find((s) => s.skill === "Python")!.level).toBe("inferred");
    expect(calls.some((c) => /stargazers|commits|followers/.test(c))).toBe(false);
    await expect(call("fresher", "select_github_repositories", a, { select: ["999"] })).resolves.toMatchObject({ isError: true });
  });

  it("disconnect revokes at GitHub, deletes token and derived evidence", async () => {
    const { uid, a, calls } = await connect();
    await call("fresher", "list_github_repositories", a);
    await call("fresher", "select_github_repositories", a, { select: ["1"] });
    await call("fresher", "get_github_project_evidence", a, { refresh: true });
    const r: any = (await call("fresher", "disconnect_github", a, {})).structuredContent;
    expect(r.disconnected).toBe(true);
    const s = await getStore();
    expect(await s.select("github_connections", { user_id: uid })).toHaveLength(0);
    expect(await s.select("github_evidence", { candidate_id: uid })).toHaveLength(0);
    expect(calls.some((c) => c.startsWith("DELETE") && c.includes("/grant"))).toBe(true);
  });

  it("is unavailable (not faked) without GitHub credentials", async () => {
    const { a } = await paidFresher(); const prev = process.env.GITHUB_CLIENT_ID; process.env.GITHUB_CLIENT_ID = "";
    try { expect((await call("fresher", "connect_github", a, {})).isError).toBe(true); } finally { process.env.GITHUB_CLIENT_ID = prev; }
    expect(startConnect).toBeTypeOf("function");
  });
});
