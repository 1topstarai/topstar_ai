import { describe, expect, it } from "vitest";
import { call, ctx, mkDiscoverableCandidate, mkEmployer, mkUser, payFresher } from "./helpers";
import { getStore } from "../lib/store";

const PRIVATE_STRINGS = ["Priya Raman", "+91-9000000000", "12 Secret Street", "resumes/priya.pdf", "@example.com"];
const leaks = (o: unknown) => PRIVATE_STRINGS.filter((s) => JSON.stringify(o).includes(s));

describe("privacy: private by default", () => {
  it("new fresher is private with nothing preselected", async () => {
    const uid = await mkUser("fresher"); await payFresher(uid);
    const r = await call("fresher", "get_privacy_settings", ctx(uid, "fresher"));
    expect(r.structuredContent!.settings).toMatchObject({ level: "private", show_location: false, show_score: false, show_github_evidence: false });
  });

  it("registering/paying/saving profile does not make a candidate discoverable", async () => {
    const uid = await mkUser("fresher"); await payFresher(uid);
    await call("fresher", "save_candidate_profile", ctx(uid, "fresher"), { city: "Chennai", country: "India" });
    const e = await mkEmployer();
    const r = await call("employer", "search_anonymous_candidates", ctx(e.uid, "employer"), {});
    expect(r.structuredContent!.candidates).toEqual([]);
  });

  it("saves the short fresher profile without collecting a name, and keeps education details out of anonymous discovery", async () => {
    const c = await mkDiscoverableCandidate();
    const saved = await call("fresher", "save_candidate_profile", c.a, {
      age: 22, gender: "prefer_not_to_say", country: "India", city: "Chennai",
      college_name: "Example Engineering College", degree: "B.E. Computer Science", cgpa: "8.2/10",
      preferred_role: "Software Developer", language: "ta",
      internship_experience: "ABC Tech - Intern", certifications: "Cloud Fundamentals",
    });
    expect(saved.isError).toBeUndefined();
    const own = await call("fresher", "get_candidate_profile", c.a);
    expect(own.structuredContent!.profile).toMatchObject({
      age: 22, country: "India", city: "Chennai", college_name: "Example Engineering College",
      degree: "B.E. Computer Science", cgpa: "8.2/10", internship_experience: "ABC Tech - Intern",
      certifications: "Cloud Fundamentals",
    });
    expect((own.structuredContent!.profile as any).full_name).toBeUndefined();
    const e = await mkEmployer();
    const anonymous = await call("employer", "get_anonymous_candidate_skills", ctx(e.uid, "employer"), { candidate_id: c.pseudonym });
    expect(JSON.stringify(anonymous)).not.toContain("Example Engineering College");
    expect(JSON.stringify(anonymous)).not.toContain("8.2/10");
    expect(JSON.stringify(anonymous)).not.toContain("ABC Tech");
    expect(JSON.stringify(anonymous)).not.toContain("Cloud Fundamentals");
    expect(JSON.stringify(anonymous)).not.toContain('"age":22');
    expect(JSON.stringify(anonymous)).not.toContain('"gender":"prefer_not_to_say"');
  });

  it("employer cannot fetch a private candidate by pseudonym", async () => {
    const uid = await mkUser("fresher"); await payFresher(uid);
    await call("fresher", "get_privacy_settings", ctx(uid, "fresher"));
    const [v] = await (await getStore()).select("candidate_visibility_settings", { candidate_id: uid });
    const e = await mkEmployer();
    const r = await call("employer", "get_anonymous_candidate_skills", ctx(e.uid, "employer"), { candidate_id: v.pseudonym });
    expect(r.isError).toBe(true);
    const bogus = await call("employer", "get_anonymous_candidate_skills", ctx(e.uid, "employer"), { candidate_id: "EC-00000000" });
    // identical message for private vs nonexistent: no enumeration oracle
    expect(bogus.content[0].text).toBe(r.content[0].text);
  });

  it("pseudonyms are random and never the internal id", async () => {
    const c = await mkDiscoverableCandidate();
    expect(c.pseudonym).toMatch(/^EC-\d{8}$/);
    expect(c.pseudonym).not.toContain(c.uid.slice(0, 8));
  });
});

describe("privacy: anonymous (level 2)", () => {
  it("shows approved professional info only, never identity/contact", async () => {
    const c = await mkDiscoverableCandidate();
    const e = await mkEmployer();
    const r = await call("employer", "search_anonymous_candidates", ctx(e.uid, "employer"), { skill: "SQL" });
    const list = r.structuredContent!.candidates as any[];
    expect(list).toHaveLength(1);
    expect(list[0].candidate_id).toBe(c.pseudonym);
    expect(list[0].general_location).toBe("Chennai");
    expect(leaks(r)).toEqual([]);
    expect(JSON.stringify(r)).not.toContain(c.uid);
  });

  it("score is hidden unless the candidate enables it, and can be re-hidden", async () => {
    const c = await mkDiscoverableCandidate({ showScore: false });
    const s = await getStore();
    await s.insert("learning_path_scores", { candidate_id: c.uid, overall: 87, confidence: "high", model_version: "x", skill_scores: { SQL: 92 }, hidden: false });
    const e = await mkEmployer();
    const first = await call("employer", "get_anonymous_candidate_skills", ctx(e.uid, "employer"), { candidate_id: c.pseudonym });
    expect(first.structuredContent!.learning_path_score).toBeNull();
    await call("fresher", "update_privacy_settings", c.a, { show_score: true });
    const shown = await call("employer", "get_anonymous_candidate_skills", ctx(e.uid, "employer"), { candidate_id: c.pseudonym });
    expect((shown.structuredContent!.learning_path_score as any).overall).toBe(87);
    await call("fresher", "get_learning_path_score", c.a, { hide: true });
    const hidden = await call("employer", "get_anonymous_candidate_skills", ctx(e.uid, "employer"), { candidate_id: c.pseudonym });
    expect(hidden.structuredContent!.learning_path_score).toBeNull();
  });

  it("private GitHub repo evidence is never exposed unless approved, and titles stay hidden", async () => {
    const c = await mkDiscoverableCandidate();
    await call("fresher", "update_privacy_settings", c.a, { show_github_evidence: true });
    const s = await getStore();
    await s.insert("github_evidence", { candidate_id: c.uid, repo_id: "1", title: "secret-corp/private-repo", skills: ["Python"], approved: false, is_private: true, status: "reviewed" });
    await s.insert("github_evidence", { candidate_id: c.uid, repo_id: "2", title: "Private project", skills: ["Python"], approved: true, is_private: true, status: "reviewed" });
    const e = await mkEmployer();
    const r = await call("employer", "get_candidate_portfolio", ctx(e.uid, "employer"), { candidate_id: c.pseudonym });
    expect(JSON.stringify(r)).not.toContain("secret-corp");
    expect((r.structuredContent!.project_evidence as any[]).map((x) => x.title)).toEqual(["Private project"]);
  });
});

describe("privacy: consent (level 3)", () => {
  async function setup() {
    const c = await mkDiscoverableCandidate();
    const e1 = await mkEmployer(); const e2 = await mkEmployer();
    const req = await call("employer", "request_candidate_introduction", ctx(e1.uid, "employer"), {
      candidate_id: c.pseudonym, fields: ["full_name", "email", "phone"], reason: "Junior analyst opening", purpose: "Interview scheduling",
    });
    return { c, e1, e2, requestId: (req.structuredContent as any).request_id as string };
  }

  it("blocks protected fields before consent, and logs the denied attempt", async () => {
    const { c, e1, requestId } = await setup();
    const r = await call("employer", "get_candidate_shared_profile", ctx(e1.uid, "employer"), { candidate_id: c.pseudonym, request_id: requestId });
    expect(r.isError).toBe(true);
    expect(leaks(r)).toEqual([]);
    const h = await call("fresher", "get_candidate_access_history", c.a);
    expect((h.structuredContent!.history as any[]).some((x) => x.kind === "shared_profile" && x.allowed === false)).toBe(true);
  });

  it("candidate sees employer, company, verification, job fields, reason, purpose, expiry", async () => {
    const { c } = await setup();
    const r = await call("fresher", "get_employer_share_requests", c.a);
    expect((r.structuredContent!.requests as any[])[0]).toMatchObject({ company: "Acme Ltd", employer_verified: true, status: "pending", requested_fields: ["full_name", "email", "phone"], purpose: "Interview scheduling" });
    expect((r.structuredContent!.requests as any[])[0].expires_at).toBeTruthy();
  });

  it("approval yields only approved fields; others stay null/absent", async () => {
    const { c, e1, requestId } = await setup();
    await call("fresher", "approve_employer_share_request", c.a, { request_id: requestId, approved_fields: ["full_name"] });
    const r = await call("employer", "get_candidate_shared_profile", ctx(e1.uid, "employer"), { candidate_id: c.pseudonym, request_id: requestId });
    const p = r.structuredContent!.profile as any;
    expect(p.full_name).toBe("Priya Raman");
    expect(p.email).toBeUndefined(); expect(p.phone).toBeUndefined();
  });

  it("does not combine approved fields across separate requests", async () => {
    const { c, e1, requestId } = await setup();
    const second = await call("employer", "request_candidate_introduction", ctx(e1.uid, "employer"), {
      candidate_id: c.pseudonym, fields: ["phone"], reason: "Separate role request", purpose: "Reference check",
    });
    const secondId = (second.structuredContent as any).request_id as string;
    await call("fresher", "approve_employer_share_request", c.a, { request_id: requestId, approved_fields: ["full_name"] });
    await call("fresher", "approve_employer_share_request", c.a, { request_id: secondId, approved_fields: ["phone"] });
    const firstProfile = await call("employer", "get_candidate_shared_profile", ctx(e1.uid, "employer"), { candidate_id: c.pseudonym, request_id: requestId });
    const secondProfile = await call("employer", "get_candidate_shared_profile", ctx(e1.uid, "employer"), { candidate_id: c.pseudonym, request_id: secondId });
    expect(firstProfile.structuredContent!.profile).toMatchObject({ full_name: "Priya Raman" });
    expect((firstProfile.structuredContent!.profile as any).phone).toBeUndefined();
    expect(secondProfile.structuredContent!.profile).toMatchObject({ phone: "+91-9000000000" });
    expect((secondProfile.structuredContent!.profile as any).full_name).toBeUndefined();
  });

  it("rejects an unrelated request ID even when another request is approved", async () => {
    const { c, e1, requestId } = await setup();
    await call("fresher", "approve_employer_share_request", c.a, { request_id: requestId, approved_fields: ["full_name"] });
    const r = await call("employer", "get_candidate_shared_profile", ctx(e1.uid, "employer"), {
      candidate_id: c.pseudonym, request_id: "00000000-0000-4000-8000-000000000001",
    });
    expect(r.isError).toBe(true);
    expect(leaks(r)).toEqual([]);
  });

  it("private visibility revokes access even while an approved consent record exists", async () => {
    const { c, e1, requestId } = await setup();
    await call("fresher", "approve_employer_share_request", c.a, { request_id: requestId, approved_fields: ["full_name"] });
    await call("fresher", "update_privacy_settings", c.a, { level: "private" });
    const r = await call("employer", "get_candidate_shared_profile", ctx(e1.uid, "employer"), {
      candidate_id: c.pseudonym, request_id: requestId,
    });
    expect(r.isError).toBe(true);
  });

  it("cannot approve fields that were not requested; must choose at least one", async () => {
    const { c, requestId } = await setup();
    expect((await call("fresher", "approve_employer_share_request", c.a, { request_id: requestId, approved_fields: ["location_detail"] })).isError).toBe(true);
    expect((await call("fresher", "approve_employer_share_request", c.a, { request_id: requestId, approved_fields: [] })).isError).toBe(true);
  });

  it("employer B cannot use employer A's consent", async () => {
    const { c, e2, requestId } = await setup();
    await call("fresher", "approve_employer_share_request", c.a, { request_id: requestId, approved_fields: ["full_name", "email"] });
    const r = await call("employer", "get_candidate_shared_profile", ctx(e2.uid, "employer"), { candidate_id: c.pseudonym, request_id: requestId });
    expect(r.isError).toBe(true); expect(leaks(r)).toEqual([]);
  });

  it("revocation blocks subsequent access, is recorded, and shows in the dashboard", async () => {
    const { c, e1, requestId } = await setup();
    await call("fresher", "approve_employer_share_request", c.a, { request_id: requestId, approved_fields: ["full_name", "email"] });
    expect((await call("employer", "get_candidate_shared_profile", ctx(e1.uid, "employer"), { candidate_id: c.pseudonym, request_id: requestId })).isError).toBeUndefined();
    const rv = await call("fresher", "revoke_employer_consent", c.a, { request_id: requestId, reason: "changed my mind" });
    expect(JSON.stringify(rv)).toContain("cannot be remotely erased");
    const after = await call("employer", "get_candidate_shared_profile", ctx(e1.uid, "employer"), { candidate_id: c.pseudonym, request_id: requestId });
    expect(after.isError).toBe(true); expect(leaks(after)).toEqual([]);
    const s = await getStore();
    expect(await s.select("candidate_consent_revocations", { candidate_id: c.uid })).toHaveLength(1);
    const list = await call("fresher", "get_employer_share_requests", c.a);
    expect((list.structuredContent!.requests as any[])[0].status).toBe("revoked");
  });

  it("every protected access is logged with fields", async () => {
    const { c, e1, requestId } = await setup();
    await call("fresher", "approve_employer_share_request", c.a, { request_id: requestId, approved_fields: ["email"] });
    await call("employer", "get_candidate_shared_profile", ctx(e1.uid, "employer"), { candidate_id: c.pseudonym, request_id: requestId });
    const logs = await (await getStore()).select("candidate_data_access_logs", { candidate_id: c.uid, access_kind: "shared_profile", allowed: true });
    expect(logs).toHaveLength(1); expect(logs[0].fields).toEqual(["email"]);
  });

  it("expired consent grants nothing; blocked employers are shut out", async () => {
    const { c, e1, requestId } = await setup();
    await call("fresher", "approve_employer_share_request", c.a, { request_id: requestId, approved_fields: ["email"] });
    const s = await getStore();
    await s.update("candidate_share_consents", { request_id: requestId }, { expires_at: new Date(Date.now() - 1000).toISOString() });
    expect((await call("employer", "get_candidate_shared_profile", ctx(e1.uid, "employer"), { candidate_id: c.pseudonym, request_id: requestId })).isError).toBe(true);
    const req2 = await call("employer", "request_candidate_introduction", ctx(e1.uid, "employer"), { candidate_id: c.pseudonym, fields: ["email"], reason: "again please", purpose: "follow up" });
    await call("fresher", "reject_employer_share_request", c.a, { request_id: (req2.structuredContent as any).request_id, block_employer: true });
    const blocked = await call("employer", "request_candidate_introduction", ctx(e1.uid, "employer"), { candidate_id: c.pseudonym, fields: ["email"], reason: "third time", purpose: "follow up" });
    expect(blocked.isError).toBe(true);
  });

  it("a candidate cannot decide another candidate's request", async () => {
    const { requestId } = await setup();
    const other = await mkUser("fresher"); await payFresher(other);
    const r = await call("fresher", "approve_employer_share_request", ctx(other, "fresher"), { request_id: requestId, approved_fields: ["email"] });
    expect(r.isError).toBe(true);
  });

  it("only whitelisted fields can be requested (no private repos/history)", async () => {
    const c = await mkDiscoverableCandidate(); const e = await mkEmployer();
    const r = await call("employer", "request_candidate_introduction", ctx(e.uid, "employer"), { candidate_id: c.pseudonym, fields: ["age", "gender", "resume", "conversation_history", "private_repositories"], reason: "because", purpose: "hiring now" });
    expect(r.isError).toBe(true);
  });
});
