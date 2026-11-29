import { getStore } from "../store";
import { AppError } from "../errors";
import { newPseudonym } from "../crypto";
import { audit } from "../audit";

export const CONSENT_POLICY_VERSION = "2026-11-v1";

/** Fields an employer may ask a candidate to share. Anything else is never requestable. */
export const SHAREABLE_FIELDS = [
  "full_name", "email", "phone", "education_details", "location_detail", "github_profile_url", "project_details", "college_name", "degree", "cgpa", "internship_experience", "certifications",
] as const;

export async function ensureVisibility(candidateId: string) {
  const s = await getStore();
  const [v] = await s.select("candidate_visibility_settings", { candidate_id: candidateId });
  if (v) return v;
  // Private by default; no preselected sharing.
  return s.insert("candidate_visibility_settings", {
    candidate_id: candidateId, pseudonym: newPseudonym(), level: "private",
    show_location: false, show_education_category: false, show_score: false,
    show_github_evidence: false, show_availability: false, policy_version: CONSENT_POLICY_VERSION,
  });
}

export async function updateVisibility(candidateId: string, patch: Record<string, any>) {
  await ensureVisibility(candidateId);
  const allowed = ["level", "show_location", "show_education_category", "show_score", "show_github_evidence", "show_availability", "preferred_role"];
  const clean: Record<string, any> = {};
  for (const k of allowed) if (k in patch && patch[k] !== undefined) clean[k] = patch[k];
  if (clean.level && !["private", "discoverable"].includes(clean.level)) throw new AppError("invalid", "level must be private or discoverable");
  const s = await getStore();
  const [row] = await s.update("candidate_visibility_settings", { candidate_id: candidateId }, clean);
  await audit(candidateId, "privacy.visibility_updated", candidateId, clean);
  return row;
}

async function log(candidateId: string, employerId: string | null, kind: string, fields: string[], allowed: boolean, reason?: string) {
  const s = await getStore();
  await s.insert("candidate_data_access_logs", { candidate_id: candidateId, employer_id: employerId, access_kind: kind, fields, allowed, reason: reason ?? null });
}

async function candidateByPseudonym(pseudonym: string) {
  const s = await getStore();
  const [v] = await s.select("candidate_visibility_settings", { pseudonym });
  return v ?? null;
}

async function blocked(candidateId: string, employerId: string) {
  const s = await getStore();
  return (await s.select("candidate_employer_blocks", { candidate_id: candidateId, employer_id: employerId })).length > 0;
}

/** Anonymous view. Only for discoverable candidates; only fields the candidate enabled. */
export async function anonymousView(employerId: string, pseudonym: string) {
  const v = await candidateByPseudonym(pseudonym);
  // Same error for "missing", "private" and "blocked": no enumeration oracle.
  if (!v || v.level !== "discoverable" || (await blocked(v.candidate_id, employerId))) {
    if (v) await log(v.candidate_id, employerId, "anonymous_view", [], false, "not_discoverable");
    throw new AppError("not_found", "Candidate not found");
  }
  const s = await getStore();
  const [cp] = await s.select("candidate_profiles", { user_id: v.candidate_id });
  const view: Record<string, any> = { candidate_id: v.pseudonym, preferred_role: v.preferred_role ?? cp?.preferred_role ?? null };
  if (v.show_location) view.general_location = [cp?.city, cp?.country].filter(Boolean).join(", ") || null;
  if (v.show_education_category) view.education_category = cp?.education_category ?? null;
  if (v.show_availability) view.availability = cp?.availability ?? null;
  if (v.show_score) {
    const scores = (await s.select("learning_path_scores", { candidate_id: v.candidate_id, hidden: false })).sort((a, b) => (b.created_at > a.created_at ? 1 : -1));
    const score = scores[0];
    if (score) view.learning_path_score = { overall: score.overall, confidence: score.confidence, model_version: score.model_version, skills: score.skill_scores };
  }
  const skills = await s.select("candidate_skills", { candidate_id: v.candidate_id });
  view.demonstrated_skills = skills
    .filter((k) => k.level === "demonstrated" || k.level === "independently_assessed")
    .map((k) => ({ skill: k.skill, score: k.score, level: k.level }));
  if (v.show_github_evidence) {
    const ev = await s.select("github_evidence", { candidate_id: v.candidate_id, approved: true });
    view.project_evidence = ev.map((e) => ({ title: e.title, skills: e.skills, status: e.status }));
  }
  await log(v.candidate_id, employerId, "anonymous_view", Object.keys(view), true);
  return view;
}

export async function searchAnonymous(employerId: string, q: { skill?: string; role?: string; min_score?: number; limit?: number }) {
  const s = await getStore();
  const vis = await s.select("candidate_visibility_settings", { level: "discoverable" });
  const out: any[] = [];
  for (const v of vis) {
    if (await blocked(v.candidate_id, employerId)) continue;
    if (q.role && !(v.preferred_role ?? "").toLowerCase().includes(q.role.toLowerCase())) continue;
    if (q.skill) {
      const ks = await s.select("candidate_skills", { candidate_id: v.candidate_id });
      if (!ks.some((k) => k.skill.toLowerCase() === q.skill!.toLowerCase() && ["demonstrated", "independently_assessed"].includes(k.level))) continue;
    }
    const view = await anonymousView(employerId, v.pseudonym);
    if (q.min_score != null && (view.learning_path_score?.overall ?? -1) < q.min_score) continue;
    out.push(view);
    if (out.length >= (q.limit ?? 20)) break;
  }
  return out;
}

export async function requestIntroduction(input: {
  employerId: string; pseudonym: string; jobId?: string; fields: string[]; reason: string; purpose: string; expiresInDays?: number;
}) {
  const v = await candidateByPseudonym(input.pseudonym);
  if (!v || v.level !== "discoverable" || (await blocked(v.candidate_id, input.employerId))) throw new AppError("not_found", "Candidate not found");
  const bad = input.fields.filter((f) => !(SHAREABLE_FIELDS as readonly string[]).includes(f));
  if (bad.length || !input.fields.length) throw new AppError("invalid", `Unsupported or empty fields: ${bad.join(",")}`);
  if (!input.reason.trim() || !input.purpose.trim()) throw new AppError("invalid", "reason and purpose are required");
  const s = await getStore();
  const days = Math.min(Math.max(input.expiresInDays ?? 30, 1), 90);
  const req = await s.insert("candidate_share_requests", {
    candidate_id: v.candidate_id, employer_id: input.employerId, job_id: input.jobId ?? null,
    requested_fields: input.fields, reason: input.reason, purpose: input.purpose,
    status: "pending", expires_at: new Date(Date.now() + days * 864e5).toISOString(), policy_version: CONSENT_POLICY_VERSION,
  });
  await s.insert("notifications", { user_id: v.candidate_id, kind: "share_request", payload: { request_id: req.id }, read: false });
  await audit(input.employerId, "consent.requested", req.id, { fields: input.fields });
  return { request_id: req.id, status: "pending", candidate_id: v.pseudonym };
}

/** Request as shown to the candidate: employer, company, verification, job, fields, reason, purpose, expiry. */
export async function listRequestsForCandidate(candidateId: string) {
  const s = await getStore();
  const reqs = await s.select("candidate_share_requests", { candidate_id: candidateId });
  const out = [];
  for (const r of reqs) {
    const [emp] = await s.select("employer_profiles", { id: r.employer_id });
    const [co] = emp?.company_id ? await s.select("companies", { id: emp.company_id }) : [];
    const [job] = r.job_id ? await s.select("jobs", { id: r.job_id }) : [];
    const [consent] = await s.select("candidate_share_consents", { request_id: r.id });
    out.push({
      request_id: r.id, status: consent?.status === "revoked" ? "revoked" : r.status,
      employer: emp?.display_name ?? "Unknown", company: co?.name ?? null, employer_verified: !!co?.verified,
      job: job?.title ?? null, requested_fields: r.requested_fields, approved_fields: consent?.approved_fields ?? [],
      reason: r.reason, purpose: r.purpose, expires_at: r.expires_at, created_at: r.created_at,
    });
  }
  return out;
}

async function ownRequest(candidateId: string, requestId: string) {
  const s = await getStore();
  const [r] = await s.select("candidate_share_requests", { id: requestId, candidate_id: candidateId });
  if (!r) throw new AppError("not_found", "Request not found");
  return r;
}

/** approvedFields must be a subset of requested fields; there is no default selection. */
export async function approveRequest(candidateId: string, requestId: string, approvedFields: string[], expiresInDays?: number) {
  const r = await ownRequest(candidateId, requestId);
  if (r.status !== "pending") throw new AppError("conflict", `Request is ${r.status}`);
  if (new Date(r.expires_at) < new Date()) throw new AppError("conflict", "Request expired");
  if (!approvedFields.length) throw new AppError("invalid", "Select at least one field to approve");
  const extra = approvedFields.filter((f) => !r.requested_fields.includes(f));
  if (extra.length) throw new AppError("invalid", `Cannot approve fields that were not requested: ${extra.join(",")}`);
  const s = await getStore();
  await s.update("candidate_share_requests", { id: requestId }, { status: "approved" });
  const exp = expiresInDays ? new Date(Date.now() + expiresInDays * 864e5).toISOString() : r.expires_at;
  const c = await s.insert("candidate_share_consents", {
    request_id: requestId, candidate_id: candidateId, employer_id: r.employer_id, job_id: r.job_id,
    purpose: r.purpose, approved_fields: approvedFields, status: "active", approved_at: new Date().toISOString(),
    expires_at: exp, policy_version: CONSENT_POLICY_VERSION,
  });
  await audit(candidateId, "consent.approved", c.id, { approvedFields });
  return c;
}

export async function rejectRequest(candidateId: string, requestId: string, block = false) {
  const r = await ownRequest(candidateId, requestId);
  if (r.status !== "pending") throw new AppError("conflict", `Request is ${r.status}`);
  const s = await getStore();
  await s.update("candidate_share_requests", { id: requestId }, { status: "rejected" });
  if (block) await s.insert("candidate_employer_blocks", { candidate_id: candidateId, employer_id: r.employer_id });
  await audit(candidateId, "consent.rejected", requestId);
  return { request_id: requestId, status: "rejected" };
}

export async function revokeConsent(candidateId: string, requestId: string, reason?: string) {
  const s = await getStore();
  const [c] = await s.select("candidate_share_consents", { request_id: requestId, candidate_id: candidateId });
  if (!c) throw new AppError("not_found", "Consent not found");
  if (c.status === "revoked") return { request_id: requestId, status: "revoked" };
  const now = new Date().toISOString();
  await s.update("candidate_share_consents", { id: c.id }, { status: "revoked", revoked_at: now });
  await s.update("candidate_share_requests", { id: requestId }, { status: "revoked" });
  await s.insert("candidate_consent_revocations", { consent_id: c.id, candidate_id: candidateId, employer_id: c.employer_id, reason: reason ?? null, revoked_at: now });
  await audit(candidateId, "consent.revoked", c.id);
  return {
    request_id: requestId, status: "revoked",
    notice: "Future access is blocked. Information the employer already viewed or copied cannot be remotely erased.",
  };
}

export async function getConsentStatus(employerId: string, pseudonym: string) {
  const v = await candidateByPseudonym(pseudonym);
  if (!v || v.level !== "discoverable") throw new AppError("not_found", "Candidate not found");
  const s = await getStore();
  const reqs = await s.select("candidate_share_requests", { candidate_id: v.candidate_id, employer_id: employerId });
  // Employers see only their own requests/consents.
  return reqs.map((r) => ({ request_id: r.id, status: r.status, requested_fields: r.requested_fields, expires_at: r.expires_at }));
}

/** Protected fields are scoped to one exact approved request, never aggregated across requests. */
export async function getSharedProfile(employerId: string, pseudonym: string, requestId: string) {
  const v = await candidateByPseudonym(pseudonym);
  const s = await getStore();
  const deny = async () => {
    if (v) await log(v.candidate_id, employerId, "shared_profile", [], false, "no_valid_request_consent");
    throw new AppError("forbidden", "No active consent for this request");
  };
  if (!v || v.level !== "discoverable" || await blocked(v.candidate_id, employerId)) return deny();
  const [request] = await s.select("candidate_share_requests", {
    id: requestId, candidate_id: v.candidate_id, employer_id: employerId, status: "approved",
  });
  if (!request || new Date(request.expires_at) <= new Date()) return deny();
  const [consent] = await s.select("candidate_share_consents", {
    request_id: requestId, candidate_id: v.candidate_id, employer_id: employerId, status: "active",
  });
  if (!consent || (consent.expires_at && new Date(consent.expires_at) <= new Date())
    || consent.job_id !== request.job_id || consent.purpose !== request.purpose
    || !Array.isArray(consent.approved_fields) || !consent.approved_fields.length
    || consent.approved_fields.some((f: string) =>
      !(SHAREABLE_FIELDS as readonly string[]).includes(f) || !request.requested_fields.includes(f))) return deny();
  const fields = [...consent.approved_fields] as string[];
  const [cp] = await s.select("candidate_profiles", { user_id: v.candidate_id });
  const [prof] = await s.select("profiles", { id: v.candidate_id });
  const src: Record<string, any> = {
    full_name: prof?.full_name, email: prof?.email, phone: cp?.phone,
    education_details: cp?.education_details, location_detail: cp?.address_detail ?? [cp?.city, cp?.country].filter(Boolean).join(", "), github_profile_url: cp?.github_url,
    college_name: cp?.college_name, degree: cp?.degree, cgpa: cp?.cgpa, internship_experience: cp?.internship_experience, certifications: cp?.certifications,
    project_details: (await s.select("candidate_portfolios", { candidate_id: v.candidate_id, public: true })).map((p) => ({ title: p.title, summary: p.summary })),
  };
  const out: Record<string, any> = { candidate_id: v.pseudonym };
  for (const f of fields) out[f] = src[f] ?? null;
  await log(v.candidate_id, employerId, "shared_profile", fields, true);
  return out;
}

export async function accessHistory(candidateId: string) {
  const s = await getStore();
  return (await s.select("candidate_data_access_logs", { candidate_id: candidateId })).map((l) => ({
    employer_id: l.employer_id, kind: l.access_kind, fields: l.fields, allowed: l.allowed, at: l.created_at,
  }));
}
