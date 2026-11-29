import { describe, expect, it } from "vitest";
import { FakePayu, call, ctx, mkEmployer, mkUser, webhookParams } from "./helpers";
import { setPayuClient, verifyResponseHash, checkoutFields, requestHash } from "../lib/payu";
import { handlePayuWebhook, consumeCheckout, refundPayment, updatePricing, getPlans, startRenewal } from "../lib/payments/service";
import { expireSubscriptions, getEntitlements, hasEmployerAccess, subscriptionActive } from "../lib/entitlements";
import { getStore } from "../lib/store";

async function fresherPayment() {
  const uid = await mkUser("fresher");
  const r = await call("fresher", "create_fresher_payment", ctx(uid, "fresher"));
  const p = (r.structuredContent as any);
  const [row] = await (await getStore()).select("payments", { id: p.payment_id });
  return { uid, p, row };
}

describe("payments: creation", () => {
  it("default prices are USD 10 one-time / USD 299 monthly", async () => {
    const plans = await getPlans();
    expect(plans).toEqual([
      expect.objectContaining({ kind: "fresher", amount_usd: 10, interval: "one_time", currency: "USD" }),
      expect.objectContaining({ kind: "employer", amount_usd: 299, interval: "monthly", currency: "USD" }),
    ]);
  });

  it("fresher payment is pending and grants nothing; checkout URL has no account secret", async () => {
    const { uid, p, row } = await fresherPayment();
    expect(row.status).toBe("pending");
    expect(p.checkout_url).toMatch(/^https:\/\/topstar\.ai\/payment\/checkout\?p=/);
    expect((await getEntitlements(uid)).fresher_access).toBe(false);
    expect(JSON.stringify(p)).not.toContain("testsalt");
  });

  it("fails closed when USD is not enabled on the merchant (no silent INR)", async () => {
    process.env.PAYU_USD_ENABLED = "false";
    try {
      const uid = await mkUser("fresher");
      const r = await call("fresher", "create_fresher_payment", ctx(uid, "fresher"));
      expect(r.isError).toBe(true);
      expect(r.content[0].text).toMatch(/USD/);
    } finally { process.env.PAYU_USD_ENABLED = "true"; }
  });

  it("checkout token is single-use and the form is correctly hashed with USD", async () => {
    const { p } = await fresherPayment();
    const u = new URL(p.checkout_url);
    const form = await consumeCheckout(u.searchParams.get("p")!, u.searchParams.get("t")!);
    expect(form.fields.currency).toBe("USD"); expect(form.fields.amount).toBe("10.00");
    expect(form.fields.hash).toBe(requestHash({ txnid: form.fields.txnid, amount: "10.00", productinfo: form.fields.productinfo, firstname: form.fields.firstname, email: form.fields.email, surl: "", furl: "", udf: ["fresher"] }, "testkey", "testsalt"));
    expect(JSON.stringify(form)).not.toContain("testsalt");
    await expect(consumeCheckout(u.searchParams.get("p")!, u.searchParams.get("t")!)).rejects.toThrow();
  });

  it("employer subscription form requests a recurring mandate", async () => {
    const e = await mkEmployer(false);
    const r = await call("employer", "create_employer_subscription", ctx(e.uid, "employer"));
    const u = new URL((r.structuredContent as any).checkout_url);
    const form = await consumeCheckout(u.searchParams.get("p")!, u.searchParams.get("t")!);
    expect(form.fields.si).toBe("1"); expect(JSON.parse(form.fields.si_details).billingCycle).toBe("MONTHLY");
    expect(form.fields.amount).toBe("299.00");
  });
});

describe("payments: webhook", () => {
  it("rejects tampered hash, and a success redirect alone never activates", async () => {
    const { uid, row } = await fresherPayment();
    setPayuClient(new FakePayu());
    await expect(handlePayuWebhook(webhookParams({ txnid: row.provider_txn_id, amount: "10.00", tamper: true }))).rejects.toThrow(/hash/i);
    expect((await getEntitlements(uid)).fresher_access).toBe(false);
  });

  it("verifies independently with PayU, then activates the fresher entitlement", async () => {
    const { uid, row } = await fresherPayment();
    const fake = new FakePayu(); setPayuClient(fake);
    const r = await handlePayuWebhook(webhookParams({ txnid: row.provider_txn_id, amount: "10.00", kind: "fresher" }));
    expect(r).toMatchObject({ activated: true });
    expect(fake.verifyCalls).toBe(1);
    expect((await getEntitlements(uid)).fresher_access).toBe(true);
  });

  it("does not consume a webhook event when PayU verification is temporarily unavailable", async () => {
    const { uid, row } = await fresherPayment();
    const unavailable = new FakePayu();
    unavailable.verifyPayment = async () => null;
    setPayuClient(unavailable);
    const w = webhookParams({ txnid: row.provider_txn_id, amount: "10.00" });
    await expect(handlePayuWebhook(w)).rejects.toThrow(/verify transaction/i);
    expect(await (await getStore()).select("payment_events")).toHaveLength(0);
    expect((await getEntitlements(uid)).fresher_access).toBe(false);

    const recovered = new FakePayu();
    setPayuClient(recovered);
    expect(await handlePayuWebhook(w)).toMatchObject({ activated: true });
    expect(recovered.verifyCalls).toBe(1);
    expect((await getEntitlements(uid)).fresher_access).toBe(true);
    expect(await (await getStore()).select("payment_events")).toHaveLength(1);
  });

  it("duplicate webhooks are idempotent", async () => {
    const { row } = await fresherPayment();
    const fake = new FakePayu(); setPayuClient(fake);
    const w = webhookParams({ txnid: row.provider_txn_id, amount: "10.00" });
    await handlePayuWebhook(w);
    expect(await handlePayuWebhook(w)).toEqual({ duplicate: true });
    expect(await (await getStore()).select("payment_events")).toHaveLength(1);
    expect(await (await getStore()).select("account_entitlements")).toHaveLength(1);
  });

  it("a forged success whose independent verification says failure does not activate", async () => {
    const { uid, row } = await fresherPayment();
    const fake = new FakePayu(); fake.status = "failure"; setPayuClient(fake);
    await handlePayuWebhook(webhookParams({ txnid: row.provider_txn_id, amount: "10.00" }));
    expect((await getEntitlements(uid)).fresher_access).toBe(false);
    expect((await (await getStore()).select("payments", { id: row.id }))[0].status).toBe("failed");
  });

  it("amount mismatch between PayU and our record is refused", async () => {
    const { uid, row } = await fresherPayment();
    const fake = new FakePayu(); fake.amount = "1.00"; setPayuClient(fake);
    await expect(handlePayuWebhook(webhookParams({ txnid: row.provider_txn_id, amount: "10.00" }))).rejects.toThrow(/mismatch/);
    expect((await getEntitlements(uid)).fresher_access).toBe(false);
  });

  it("currency mismatch is refused", async () => {
    const { row } = await fresherPayment();
    const fake = new FakePayu(); fake.currency = "INR"; setPayuClient(fake);
    await expect(handlePayuWebhook(webhookParams({ txnid: row.provider_txn_id, amount: "10.00" }))).rejects.toThrow(/mismatch/);
  });

  it("paid fresher tools are gated until payment, then work", async () => {
    const { uid, row } = await fresherPayment();
    const before = await call("fresher", "search_jobs", ctx(uid, "fresher"), {});
    expect(before.isError).toBe(true);
    setPayuClient(new FakePayu());
    await handlePayuWebhook(webhookParams({ txnid: row.provider_txn_id, amount: "10.00" }));
    expect((await call("fresher", "search_jobs", ctx(uid, "fresher"), {})).isError).toBeUndefined();
  });
});

describe("payments: employer subscription lifecycle", () => {
  async function pendingSub() {
    const e = await mkEmployer(false);
    const r = await call("employer", "create_employer_subscription", ctx(e.uid, "employer"));
    const s = await getStore();
    const [pay] = await s.select("payments", { id: (r.structuredContent as any).payment_id });
    return { e, pay, subId: pay.subscription_id as string };
  }

  it("activates on verified payment; paid-through is one month ahead", async () => {
    const { e, pay } = await pendingSub();
    setPayuClient(Object.assign(new FakePayu(), { amount: "299.00" }));
    expect(await hasEmployerAccess(e.empId)).toBe(false);
    await handlePayuWebhook(webhookParams({ txnid: pay.provider_txn_id, amount: "299.00", kind: "employer" }));
    expect(await hasEmployerAccess(e.empId)).toBe(true);
    const [sub] = await (await getStore()).select("employer_subscriptions", { employer_id: e.empId });
    expect(sub.status).toBe("active"); expect(sub.mandate_id).toBeTruthy();
    expect(new Date(sub.paid_through).getTime()).toBeGreaterThan(Date.now() + 27 * 864e5);
  });

  it("employer paid tools require an active subscription", async () => {
    const e = await mkEmployer(false);
    const r = await call("employer", "get_employer_jobs", ctx(e.uid, "employer"));
    expect(r.isError).toBe(true); expect((r.structuredContent as any).error).toBe("payment_required");
  });

  it("renewal extends paid-through; failed renewal -> past_due with grace, then expiry", async () => {
    const { e, pay, subId } = await pendingSub();
    const fake = Object.assign(new FakePayu(), { amount: "299.00" }); setPayuClient(fake);
    await handlePayuWebhook(webhookParams({ txnid: pay.provider_txn_id, amount: "299.00" }));
    const s = await getStore();
    const [before] = await s.select("employer_subscriptions", { id: subId });
    const renew = await startRenewal(subId);
    expect(fake.charges).toHaveLength(1);
    const [rp] = await s.select("payments", { id: renew.payment_id });
    await handlePayuWebhook(webhookParams({ txnid: rp.provider_txn_id, amount: "299.00", mihpayid: "mih2" }));
    const [after] = await s.select("employer_subscriptions", { id: subId });
    expect(new Date(after.paid_through) > new Date(before.paid_through)).toBe(true);

    // failed renewal after paid-through lapsed
    await s.update("employer_subscriptions", { id: subId }, { paid_through: new Date(Date.now() - 864e5).toISOString() });
    const renew2 = await startRenewal(subId);
    const [rp2] = await s.select("payments", { id: renew2.payment_id });
    fake.status = "failure";
    await handlePayuWebhook(webhookParams({ txnid: rp2.provider_txn_id, amount: "299.00", status: "failure", mihpayid: "mih3" }));
    const [pd] = await s.select("employer_subscriptions", { id: subId });
    expect(pd.status).toBe("past_due"); expect(pd.failed_attempts).toBe(1);
    expect(await hasEmployerAccess(e.empId)).toBe(true); // inside 7-day grace
    await s.update("employer_subscriptions", { id: subId }, { paid_through: new Date(Date.now() - 8 * 864e5).toISOString() });
    expect(await hasEmployerAccess(e.empId)).toBe(false); // grace over
    expect(await expireSubscriptions()).toBe(1);
    expect((await s.select("employer_subscriptions", { id: subId }))[0].status).toBe("expired");
  });

  it("grace period is configurable by setting", async () => {
    const e = await mkEmployer(false); const s = await getStore();
    const sub = await s.insert("employer_subscriptions", { employer_id: e.empId, status: "past_due", price_usd: 299, paid_through: new Date(Date.now() - 2 * 864e5).toISOString() });
    await s.insert("platform_settings", { key: "subscription_grace_days", value: 1 });
    expect(await hasEmployerAccess(e.empId)).toBe(false);
    expect(subscriptionActive(sub, new Date(), 7)).toBe(true);
  });

  it("cancellation keeps access until paid-through, then ends", async () => {
    const { e, pay, subId } = await pendingSub();
    setPayuClient(Object.assign(new FakePayu(), { amount: "299.00" }));
    await handlePayuWebhook(webhookParams({ txnid: pay.provider_txn_id, amount: "299.00" }));
    const { cancelSubscription } = await import("../lib/payments/service");
    await cancelSubscription("admin", subId);
    expect(await hasEmployerAccess(e.empId)).toBe(true);
    await (await getStore()).update("employer_subscriptions", { id: subId }, { paid_through: new Date(Date.now() - 1000).toISOString() });
    expect(await hasEmployerAccess(e.empId)).toBe(false);
  });

  it("price changes affect new purchases only; existing subscription keeps its snapshot", async () => {
    const { subId } = await pendingSub();
    await updatePricing("admin", "employer", 349);
    const s = await getStore();
    expect(Number((await s.select("employer_subscriptions", { id: subId }))[0].price_usd)).toBe(299);
    expect((await getPlans()).find((p) => p.kind === "employer")!.amount_usd).toBe(349);
  });
});

describe("payments: refunds", () => {
  it("full refund revokes fresher entitlement and records the refund", async () => {
    const { uid, row } = await fresherPayment();
    const fake = new FakePayu(); setPayuClient(fake);
    await handlePayuWebhook(webhookParams({ txnid: row.provider_txn_id, amount: "10.00" }));
    await refundPayment("admin", row.id);
    expect(fake.refunds).toHaveLength(1);
    expect((await getEntitlements(uid)).fresher_access).toBe(false);
    expect(await (await getStore()).select("payment_refunds")).toHaveLength(1);
  });

  it("partial refund keeps access; pending payments cannot be refunded", async () => {
    const { uid, row } = await fresherPayment();
    setPayuClient(new FakePayu());
    await expect(refundPayment("admin", row.id)).rejects.toThrow();
    await handlePayuWebhook(webhookParams({ txnid: row.provider_txn_id, amount: "10.00" }));
    await refundPayment("admin", row.id, 3);
    expect((await getEntitlements(uid)).fresher_access).toBe(true);
  });
});

describe("payu hashing", () => {
  it("verifyResponseHash rejects wrong key/hash", () => {
    const ok = webhookParams({ txnid: "t1", amount: "10.00" });
    expect(verifyResponseHash(ok)).toBe(true);
    expect(verifyResponseHash({ ...ok, amount: "1.00" })).toBe(false);
    expect(verifyResponseHash({ ...ok, key: "other" })).toBe(false);
  });
  it("checkoutFields never contains the salt", () => {
    const f = checkoutFields({ txnid: "t", amount: "10.00", productinfo: "p", firstname: "a", email: "a@b.c", surl: "s", furl: "f" });
    expect(JSON.stringify(f)).not.toContain("testsalt");
  });
});
