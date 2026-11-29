import { z } from "zod";
import { defineTool, type ToolDef } from "../shared/registry";
import { onboardingTools } from "../shared/onboarding";
import { AppError } from "../../lib/errors";
import { getStore } from "../../lib/store";
import { getJob, jobSkills, matchJobs, publicJob, searchJobs } from "../../lib/jobs";
import * as L from "../../lib/learning";
import * as G from "../../lib/github";
import * as C from "../../lib/privacy/consent";
import { hasFresherAccess } from "../../lib/entitlements";
import { labels } from "../../lib/i18n";

const LANGS = ["en", "ta", "hi", "te", "kn", "ml"] as const;
const F = (name: string, d: string, input: any, handler: any, o: Partial<ToolDef> = {}) =>
  defineTool({ name, description: d, ns: "fresher", entitlement: "fresher", input, handler, ...o } as any);
const free = { entitlement: "none" } as const;
const ro = { readOnly: true } as const;

async function profile(userId: string) {
  const s = await getStore();
  const [p] = await s.select("candidate_profiles", { user_id: userId });
  return p ?? (await s.insert("candidate_profiles", { user_id: userId, language: "en" }));
}
async function lang(userId: string) { return (await profile(userId)).language ?? "en"; }

export const fresherTools: ToolDef[] = [
  F("search_jobs", "Search real, approved job listings. Demo listings are clearly labelled. Never invents vacancies.",
    { query: z.string().max(300).optional(), location: z.string().max(100).optional(), skill: z.string().max(60).optional(), limit: z.number().int().min(1).max(25).optional() },
    async (c: any, a: any) => ({ jobs: await searchJobs(a), labels: labels(await lang(c.userId)) }), { ...ro, view: "jobs" }),
  F("save_job", "Save a job to your shortlist. Saving is private and shares nothing with employers.", { job_id: z.string().uuid() },
    async (ctx: any, a: any) => {
      await getJob(a.job_id); const s = await getStore();
      if (!(await s.select("saved_jobs", { user_id: ctx.userId, job_id: a.job_id })).length) await s.insert("saved_jobs", { user_id: ctx.userId, job_id: a.job_id });
      return { saved: true };
    }, { view: "saved" }),
  F("get_job_details", "Get the full details and requirements of one job.", { job_id: z.string().uuid() },
    async (_c: any, a: any) => ({ job: await publicJob(await getJob(a.job_id)) }), { ...ro, view: "job" }),
  F("save_candidate_profile", "Create or update your private, resume-free fresher profile. Name, email, phone, age and gender are not part of employer discovery. College, CGPA, internships and certifications stay private unless you approve a specific employer request.",
    {
      age: z.number().int().min(16).max(100).optional(), gender: z.string().max(40).optional(),
      country: z.string().max(80).optional(), city: z.string().max(80).optional(),
      college_name: z.string().max(180).optional(), degree: z.string().max(120).optional(), cgpa: z.string().max(24).optional(),
      preferred_role: z.string().max(120).optional(), language: z.enum(LANGS).optional(),
      internship_experience: z.string().max(1500).optional(), certifications: z.string().max(1500).optional(),
      education_category: z.string().max(80).optional(), education_details: z.string().max(1000).optional(),
      availability: z.string().max(80).optional(), skills: z.array(z.string().max(60)).max(50).optional(),
    },
    async (ctx: any, a: any) => {
      const s = await getStore(); await profile(ctx.userId);
      const { skills, ...rest } = a;
      await s.update("candidate_profiles", { user_id: ctx.userId }, rest);
      for (const k of skills ?? []) await L.upsertSkill(ctx.userId, k, "claimed", null); // self-declared only
      if (rest.preferred_role) await C.updateVisibility(ctx.userId, {}).then(() => s.update("candidate_visibility_settings", { candidate_id: ctx.userId }, { preferred_role: rest.preferred_role }));
      return { saved: true, note: "Your profile was saved privately. Name and contact details are not collected in this profile form." };
    }, { view: "profile" }),
  F("get_candidate_profile", "Read your own full profile.", {},
    async (ctx: any) => {
      const p = await profile(ctx.userId);
      // Identity and contact fields are deliberately excluded from the career-profile form response.
      const privateCareerFields = Object.fromEntries(
        Object.entries(p).filter(([key]) => !["id", "user_id", "phone", "address_detail", "resume_path", "github_url"].includes(key)),
      );
      return { profile: privateCareerFields };
    }, { ...ro, view: "profile" }),
  F("assess_candidate", "Take a short skill assessment. Answers are indexes of chosen options. Passing records an independently assessed skill.",
    { skill: z.string().max(60), answers: z.array(z.number().int().min(0).max(10)).max(20) },
    async (ctx: any, a: any) => L.assessSkill(ctx.userId, a.skill, a.answers), { view: "assessment" }),
  F("create_learning_path", "Build a personalised learning path from a job's real requirements and your skill gaps.", { job_id: z.string().uuid() },
    async (ctx: any, a: any) => L.createLearningPath(ctx.userId, a.job_id, await lang(ctx.userId)), { view: "course" }),
  F("get_course", "Show a course with lessons, assignments and your progress.", { course_id: z.string().uuid() },
    async (ctx: any, a: any) => L.getCourse(a.course_id, ctx.userId), { ...ro, view: "course" }),
  F("teach_lesson", "Open a lesson: objectives, explanation, example, exercise and questions.", { lesson_id: z.string().uuid() },
    async (ctx: any, a: any) => L.teachLesson(ctx.userId, a.lesson_id), { view: "lesson" }),
  F("submit_assignment", "Submit practical work for an assignment.", { assignment_id: z.string().uuid(), content: z.string().min(20).max(20000) },
    async (ctx: any, a: any) => L.submitAssignment(ctx.userId, a.assignment_id, a.content), { view: "assignment" }),
  F("evaluate_assignment", "Evaluate a submission against its rubric and record the evidence.", { submission_id: z.string().uuid() },
    async (ctx: any, a: any) => L.evaluateAssignment(ctx.userId, a.submission_id, await lang(ctx.userId)), { view: "evaluation" }),
  F("get_candidate_progress", "Your learning progress across paths.", {},
    async (ctx: any) => {
      const s = await getStore();
      const paths = await s.select("learning_paths", { candidate_id: ctx.userId });
      return { paths: await Promise.all(paths.map(async (p) => ({ learning_path_id: p.id, ...(await L.getCourse(p.course_id, ctx.userId)) }))) };
    }, { ...ro, view: "progress" }),
  F("get_skill_profile", "Your skills and how each was evidenced: claimed, inferred, demonstrated or independently assessed.", {},
    async (ctx: any) => ({ skills: (await (await getStore()).select("candidate_skills", { candidate_id: ctx.userId })).map((k) => ({ skill: k.skill, level: k.level, score: k.score })) }), { ...ro, view: "skills" }),
  F("build_candidate_portfolio", "Add a portfolio project. It is private unless you set public=true.",
    { title: z.string().max(120), summary: z.string().max(2000), url: z.string().url().optional(), public: z.boolean().default(false) },
    async (ctx: any, a: any) => {
      const s = await getStore();
      await s.insert("candidate_portfolios", { candidate_id: ctx.userId, title: a.title, summary: a.summary, url: a.url ?? null, public: a.public });
      return { portfolio: (await s.select("candidate_portfolios", { candidate_id: ctx.userId })).map((p) => ({ title: p.title, public: p.public })) };
    }, { view: "portfolio" }),
  F("match_jobs", "Rank real jobs by fit with your skills.", { limit: z.number().int().min(1).max(25).optional() },
    async (ctx: any, a: any) => ({ matches: await matchJobs(ctx.userId, a.limit) }), { ...ro, view: "matches" }),
  F("apply_for_job", "Apply for a job. Your identity is NOT disclosed: employers see only a pseudonymous ID unless you approve a sharing request.",
    { job_id: z.string().uuid(), note: z.string().max(1000).optional() },
    async (ctx: any, a: any) => {
      const job = await getJob(a.job_id); const s = await getStore();
      if ((await s.select("job_applications", { job_id: a.job_id, candidate_id: ctx.userId })).length) throw new AppError("conflict", "Already applied");
      const external = !job.employer_id;
      const app = await s.insert("job_applications", { job_id: a.job_id, candidate_id: ctx.userId, note: a.note ?? null, status: external ? "external" : "submitted" });
      return { application_id: app.id, status: app.status, ...(external ? { apply_at: job.application_url ?? job.application_process, note: "Complete this application with the employer directly." } : {}) };
    }, { view: "application" }),
  F("get_application_status", "Status of your applications.", {},
    async (ctx: any) => {
      const s = await getStore(); const apps = await s.select("job_applications", { candidate_id: ctx.userId });
      return { applications: await Promise.all(apps.map(async (x) => ({ application_id: x.id, status: x.status, job: (await s.select("jobs", { id: x.job_id }))[0]?.title }))) };
    }, { ...ro, view: "applications" }),
  F("get_candidate_dashboard", "Overview: entitlements, score, progress, applications and pending sharing requests.", {},
    async (ctx: any) => {
      const s = await getStore();
      const reqs = await C.listRequestsForCandidate(ctx.userId);
      return {
        fresher_access: await hasFresherAccess(ctx.userId), score: await L.latestScore(ctx.userId),
        applications: (await s.select("job_applications", { candidate_id: ctx.userId })).length,
        pending_share_requests: reqs.filter((r) => r.status === "pending").length,
        learning_paths: (await s.select("learning_paths", { candidate_id: ctx.userId })).length,
      };
    }, { ...ro, ...free, view: "dashboard" }),
  F("get_privacy_settings", "Your visibility settings. Private by default.", {},
    async (ctx: any) => { const v = await C.ensureVisibility(ctx.userId); const { id, candidate_id, ...rest } = v; return { settings: rest, explanation: "Employers cannot discover you unless level is 'discoverable'." }; },
    { ...ro, ...free, view: "privacy" }),
  F("update_privacy_settings", "Change visibility. Each option is off until you turn it on. Going private is always allowed.",
    {
      level: z.enum(["private", "discoverable"]).optional(), show_location: z.boolean().optional(), show_education_category: z.boolean().optional(),
      show_score: z.boolean().optional(), show_github_evidence: z.boolean().optional(), show_availability: z.boolean().optional(), preferred_role: z.string().max(120).optional(),
    },
    async (ctx: any, a: any) => {
      if (a.level === "discoverable" && !(await hasFresherAccess(ctx.userId))) throw new AppError("payment_required", "Fresher access is required to become discoverable");
      const v = await C.updateVisibility(ctx.userId, a);
      return { settings: { level: v.level, show_location: v.show_location, show_education_category: v.show_education_category, show_score: v.show_score, show_github_evidence: v.show_github_evidence, show_availability: v.show_availability } };
    }, { ...free, view: "privacy" }),
  F("connect_github", "Start the GitHub connection (public data by default). Set include_private only if you want to separately authorise private repositories.",
    { include_private: z.boolean().default(false) },
    async (ctx: any, a: any) => G.startConnect(ctx.userId, a.include_private), { view: "github" }),
  F("disconnect_github", "Disconnect GitHub, revoke the token and delete GitHub-derived evidence.", { keep_derived: z.boolean().default(false) },
    async (ctx: any, a: any) => G.disconnect(ctx.userId, { deleteDerived: !a.keep_derived }), { ...free, view: "github" }),
  F("get_github_connection", "Show the connected GitHub account (never the token).", {},
    async (ctx: any) => G.connection(ctx.userId), { ...ro, ...free, view: "github" }),
  F("list_github_repositories", "List repositories you can choose from.", {},
    async (ctx: any) => ({ repositories: await G.listRepos(ctx.userId) }), { ...ro, view: "github" }),
  F("select_github_repositories", "Choose repositories to review, exclude others, and opt specific ones in to employer-visible evidence.",
    { select: z.array(z.string()).max(50).default([]), exclude: z.array(z.string()).max(50).default([]), share_with_employers: z.array(z.string()).max(50).default([]) },
    async (ctx: any, a: any) => G.selectRepos(ctx.userId, a.select, a.exclude, a.share_with_employers), { view: "github" }),
  F("get_github_project_evidence", "Refresh and show evidence from selected repositories. Commits, stars and followers are not used.", { refresh: z.boolean().default(false) },
    async (ctx: any, a: any) => { if (a.refresh) await G.refreshEvidence(ctx.userId); return { evidence: await G.evidence(ctx.userId) }; }, { view: "github_evidence" }),
  F("get_learning_path_score", "Your transparent Learning Path Score (0-100) with confidence, sources and model version. Hide, dispute or request reassessment.",
    { hide: z.boolean().optional(), dispute_reason: z.string().max(1000).optional(), reassess: z.boolean().optional() },
    async (ctx: any, a: any) => {
      if (a.hide !== undefined) await L.setScoreHidden(ctx.userId, a.hide);
      const dispute = a.dispute_reason ? await L.disputeScore(ctx.userId, a.dispute_reason) : undefined;
      if (a.reassess) await L.recomputeScore(ctx.userId);
      return { score: await L.latestScore(ctx.userId), dispute };
    }, { view: "score" }),
  F("get_score_evidence", "The evidence behind your latest score.", {},
    async (ctx: any) => ({ evidence: await L.scoreEvidence(ctx.userId) }), { ...ro, view: "score_evidence" }),
  F("get_employer_share_requests", "Employer requests to see your information, with employer, company, verification, job, fields, reason, purpose and expiry.", {},
    async (ctx: any) => ({ requests: await C.listRequestsForCandidate(ctx.userId) }), { ...ro, ...free, view: "share_requests" }),
  F("approve_employer_share_request", "Approve a request for specific fields only. No fields are pre-selected.",
    { request_id: z.string().uuid(), approved_fields: z.array(z.string()).min(1), expires_in_days: z.number().int().min(1).max(90).optional() },
    async (ctx: any, a: any) => { if (!(await hasFresherAccess(ctx.userId))) throw new AppError("payment_required", "Fresher access required"); const c = await C.approveRequest(ctx.userId, a.request_id, a.approved_fields, a.expires_in_days); return { consent_id: c.id, approved_fields: c.approved_fields, expires_at: c.expires_at }; },
    { view: "share_requests" }),
  F("reject_employer_share_request", "Reject a request, optionally blocking that employer.", { request_id: z.string().uuid(), block_employer: z.boolean().default(false) },
    async (ctx: any, a: any) => C.rejectRequest(ctx.userId, a.request_id, a.block_employer), { ...free, view: "share_requests" }),
  F("configure_employer_share_request", "Narrow the fields and/or expiry of a pending request before approving it.",
    { request_id: z.string().uuid(), fields: z.array(z.string()).min(1).optional(), expires_in_days: z.number().int().min(1).max(90).optional() },
    async (ctx: any, a: any) => {
      const s = await getStore(); const [r] = await s.select("candidate_share_requests", { id: a.request_id, candidate_id: ctx.userId });
      if (!r || r.status !== "pending") throw new AppError("not_found", "Pending request not found");
      const patch: any = {};
      if (a.fields) { const extra = a.fields.filter((f: string) => !r.requested_fields.includes(f)); if (extra.length) throw new AppError("invalid", "You can only narrow the requested fields"); patch.requested_fields = a.fields; }
      if (a.expires_in_days) patch.expires_at = new Date(Date.now() + a.expires_in_days * 864e5).toISOString();
      await s.update("candidate_share_requests", { id: r.id }, patch);
      return { request_id: r.id, ...patch };
    }, { ...free, view: "share_requests" }),
  F("revoke_employer_consent", "Revoke an employer's access. Future access stops immediately.", { request_id: z.string().uuid(), reason: z.string().max(500).optional() },
    async (ctx: any, a: any) => C.revokeConsent(ctx.userId, a.request_id, a.reason), { ...free, view: "share_requests" }),
  F("get_candidate_access_history", "Every time an employer accessed (or was denied) your data.", {},
    async (ctx: any) => ({ history: await C.accessHistory(ctx.userId) }), { ...ro, ...free, view: "access_history" }),
  ...onboardingTools("fresher"),
];
