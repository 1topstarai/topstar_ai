import { z } from "zod";
import { defineTool, type ToolDef } from "../shared/registry";
import { AppError } from "../../lib/errors";
import { getStore } from "../../lib/store";
import { audit } from "../../lib/audit";
import { createJob, publicJob } from "../../lib/jobs";
import { cancelSubscription, refundPayment, updatePricing } from "../../lib/payments/service";
import { dashboardStats, privacyMetrics, revenueReport } from "../../lib/admin/stats";
import { validateWeights } from "../../lib/scoring";
import { recomputeScore } from "../../lib/learning";

const A = (name: string, d: string, input: any, handler: any, o: Partial<ToolDef> = {}) =>
  defineTool({ name, description: d, ns: "admin", entitlement: "none", audit: true, input, handler, ...o } as any);
const ro = { readOnly: true } as const;
const hi = { confirm: true } as const;
const id = z.string().uuid();

async function setting(key: string, value: unknown, actor: string) {
  const s = await getStore();
  const [e] = await s.select("platform_settings", { key });
  if (e) await s.update("platform_settings", { id: e.id }, { value }); else await s.insert("platform_settings", { key, value });
  await audit(actor, "settings.updated", key, { value });
  return { key, value };
}

/** Generic named-list manager for languages/categories/skills. */
const manage = (table: string, key: string) => async (ctx: any, a: any) => {
  const s = await getStore();
  if (a.action === "list") return { items: await s.select(table) };
  if (a.action === "add") return { item: await s.insert(table, { [key]: a.value, ...(a.data ?? {}) }) };
  if (a.action === "remove") return { removed: await s.delete(table, { [key]: a.value }) };
  throw new AppError("invalid", "unknown action");
};
const manageInput = { action: z.enum(["list", "add", "remove"]), value: z.string().max(120).optional(), data: z.record(z.unknown()).optional() };

export const adminTools: ToolDef[] = [
  A("admin_dashboard", "Platform KPIs.", {}, async () => dashboardStats(), { ...ro, view: "admin_dashboard" }),
  A("admin_list_users", "List users (minimal fields).", { role: z.enum(["fresher", "employer", "admin"]).optional(), search: z.string().max(100).optional() },
    async (_c: any, a: any) => {
      const s = await getStore(); const roles = await s.select("user_roles");
      let users = await s.select("profiles");
      if (a.role) users = users.filter((u) => roles.some((r) => r.user_id === u.id && r.role === a.role));
      if (a.search) users = users.filter((u) => `${u.email} ${u.full_name}`.toLowerCase().includes(a.search.toLowerCase()));
      return { users: users.slice(0, 100).map((u) => ({ user_id: u.id, email: u.email, suspended: !!u.suspended, roles: roles.filter((r) => r.user_id === u.id).map((r) => r.role) })) };
    }, { ...ro, view: "admin_users" }),
  A("admin_get_user", "View one user's account, payment and learning status. Personal-data access is audit-logged. Candidate private profile fields are not included.", { user_id: id },
    async (_c: any, a: any) => {
      const s = await getStore(); const [u] = await s.select("profiles", { id: a.user_id }); if (!u) throw new AppError("not_found", "User not found");
      return { user: { user_id: u.id, email: u.email, full_name: u.full_name, suspended: !!u.suspended }, payments: (await s.select("payments", { user_id: a.user_id })).map((p) => ({ id: p.id, kind: p.kind, status: p.status })), skills_count: (await s.select("candidate_skills", { candidate_id: a.user_id })).length };
    }, { ...ro, view: "admin_user" }),
  A("admin_update_user", "Update a user's display name.", { user_id: id, full_name: z.string().max(120) },
    async (_c: any, a: any) => { await (await getStore()).update("profiles", { id: a.user_id }, { full_name: a.full_name }); return { updated: true }; }, { view: "admin_user" }),
  A("admin_suspend_user", "Suspend a user. Tokens stop working on the next request.", { user_id: id, reason: z.string().max(300) },
    async (ctx: any, a: any) => { const s = await getStore(); await s.update("profiles", { id: a.user_id }, { suspended: true }); await s.update("oauth_tokens", { user_id: a.user_id }, { revoked: true }); await audit(ctx.userId, "user.suspended", a.user_id, { reason: a.reason }); return { suspended: true }; }, { ...hi, view: "admin_user" }),
  A("admin_restore_user", "Restore a suspended user.", { user_id: id },
    async (ctx: any, a: any) => { await (await getStore()).update("profiles", { id: a.user_id }, { suspended: false }); await audit(ctx.userId, "user.restored", a.user_id); return { suspended: false }; }, { view: "admin_user" }),
  A("admin_list_employers", "List employers with company verification and subscription state.", {},
    async () => {
      const s = await getStore();
      return { employers: await Promise.all((await s.select("employer_profiles")).map(async (e) => ({ employer_id: e.id, name: e.display_name, suspended: !!e.suspended, company: (await s.select("companies", { id: e.company_id }))[0]?.name ?? null, verified: !!(await s.select("companies", { id: e.company_id }))[0]?.verified }))) };
    }, { ...ro, view: "admin_employers" }),
  A("admin_verify_employer", "Mark an employer's company as verified.", { employer_id: id },
    async (ctx: any, a: any) => {
      const s = await getStore(); const [e] = await s.select("employer_profiles", { id: a.employer_id }); if (!e?.company_id) throw new AppError("not_found", "Employer has no company");
      await s.update("companies", { id: e.company_id }, { verified: true, verification_status: "verified", verified_by: ctx.userId, verified_at: new Date().toISOString() }); return { verified: true };
    }, { view: "admin_employers" }),
  A("admin_suspend_employer", "Suspend an employer account.", { employer_id: id, reason: z.string().max(300) },
    async (ctx: any, a: any) => { await (await getStore()).update("employer_profiles", { id: a.employer_id }, { suspended: true }); await audit(ctx.userId, "employer.suspended", a.employer_id, { reason: a.reason }); return { suspended: true }; }, { ...hi, view: "admin_employers" }),
  A("admin_list_jobs", "List jobs by status.", { status: z.enum(["pending", "approved", "rejected", "closed"]).optional() },
    async (_c: any, a: any) => { const s = await getStore(); return { jobs: await Promise.all((await s.select("jobs", a.status ? { status: a.status } : {})).map(async (j) => ({ ...(await publicJob(j)), status: j.status }))) }; }, { ...ro, view: "admin_jobs" }),
  A("admin_create_job", "Create an admin-verified job or a clearly labelled demo job.",
    { title: z.string(), company_name: z.string(), description: z.string(), location: z.string(), skills: z.array(z.string()).min(1), experience: z.string(), employment_type: z.string(), salary: z.string().optional(), application_url: z.string().url().optional(), application_process: z.string().optional(), source: z.enum(["admin", "api", "feed", "demo"]).default("admin"), expires_at: z.string().datetime().optional() },
    async (_c: any, a: any) => { const j = await createJob(a, { autoApprove: true }); return { job_id: j.id, status: j.status, is_demo: j.is_demo }; }, { view: "admin_jobs" }),
  A("admin_update_job", "Edit a job.", { job_id: id, title: z.string().optional(), description: z.string().optional(), location: z.string().optional(), salary: z.string().optional(), expires_at: z.string().datetime().optional() },
    async (_c: any, a: any) => { const { job_id, ...p } = a; await (await getStore()).update("jobs", { id: job_id }, p); return { updated: true }; }, { view: "admin_jobs" }),
  A("admin_delete_job", "Permanently delete a job.", { job_id: id },
    async (ctx: any, a: any) => { const n = await (await getStore()).delete("jobs", { id: a.job_id }); await audit(ctx.userId, "job.deleted", a.job_id); return { deleted: n }; }, { ...hi, view: "admin_jobs" }),
  A("admin_approve_job", "Approve a pending job and stamp last-verified.", { job_id: id },
    async (_c: any, a: any) => { await (await getStore()).update("jobs", { id: a.job_id }, { status: "approved", last_verified_at: new Date().toISOString() }); return { status: "approved" }; }, { view: "admin_jobs" }),
  A("admin_reject_job", "Reject a job.", { job_id: id, reason: z.string().max(300) },
    async (_c: any, a: any) => { await (await getStore()).update("jobs", { id: a.job_id }, { status: "rejected", reject_reason: a.reason }); return { status: "rejected" }; }, { view: "admin_jobs" }),
  A("admin_list_courses", "List courses.", {}, async () => ({ courses: (await (await getStore()).select("courses")).map((c) => ({ course_id: c.id, title: c.title, status: c.status, generated_by: c.generated_by })) }), { ...ro, view: "admin_courses" }),
  A("admin_create_course", "Create a course.", { title: z.string().max(160), job_id: id.optional() },
    async (_c: any, a: any) => { const c = await (await getStore()).insert("courses", { title: a.title, job_id: a.job_id ?? null, status: "draft", generated_by: "admin", language: "en" }); return { course_id: c.id }; }, { view: "admin_courses" }),
  A("admin_update_course", "Edit a course title.", { course_id: id, title: z.string().max(160) },
    async (_c: any, a: any) => { await (await getStore()).update("courses", { id: a.course_id }, { title: a.title }); return { updated: true }; }, { view: "admin_courses" }),
  A("admin_publish_course", "Mark a course as human-reviewed and published.", { course_id: id },
    async (ctx: any, a: any) => { const s = await getStore(); await s.update("courses", { id: a.course_id }, { status: "published", reviewed_by: ctx.userId }); await s.update("assignments", { course_id: a.course_id }, { rubric_reviewed: true }); return { status: "published" }; }, { view: "admin_courses" }),
  A("admin_archive_course", "Archive a course.", { course_id: id },
    async (_c: any, a: any) => { await (await getStore()).update("courses", { id: a.course_id }, { status: "archived" }); return { status: "archived" }; }, { view: "admin_courses" }),
  A("admin_list_assignments", "List assignment evaluations (pseudonymous candidate refs).", {},
    async () => { const s = await getStore(); return { evaluations: (await s.select("assignment_evaluations")).map((e) => ({ evaluation_id: e.id, skill: e.skill, score: e.score, evaluator: e.evaluator, reviewed: !!e.admin_reviewed })) }; }, { ...ro, view: "admin_assignments" }),
  A("admin_review_assignment", "Override or confirm an evaluation score after human review.", { evaluation_id: id, score: z.number().min(0).max(100), note: z.string().max(500).optional() },
    async (ctx: any, a: any) => {
      const s = await getStore(); const [e] = await s.update("assignment_evaluations", { id: a.evaluation_id }, { score: a.score, admin_reviewed: true, review_note: a.note ?? null });
      if (!e) throw new AppError("not_found", "Evaluation not found"); await recomputeScore(e.candidate_id); await audit(ctx.userId, "evaluation.reviewed", a.evaluation_id); return { updated: true };
    }, { view: "admin_assignments" }),
  A("admin_list_payments", "List payments.", { status: z.string().optional() },
    async (_c: any, a: any) => ({ payments: (await (await getStore()).select("payments", a.status ? { status: a.status } : {})).map((p) => ({ payment_id: p.id, kind: p.kind, status: p.status, amount_usd: p.amount_usd, txnid: p.provider_txn_id })) }), { ...ro, view: "admin_payments" }),
  A("admin_get_payment", "Payment with its webhook events.", { payment_id: id },
    async (_c: any, a: any) => { const s = await getStore(); const [p] = await s.select("payments", { id: a.payment_id }); if (!p) throw new AppError("not_found", "Payment not found"); return { payment: { id: p.id, kind: p.kind, status: p.status, amount_usd: p.amount_usd, txnid: p.provider_txn_id }, events: (await s.select("payment_events", { txnid: p.provider_txn_id })).map((e) => ({ status: e.status, at: e.created_at })), refunds: await s.select("payment_refunds", { payment_id: p.id }) }; }, { ...ro, view: "admin_payment" }),
  A("admin_refund_payment", "Refund a payment through PayU and apply the entitlement policy (fresher access revoked on full refund; employer subscription ended).", { payment_id: id, amount_usd: z.number().positive().optional() },
    async (ctx: any, a: any) => refundPayment(ctx.userId, a.payment_id, a.amount_usd), { ...hi, view: "admin_payment" }),
  A("admin_list_subscriptions", "List employer subscriptions.", {}, async () => ({ subscriptions: (await (await getStore()).select("employer_subscriptions")).map((x) => ({ subscription_id: x.id, employer_id: x.employer_id, status: x.status, price_usd: x.price_usd, paid_through: x.paid_through })) }), { ...ro, view: "admin_subscriptions" }),
  A("admin_cancel_subscription", "Cancel a subscription (access continues to paid-through date).", { subscription_id: id },
    async (ctx: any, a: any) => cancelSubscription(ctx.userId, a.subscription_id), { ...hi, view: "admin_subscriptions" }),
  A("admin_update_pricing", "Set a new price for NEW purchases. Existing subscriptions keep their price.", { kind: z.enum(["fresher", "employer"]), amount_usd: z.number().positive() },
    async (ctx: any, a: any) => { await updatePricing(ctx.userId, a.kind, a.amount_usd); return { kind: a.kind, amount_usd: a.amount_usd, note: "Existing subscriptions are unchanged." }; }, { ...hi, view: "admin_pricing" }),
  A("admin_get_revenue_report", "Revenue by month, MRR and refunds.", {}, async () => revenueReport(), { ...ro, view: "admin_revenue" }),
  A("admin_get_platform_analytics", "Platform analytics.", {}, async () => {
    const s = await getStore(); const scores = await s.select("learning_path_scores");
    const buckets: Record<string, number> = {}; for (const r of scores) { const b = `${Math.floor(r.overall / 20) * 20}`; buckets[b] = (buckets[b] ?? 0) + 1; }
    return { ...(await dashboardStats()), score_distribution: buckets };
  }, { ...ro, view: "admin_analytics" }),
  A("admin_manage_languages", "List/add/remove interface languages.", manageInput, manage("languages", "code")),
  A("admin_manage_categories", "List/add/remove job categories.", manageInput, manage("job_categories", "name")),
  A("admin_manage_skills", "List/add/remove taxonomy skills.", manageInput, async (c: any, a: any) => (a.action === "add" ? manage("skills", "name")(c, { ...a, data: { slug: a.value?.toLowerCase(), ...(a.data ?? {}) } }) : manage("skills", "name")(c, a))),
  A("admin_get_audit_logs", "Recent audit log entries.", { action_prefix: z.string().max(60).optional(), limit: z.number().int().min(1).max(500).default(100) },
    async (_c: any, a: any) => ({ logs: (await (await getStore()).select("audit_logs")).filter((l) => !a.action_prefix || l.action.startsWith(a.action_prefix)).slice(-a.limit) }), { ...ro, view: "admin_audit" }),
  A("admin_update_platform_settings", "Change a platform setting (grace days, AI provider/model).", { key: z.enum(["subscription_grace_days", "ai_provider", "ai_model"]), value: z.union([z.string(), z.number()]) },
    async (ctx: any, a: any) => {
      if (a.key === "subscription_grace_days" && !(Number(a.value) >= 0 && Number(a.value) <= 30)) throw new AppError("invalid", "grace days must be 0-30");
      return setting(a.key, a.key === "subscription_grace_days" ? Number(a.value) : a.value, ctx.userId);
    }, { ...hi, view: "admin_settings" }),
  A("admin_get_consent_audit", "Consent requests, approvals and revocations. Candidates appear only by pseudonym.", {},
    async () => {
      const s = await getStore(); const vis = await s.select("candidate_visibility_settings"); const ps = new Map(vis.map((v) => [v.candidate_id, v.pseudonym]));
      return { requests: (await s.select("candidate_share_requests")).map((r) => ({ request_id: r.id, candidate: ps.get(r.candidate_id), employer_id: r.employer_id, fields: r.requested_fields, status: r.status, purpose: r.purpose })), revocations: (await s.select("candidate_consent_revocations")).map((r) => ({ candidate: ps.get(r.candidate_id), employer_id: r.employer_id, at: r.revoked_at })), access: (await s.select("candidate_data_access_logs")).map((l) => ({ candidate: ps.get(l.candidate_id), employer_id: l.employer_id, kind: l.access_kind, allowed: l.allowed, at: l.created_at })) };
    }, { ...ro, view: "admin_consent_audit" }),
  A("admin_get_privacy_metrics", "Aggregate privacy metrics.", {}, async () => privacyMetrics(), { ...ro, view: "admin_privacy" }),
  A("admin_manage_score_weights", "Set Learning Path Score weights (must sum to 1). Applies to new scores; model version is recorded.", { practical: z.number(), assessments: z.number(), coverage: z.number(), projects: z.number() },
    async (ctx: any, a: any) => { validateWeights(a); return setting("score_weights", a, ctx.userId); }, { ...hi, view: "admin_settings" }),
  A("admin_review_score_dispute", "Resolve a score dispute.", { dispute_id: id, resolution: z.enum(["upheld", "rejected"]), note: z.string().max(500).optional() },
    async (ctx: any, a: any) => {
      const s = await getStore(); const [d] = await s.update("score_disputes", { id: a.dispute_id }, { status: a.resolution, resolution_note: a.note ?? null, resolved_by: ctx.userId });
      if (!d) throw new AppError("not_found", "Dispute not found"); if (a.resolution === "upheld") await recomputeScore(d.candidate_id); return { status: a.resolution };
    }, { view: "admin_disputes" }),
  A("admin_manage_github_integration", "Enable or disable the GitHub integration platform-wide.", { enabled: z.boolean() },
    async (ctx: any, a: any) => setting("github_enabled", a.enabled, ctx.userId), { ...hi, view: "admin_settings" }),
  A("admin_manage_payment_settings", "Set payment mode flags (never secrets).", { retry_attempts: z.number().int().min(0).max(5) },
    async (ctx: any, a: any) => setting("payment_retry_attempts", a.retry_attempts, ctx.userId), { ...hi, view: "admin_settings" }),
];
