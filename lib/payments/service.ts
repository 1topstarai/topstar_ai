import { getStore, UniqueViolation } from "../store";
import { AppError } from "../errors";
import { config, DEFAULT_PRICING, PROMOTIONAL_PRICING, isPromotionActive } from "../config";
import { randomToken, sha256, safeEqual } from "../crypto";
import { audit } from "../audit";
import { checkoutFields, payu, verifyResponseHash } from "../payu";
import { graceDays } from "../entitlements";

export type PlanKind = "fresher" | "employer";

export async function getPlans() {
  const s = await getStore();
  const rows = await s.select("pricing_plans", { active: true });
  const pick = (k: PlanKind) => rows.filter((r) => r.kind === k).sort((a, b) => (a.created_at < b.created_at ? 1 : -1))[0];
  const promo = isPromotionActive();
  return (["fresher", "employer"] as PlanKind[]).map((k) => {
    const r = pick(k);
    const regular = Number(r?.amount ?? DEFAULT_PRICING[k].amount);
    return {
      id: r?.id ?? null, kind: k,
      amount: promo ? PROMOTIONAL_PRICING[k] : regular,
      regular_amount: regular,
      promotional: promo,
      interval: DEFAULT_PRICING[k].interval,
      currency: "INR",
      promo_ends_at: promo ? PROMOTIONAL_PRICING.endsAt : null,
    };
  });
}

/** Price changes create a new INR plan row; paid subscription snapshots are never changed. */
export async function updatePricing(actor: string, kind: PlanKind, amount: number) {
  if (!(amount > 0) || !Number.isFinite(amount)) throw new AppError("invalid", "amount must be positive");
  const s = await getStore();
  await s.update("pricing_plans", { kind, active: true }, { active: false });
  const row = await s.insert("pricing_plans", { kind, amount, currency: "INR", interval: DEFAULT_PRICING[kind].interval, active: true });
  await audit(actor, "pricing.updated", row.id, { kind, amount, currency: "INR" });
  return row;
}

async function createCheckout(userId: string, kind: PlanKind, email: string, name: string, subscriptionId?: string) {
  const plan = (await getPlans()).find((p) => p.kind === kind)!;
  const s = await getStore();
  const [existing] = kind === "fresher" ? await s.select("account_entitlements", { user_id: userId, kind: "fresher_lifetime", status: "active" }) : [];
  if (existing) throw new AppError("conflict", "Fresher access is already active");
  const txnid = `EC${Date.now()}${randomToken(6).replace(/[-_]/g, "x")}`.slice(0, 25);
  const token = randomToken(24);
  const payment = await s.insert("payments", {
    user_id: userId, kind, provider: "payu", provider_txn_id: txnid, amount: plan.amount, currency: "INR",
    status: "pending", subscription_id: subscriptionId ?? null, plan_id: plan.id,
    checkout_token_hash: sha256(token), checkout_expires_at: new Date(Date.now() + 30 * 60e3).toISOString(),
    payer_email: email, payer_name: name,
  });
  return { payment_id: payment.id, status: "pending", amount: plan.amount, currency: "INR", checkout_url: `${config.appUrl}/payment/checkout?p=${payment.id}&t=${token}` };
}

export const createFresherPayment = (userId: string, email: string, name: string) => createCheckout(userId, "fresher", email, name);

export async function createEmployerSubscription(userId: string, employerId: string, email: string, name: string) {
  const s = await getStore();
  const plan = (await getPlans()).find((p) => p.kind === "employer")!;
  const sub = await s.insert("employer_subscriptions", {
    employer_id: employerId, status: "pending", price_amount: plan.amount, currency: "INR", interval: "annual", plan_id: plan.id,
  });
  return { subscription_id: sub.id, ...(await createCheckout(userId, "employer", email, name, sub.id)) };
}

/** Consumes the single-use checkout token and returns a INR PayU hosted-checkout form. */
export async function consumeCheckout(paymentId: string, token: string) {
  const s = await getStore();
  const [p] = await s.select("payments", { id: paymentId });
  if (!p || p.status !== "pending" || p.currency !== "INR" || !p.checkout_token_hash || !safeEqual(sha256(token), p.checkout_token_hash) || new Date(p.checkout_expires_at) < new Date())
    throw new AppError("forbidden", "Checkout link is invalid or already used");
  await s.update("payments", { id: p.id }, { checkout_token_hash: null });
  return checkoutFields({
    txnid: p.provider_txn_id, amount: Number(p.amount).toFixed(2),
    productinfo: p.kind === "fresher" ? "topstar.ai Fresher Lifetime Access" : "topstar.ai Employer Annual Plan",
    firstname: p.payer_name || "User", email: p.payer_email, udf: [p.kind],
    surl: `${config.appUrl}/payment/return`, furl: `${config.appUrl}/payment/return`,
  });
}

/** Verify hash and PayU's server-side transaction record before granting access. */
export async function handlePayuWebhook(params: Record<string, string>) {
  if (!verifyResponseHash(params)) throw new AppError("forbidden", "Invalid webhook hash");
  const s = await getStore();
  const [pay] = await s.select("payments", { provider: "payu", provider_txn_id: params.txnid });
  if (!pay) {
    const eventId = `${params.mihpayid ?? "none"}:${params.txnid}:${params.status}`;
    try { await s.insert("payment_events", { provider: "payu", provider_event_id: eventId, txnid: params.txnid, status: params.status, payload: params }); }
    catch (e) { if (e instanceof UniqueViolation) return { duplicate: true }; throw e; }
    return { ignored: "unknown_txn" };
  }
  if (pay.status === "succeeded") return { duplicate: true };
  const verified = await payu().verifyPayment(params.txnid);
  if (!verified) throw new AppError("unavailable", "Could not verify transaction with PayU");
  if (pay.currency !== "INR" || Math.abs(Number(verified.amount) - Number(pay.amount)) > 0.001 || verified.currency !== "INR")
    throw new AppError("forbidden", "Verified amount/currency mismatch");
  const eventId = `${params.mihpayid ?? "none"}:${params.txnid}:${params.status}`;
  try { await s.insert("payment_events", { provider: "payu", provider_event_id: eventId, txnid: params.txnid, status: params.status, payload: params }); }
  catch (e) { if (e instanceof UniqueViolation) return { duplicate: true }; throw e; }
  try {
    if (verified.status === "success") return await applySuccess(pay, verified.mihpayid);
    if (["failure", "failed", "userCancelled", "bounced"].includes(verified.status)) return await applyFailure(pay);
    return { pending: true };
  } catch (e) {
    await s.delete("payment_events", { provider: "payu", provider_event_id: eventId }).catch(() => undefined);
    throw e;
  }
}

async function applySuccess(pay: any, mihpayid: string) {
  const s = await getStore();
  await s.update("payments", { id: pay.id }, { status: "succeeded", provider_payment_id: mihpayid, paid_at: new Date().toISOString() });
  if (pay.kind === "fresher") {
    const [e] = await s.select("account_entitlements", { user_id: pay.user_id, kind: "fresher_lifetime" });
    if (e) await s.update("account_entitlements", { id: e.id }, { status: "active", payment_id: pay.id });
    else await s.insert("account_entitlements", { user_id: pay.user_id, kind: "fresher_lifetime", status: "active", payment_id: pay.id });
    await s.insert("user_roles", { user_id: pay.user_id, role: "fresher" }).catch(() => undefined);
  } else {
    const [sub] = await s.select("employer_subscriptions", { id: pay.subscription_id });
    const base = sub?.paid_through && new Date(sub.paid_through) > new Date() ? new Date(sub.paid_through) : new Date();
    const next = new Date(base); next.setFullYear(next.getFullYear() + 1);
    await s.update("employer_subscriptions", { id: pay.subscription_id }, {
      status: "active", paid_through: next.toISOString(), failed_attempts: 0, last_payment_id: pay.id, mandate_id: null,
    });
  }
  await audit(null, "payment.succeeded", pay.id, { kind: pay.kind, amount: pay.amount, currency: pay.currency });
  return { activated: true, kind: pay.kind };
}

async function applyFailure(pay: any) {
  const s = await getStore();
  await s.update("payments", { id: pay.id }, { status: "failed" });
  if (pay.kind === "employer" && pay.subscription_id) {
    const [sub] = await s.select("employer_subscriptions", { id: pay.subscription_id });
    if (sub?.paid_through) await s.update("employer_subscriptions", { id: sub.id }, { status: "past_due", failed_attempts: (sub.failed_attempts ?? 0) + 1 });
    else await s.update("employer_subscriptions", { id: sub.id }, { status: "expired" });
  }
  return { failed: true };
}

/** Annual subscriptions renew only after the employer explicitly starts a new checkout. */
export async function startRenewal(_subscriptionId: string): Promise<never> {
  throw new AppError("conflict", "Automatic renewal is disabled. Start a new annual checkout to renew access.");
}

export async function cancelSubscription(actor: string, subscriptionId: string) {
  const s = await getStore();
  const [sub] = await s.select("employer_subscriptions", { id: subscriptionId });
  if (!sub) throw new AppError("not_found", "Subscription not found");
  await s.update("employer_subscriptions", { id: subscriptionId }, { status: "cancelled", cancelled_at: new Date().toISOString() });
  await audit(actor, "subscription.cancelled", subscriptionId);
  return { status: "cancelled", access_until: sub.paid_through };
}

/** Refunds are submitted in INR; full refunds revoke the associated entitlement. */
export async function refundPayment(actor: string, paymentId: string, amount?: number) {
  const s = await getStore();
  const [pay] = await s.select("payments", { id: paymentId });
  if (!pay || pay.status !== "succeeded" || pay.currency !== "INR") throw new AppError("conflict", "Only succeeded INR payments can be refunded");
  const refundAmount = amount ?? Number(pay.amount);
  if (refundAmount <= 0 || refundAmount > Number(pay.amount)) throw new AppError("invalid", "Invalid refund amount");
  const r = await payu().refund(pay.provider_payment_id, refundAmount.toFixed(2), `RF${pay.id}`.slice(0, 30));
  await s.insert("payment_refunds", { payment_id: pay.id, amount: refundAmount, provider_refund_id: r.request_id, status: "processed", actor_id: actor });
  const full = refundAmount >= Number(pay.amount);
  if (full) {
    await s.update("payments", { id: pay.id }, { status: "refunded" });
    if (pay.kind === "fresher") await s.update("account_entitlements", { user_id: pay.user_id, kind: "fresher_lifetime" }, { status: "revoked" });
    else if (pay.subscription_id) await s.update("employer_subscriptions", { id: pay.subscription_id }, { status: "expired", paid_through: new Date().toISOString() });
  }
  await audit(actor, "payment.refunded", pay.id, { amount: refundAmount, currency: "INR", full });
  return { refunded: refundAmount, currency: "INR", full };
}

export async function paymentStatus(userId: string, paymentId?: string) {
  const s = await getStore();
  const rows = (await s.select("payments", { user_id: userId })).sort((a, b) => (a.created_at < b.created_at ? 1 : -1));
  const pick = paymentId ? rows.filter((r) => r.id === paymentId) : rows;
  return pick.map((r) => ({ payment_id: r.id, kind: r.kind, status: r.status, amount: r.amount, currency: r.currency, paid_at: r.paid_at ?? null }));
}

export { graceDays };
