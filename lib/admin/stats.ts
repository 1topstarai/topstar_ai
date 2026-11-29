import { getStore } from "../store";
import { subscriptionActive } from "../entitlements";

const count = async (t: string, f: Record<string, any> = {}) => (await (await getStore()).select(t, f)).length;

export async function dashboardStats() {
  const s = await getStore();
  const roles = await s.select("user_roles");
  const freshers = roles.filter((r) => r.role === "fresher").length;
  const vis = await s.select("candidate_visibility_settings");
  const pays = await s.select("payments");
  const subs = await s.select("employer_subscriptions");
  const reqs = await s.select("candidate_share_requests");
  const approved = reqs.filter((r) => ["approved", "revoked"].includes(r.status)).length;
  const sum = (xs: any[]) => xs.reduce((a, p) => a + Number(p.amount_usd), 0);
  return {
    total_freshers: freshers,
    paid_freshers: (await s.select("account_entitlements", { kind: "fresher_lifetime", status: "active" })).length,
    private_candidates: vis.filter((v) => v.level === "private").length,
    discoverable_candidates: vis.filter((v) => v.level === "discoverable").length,
    total_employers: await count("employer_profiles"),
    active_employers: subs.filter((x) => subscriptionActive(x)).length,
    jobs: await count("jobs"), applications: await count("job_applications"), courses: await count("courses"),
    course_completions: (await s.select("learning_progress", { status: "completed" })).length,
    fresher_revenue_usd: sum(pays.filter((p) => p.kind === "fresher" && p.status === "succeeded")),
    employer_recurring_revenue_usd: sum(pays.filter((p) => p.kind === "employer" && p.status === "succeeded")),
    failed_payments: pays.filter((p) => p.status === "failed").length,
    cancelled_subscriptions: subs.filter((x) => x.status === "cancelled").length,
    consent_requests: reqs.length,
    consent_approval_rate: reqs.length ? Math.round((approved / reqs.length) * 100) : null,
  };
}

export async function revenueReport() {
  const s = await getStore();
  const succeeded = (await s.select("payments", { status: "succeeded" }));
  const byMonth: Record<string, { fresher: number; employer: number }> = {};
  for (const p of succeeded) {
    const m = String(p.paid_at ?? p.created_at).slice(0, 7);
    (byMonth[m] ??= { fresher: 0, employer: 0 })[p.kind as "fresher" | "employer"] += Number(p.amount_usd);
  }
  const mrr = (await s.select("employer_subscriptions")).filter((x) => subscriptionActive(x)).reduce((a, x) => a + Number(x.price_usd), 0);
  const refunds = (await s.select("payment_refunds")).reduce((a, r) => a + Number(r.amount_usd), 0);
  return { by_month: byMonth, mrr_usd: mrr, refunded_usd: refunds, currency: "USD" };
}

export async function privacyMetrics() {
  const s = await getStore();
  const logs = await s.select("candidate_data_access_logs");
  return {
    consent_requests: await count("candidate_share_requests"), active_consents: await count("candidate_share_consents", { status: "active" }),
    revocations: await count("candidate_consent_revocations"), access_events: logs.length, denied_access_events: logs.filter((l) => !l.allowed).length,
    export_requests: await count("candidate_data_exports"), blocks: await count("candidate_employer_blocks"),
  };
}
