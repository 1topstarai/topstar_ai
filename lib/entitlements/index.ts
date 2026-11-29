import { getStore } from "../store";

export async function graceDays(): Promise<number> {
  const s = await getStore();
  const [r] = await s.select("platform_settings", { key: "subscription_grace_days" });
  return typeof r?.value === "number" ? r.value : Number(r?.value ?? 7);
}

/** Employer features allowed only for verified paid periods (or within grace after a failed renewal). */
export function subscriptionActive(sub: any, now = new Date(), grace = 7): boolean {
  if (!sub || !sub.paid_through) return false;
  const paid = new Date(sub.paid_through).getTime();
  if (sub.status === "active" || sub.status === "cancelled") return now.getTime() < paid; // cancelled: valid until paid-through
  if (sub.status === "past_due") return now.getTime() < paid + grace * 864e5;
  return false;
}

export async function getEmployerSubscription(employerId: string) {
  const s = await getStore();
  const subs = (await s.select("employer_subscriptions", { employer_id: employerId })).sort((a, b) => (a.created_at < b.created_at ? 1 : -1));
  return subs[0] ?? null;
}

export async function hasEmployerAccess(employerId: string, now = new Date()) {
  return subscriptionActive(await getEmployerSubscription(employerId), now, await graceDays());
}

export async function hasFresherAccess(userId: string) {
  const s = await getStore();
  const [e] = await s.select("account_entitlements", { user_id: userId, kind: "fresher_lifetime" });
  return e?.status === "active";
}

export async function getEntitlements(userId: string) {
  const s = await getStore();
  const roles = (await s.select("user_roles", { user_id: userId })).map((r) => r.role as string);
  const [emp] = await s.select("employer_profiles", { user_id: userId });
  return {
    roles,
    fresher_access: await hasFresherAccess(userId),
    employer_access: emp ? await hasEmployerAccess(emp.id) : false,
  };
}

/** Expire subscriptions that are past paid-through + grace and not renewed. Run from a cron. */
export async function expireSubscriptions(now = new Date()) {
  const s = await getStore();
  const grace = await graceDays();
  let n = 0;
  for (const sub of await s.select("employer_subscriptions")) {
    if (["expired"].includes(sub.status) || !sub.paid_through) continue;
    const limit = new Date(sub.paid_through).getTime() + (sub.status === "past_due" ? grace * 864e5 : 0);
    if (sub.status !== "pending" && now.getTime() >= limit) { await s.update("employer_subscriptions", { id: sub.id }, { status: "expired" }); n++; }
  }
  return n;
}
