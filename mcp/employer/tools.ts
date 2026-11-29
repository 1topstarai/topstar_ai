import { z } from "zod";
import { defineTool, type ToolDef } from "../shared/registry";
import { onboardingTools } from "../shared/onboarding";
import { AppError } from "../../lib/errors";
import { getStore } from "../../lib/store";
import { createJob, getJob, publicJob } from "../../lib/jobs";
import * as C from "../../lib/privacy/consent";
import { getEmployerSubscription, graceDays, subscriptionActive } from "../../lib/entitlements";

const E = (name: string, d: string, input: any, handler: any, o: Partial<ToolDef> = {}) =>
  defineTool({ name, description: d, ns: "employer", entitlement: "employer", input, handler, ...o } as any);
const free = { entitlement: "none" } as const;
const ro = { readOnly: true } as const;

async function ownJob(employerId: string, jobId: string) {
  const s = await getStore();
  const [j] = await s.select("jobs", { id: jobId, employer_id: employerId });
  if (!j) throw new AppError("not_found", "Job not found");
  return j;
}

/** Applicants are pseudonymous. Identity only flows through consent. */
async function applicantView(app: any) {
  const s = await getStore();
  const v = await C.ensureVisibility(app.candidate_id);
  const skills = (await s.select("candidate_skills", { candidate_id: app.candidate_id })).filter((k) => ["demonstrated", "independently_assessed"].includes(k.level)).map((k) => ({ skill: k.skill, score: k.score }));
  const out: any = { application_id: app.id, candidate_id: v.pseudonym, status: app.status, note: app.note, demonstrated_skills: skills };
  if (v.show_score) {
    const sc = (await s.select("learning_path_scores", { candidate_id: app.candidate_id, hidden: false })).sort((a, b) => (a.created_at < b.created_at ? 1 : -1))[0];
    if (sc) out.learning_path_score = { overall: sc.overall, confidence: sc.confidence };
  }
  return out;
}

export const employerTools: ToolDef[] = [
  E("create_employer_profile", "Register your employer profile.", { display_name: z.string().min(2).max(120) },
    async (ctx: any, a: any) => {
      const s = await getStore();
      const [e] = await s.select("employer_profiles", { user_id: ctx.userId });
      if (e) return { employer_id: e.id, existing: true };
      const [p] = await s.select("profiles", { id: ctx.userId });
      const row = await s.insert("employer_profiles", { user_id: ctx.userId, display_name: a.display_name, email: p?.email ?? null, suspended: false });
      return { employer_id: row.id };
    }, { ...free, view: "employer_profile" }),
  E("get_employer_profile", "Your employer profile and company.", {},
    async (ctx: any) => {
      const s = await getStore(); const [e] = await s.select("employer_profiles", { user_id: ctx.userId });
      if (!e) throw new AppError("not_found", "No employer profile yet");
      const [co] = e.company_id ? await s.select("companies", { id: e.company_id }) : [];
      return { employer: { employer_id: e.id, display_name: e.display_name }, company: co && { name: co.name, website: co.website, verified: !!co.verified } };
    }, { ...ro, ...free, view: "employer_profile" }),
  E("create_company_profile", "Create your company profile and submit it for verification.", { name: z.string().min(2).max(160), website: z.string().url().optional(), registration_number: z.string().max(60).optional() },
    async (ctx: any, a: any) => {
      if (!ctx.employerId) throw new AppError("forbidden", "Create an employer profile first");
      const s = await getStore();
      const co = await s.insert("companies", { name: a.name, website: a.website ?? null, registration_number: a.registration_number ?? null, verified: false, verification_status: "submitted" });
      await s.update("employer_profiles", { id: ctx.employerId }, { company_id: co.id });
      return { company_id: co.id, verification: "submitted; an administrator will review" };
    }, { ...free, view: "employer_profile" }),
  E("post_job", "Post a job. It is reviewed by an administrator before going live.",
    {
      title: z.string().max(160), description: z.string().max(10000), location: z.string().max(120), skills: z.array(z.string().max(60)).min(1).max(30),
      experience: z.string().max(60), employment_type: z.string().max(40), salary: z.string().max(80).optional(), application_url: z.string().url().optional(),
      application_process: z.string().max(500).optional(), expires_at: z.string().datetime().optional(),
    },
    async (ctx: any, a: any) => {
      const s = await getStore(); const [e] = await s.select("employer_profiles", { id: ctx.employerId });
      const [co] = e.company_id ? await s.select("companies", { id: e.company_id }) : [];
      const job = await createJob({ ...a, company_name: co?.name ?? e.display_name, source: "employer", employer_id: ctx.employerId });
      return { job_id: job.id, status: job.status };
    }, { view: "employer_jobs" }),
  E("update_job", "Update one of your jobs (re-enters review).", { job_id: z.string().uuid(), description: z.string().max(10000).optional(), salary: z.string().max(80).optional(), expires_at: z.string().datetime().optional(), application_url: z.string().url().optional() },
    async (ctx: any, a: any) => {
      await ownJob(ctx.employerId, a.job_id); const { job_id, ...patch } = a; const s = await getStore();
      await s.update("jobs", { id: job_id }, { ...patch, status: "pending" }); return { job_id, status: "pending" };
    }, { view: "employer_jobs" }),
  E("close_job", "Close one of your jobs.", { job_id: z.string().uuid() },
    async (ctx: any, a: any) => { await ownJob(ctx.employerId, a.job_id); await (await getStore()).update("jobs", { id: a.job_id }, { status: "closed" }); return { job_id: a.job_id, status: "closed" }; }, { view: "employer_jobs" }),
  E("get_employer_jobs", "List your jobs.", {},
    async (ctx: any) => { const s = await getStore(); return { jobs: await Promise.all((await s.select("jobs", { employer_id: ctx.employerId })).map(async (j) => ({ ...(await publicJob(j)), status: j.status }))) }; }, { ...ro, view: "employer_jobs" }),
  E("search_anonymous_candidates", "Search discoverable candidates by demonstrated skill, role or minimum score. Returns pseudonymous profiles only.",
    { skill: z.string().max(60).optional(), role: z.string().max(100).optional(), min_score: z.number().min(0).max(100).optional(), limit: z.number().int().min(1).max(25).optional() },
    async (ctx: any, a: any) => ({ candidates: await C.searchAnonymous(ctx.employerId, a) }), { ...ro, audit: true, view: "candidates" }),
  E("get_anonymous_candidate_skills", "Demonstrated skills and score of a discoverable candidate.", { candidate_id: z.string().regex(/^EC-\d{8}$/) },
    async (ctx: any, a: any) => { const v = await C.anonymousView(ctx.employerId, a.candidate_id); return { candidate_id: v.candidate_id, demonstrated_skills: v.demonstrated_skills, learning_path_score: v.learning_path_score ?? null }; }, { ...ro, audit: true, view: "candidate" }),
  E("get_candidate_portfolio", "Approved project evidence for a discoverable candidate. Private repositories and unapproved evidence are never shown.", { candidate_id: z.string().regex(/^EC-\d{8}$/) },
    async (ctx: any, a: any) => { const v = await C.anonymousView(ctx.employerId, a.candidate_id); return { candidate_id: v.candidate_id, project_evidence: v.project_evidence ?? [] }; }, { ...ro, audit: true, view: "candidate" }),
  E("request_candidate_introduction", "Ask a candidate to share specific fields for a stated reason and purpose. The candidate decides.",
    { candidate_id: z.string().regex(/^EC-\d{8}$/), job_id: z.string().uuid().optional(), fields: z.array(z.string()).min(1), reason: z.string().min(5).max(500), purpose: z.string().min(5).max(500), expires_in_days: z.number().int().min(1).max(90).optional() },
    async (ctx: any, a: any) => { if (a.job_id) await ownJob(ctx.employerId, a.job_id); return C.requestIntroduction({ employerId: ctx.employerId, pseudonym: a.candidate_id, jobId: a.job_id, fields: a.fields, reason: a.reason, purpose: a.purpose, expiresInDays: a.expires_in_days }); },
    { view: "intro_request" }),
  E("get_candidate_shared_profile", "Fields approved for one specific request. Supply the request ID returned by get_employer_share_requests; consent is never combined across requests.", { candidate_id: z.string().regex(/^EC-\d{8}$/), request_id: z.string().uuid() },
    async (ctx: any, a: any) => ({ profile: await C.getSharedProfile(ctx.employerId, a.candidate_id, a.request_id) }), { ...ro, audit: true, view: "shared_profile" }),
  E("get_candidate_consent_status", "Status of your requests to a candidate.", { candidate_id: z.string().regex(/^EC-\d{8}$/) },
    async (ctx: any, a: any) => ({ requests: await C.getConsentStatus(ctx.employerId, a.candidate_id) }), { ...ro, view: "consent_status" }),
  E("shortlist_candidate", "Shortlist a candidate (discoverable, or one who applied to your job).", { candidate_id: z.string().regex(/^EC-\d{8}$/), job_id: z.string().uuid() },
    async (ctx: any, a: any) => {
      await ownJob(ctx.employerId, a.job_id); const s = await getStore();
      const [v] = await s.select("candidate_visibility_settings", { pseudonym: a.candidate_id });
      const applied = v && (await s.select("job_applications", { candidate_id: v.candidate_id, job_id: a.job_id })).length > 0;
      if (!v || (v.level !== "discoverable" && !applied)) throw new AppError("not_found", "Candidate not found");
      await s.insert("shortlists", { employer_id: ctx.employerId, candidate_id: v.candidate_id, job_id: a.job_id });
      return { shortlisted: true, candidate_id: a.candidate_id };
    }, { view: "candidates" }),
  E("get_job_applications", "Applications to your job, pseudonymous.", { job_id: z.string().uuid() },
    async (ctx: any, a: any) => { await ownJob(ctx.employerId, a.job_id); const s = await getStore(); return { applications: await Promise.all((await s.select("job_applications", { job_id: a.job_id })).map(applicantView)) }; }, { ...ro, audit: true, view: "applications" }),
  E("update_application_status", "Update an application's status.", { application_id: z.string().uuid(), status: z.enum(["under_review", "shortlisted", "rejected", "interview", "offered"]) },
    async (ctx: any, a: any) => {
      const s = await getStore(); const [ap] = await s.select("job_applications", { id: a.application_id });
      if (!ap) throw new AppError("not_found", "Application not found"); await ownJob(ctx.employerId, ap.job_id);
      await s.update("job_applications", { id: ap.id }, { status: a.status }); return { application_id: ap.id, status: a.status };
    }, { view: "applications" }),
  E("get_employer_subscription", "Your subscription and billing history.", {},
    async (ctx: any) => {
      if (!ctx.employerId) throw new AppError("forbidden", "Create an employer profile first");
      const s = await getStore(); const sub = await getEmployerSubscription(ctx.employerId);
      const bills = (await s.select("payments", { user_id: ctx.userId, kind: "employer" })).map((p) => ({ payment_id: p.id, status: p.status, amount: p.amount, currency: p.currency, paid_at: p.paid_at ?? null }));
      return { subscription: sub && { status: sub.status, price_amount: sub.price_amount, currency: sub.currency, paid_through: sub.paid_through, active: subscriptionActive(sub, new Date(), await graceDays()) }, billing_history: bills };
    }, { ...ro, ...free, view: "subscription_status" }),
  E("get_employer_dashboard", "Hiring overview.", {},
    async (ctx: any) => {
      const s = await getStore(); const jobs = await s.select("jobs", { employer_id: ctx.employerId });
      let apps = 0; for (const j of jobs) apps += (await s.select("job_applications", { job_id: j.id })).length;
      return { jobs: jobs.length, open_jobs: jobs.filter((j) => j.status === "approved").length, applications: apps, shortlisted: (await s.select("shortlists", { employer_id: ctx.employerId })).length, intro_requests: (await s.select("candidate_share_requests", { employer_id: ctx.employerId })).length };
    }, { ...ro, view: "employer_dashboard" }),
  ...onboardingTools("employer"),
];
