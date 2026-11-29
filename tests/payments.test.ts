import { describe, expect, it } from "vitest";
import { FakePayu, call, ctx, mkEmployer, mkUser, webhookParams } from "./helpers";
import { setPayuClient, verifyResponseHash, checkoutFields, requestHash, payuHosts } from "../lib/payu";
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


describe("PayU environment selection", () => {
  it("uses the live PayU host when Vercel is configured with production", () => {
    const previous = process.env.PAYU_ENVIRONMENT;
    process.env.PAYU_ENVIRONMENT = "production";
    try {
      expect(payuHosts().pay).toBe("https://secure.payu.in/_payment");
      expect(payuHosts().api).toBe("https://info.payu.in/merchant/postservice?form=2");
    } finally {
      if (previous === undefined) delete process.env.PAYU_ENVIRONMENT;
      else process.env.PAYU_ENVIRONMENT = previous;
    }
  });

  it("continues to use the test host only when explicitly configured for test", () => {
    const previous = process.env.PAYU_ENVIRONMENT;
    process.env.PAYU_ENVIRONMENT = "test";
    try {
      expect(payuHosts().pay).toBe("https://test.payu.in/_payment");
    } finally {
      if (previous === undefined) delete process.env.PAYU_ENVIRONMENT;
      else process.env.PAYU_ENVIRONMENT = previous;
    }
  });
});

describe("payments: creation", () => {
  it("default promotional prices are INR 399 one-time / INR 3999 annual", async () => {
    const plans = await getPlans();
    expect(plans).toEqual([
      expect.objectContaining({ kind: "fresher", amount: 399, interval: "one_time", currency: "INR", promotional: true }),
      expect.objectContaining({ kind: "employer", amount: 3999, interval: "annual", currency: "INR", promotional: true }),
    ]);
  });

  it("fresher payment is pending and grants nothing; checkout URL has no account secret", async () => {
    const { uid, p, row } = await fresherPayment();
    expect(row.status).toBe("pending");
    expect(p.checkout_url).toMatch(/^https:\/\/topstar\.ai\/payment\/checkout\?p=/);
    expect((await getEntitlements(uid)).fresher_access).toBe(false);
    expect(JSON.stringify(p)).not.toContain("testsalt");
  });

  it("creates INR checkout without relying on the legacy USD feature flag", async () => {
    const uid = await mkUser("fresher");
    const result = await call("fresher", "create_fresher_payment", ctx(uid, "fresher"));
    expect(result.isError).toBeUndefined();
    expect((result.structuredContent as any).amount).toBe(399);
  });

  it("checkout token is single-use and the form is correctly hashed with INR", async () => {
    const { p } = await fresherPayment();
    const u = new URL(p.checkout_url);
    const form = await consumeCheckout(u.searchParams.get("p")!, u.searchParams.get("t")!);
    expect(form.fields.currency).toBe("INR"); expect(form.fields.amount).toBe("399.00");
    expect(form.fields.hash).toBe(requestHash({ txnid: form.fields.txnid, amount: "399.00", productinfo: form.fields.productinfo, firstname: form.fields.firstname, email: form.fields.email, surl: "", furl: "", udf: ["fresher"] }, "testkey", "testsalt"));
    expect(JSON.stringify(form)).not.toContain("testsalt");
    await expect(consumeCheckout(u.searchParams.get("p")!, u.searchParams.get("t")!)).rejects.toThrow();
  });

  it("employer annual checkout does not request a recurring mandate", async () => {
    const e = await mkEmployer(false);
    const r = await call("employer", "create_employer_subscription", ctx(e.uid, "employer"));
    const u = new URL((r.structuredContent as any).checkout_url);
    const form = await consumeCheckout(u.searchParams.get("p")!, u.searchParams.get("t")!);
    expect(form.fields.si).toBeUndefined(); expect(form.fields.si_details).toBeUndefined();
    expect(form.fields.currency).toBe("INR");
    expect(form.fields.amount).toBe("3999.00");
  });
});

describe("payments: webhook", () => {
  it("rejects tampered hash, and a success redirect alone never activates", async () => {
    const { uid, row } = await fresherPayment();
    setPayuClient(new FakePayu());
    await expect(handlePayuWebhook(webhookParams({ txnid: row.provider_txn_id, amount: "399.00", tamper: true }))).rejects.toThrow(/hash/i);
    expect((await getEntitlements(uid)).fresher_access).toBe(false);
  });

  it("verifies independently with PayU, then activates the fresher entitlement", async () => {
    const { uid, row } = await fresherPayment();
    const fake = new FakePayu(); setPayuClient(fake);
    const r = await handlePayuWebhook(webhookParams({ txnid: row.provider_txn_id, amount: "399.00", kind: "fresher" }));
    expect(r).toMatchObject({ activated: true });
    expect(fake.verifyCalls).toBe(1);
    expect((await getEntitlements(uid)).fresher_access).toBe(true);
  });

  it("does not consume a webhook event when PayU verification is temporarily unavailable", async () => {
    const { uid, row } = await fresherPayment();
    const unavailable = new FakePayu();
    unavailable.verifyPayment = async () => null as any;
    setPayuClient(unavailable);
    const w = webhookParams({ txnid: row.provider_txn_id, amount: "399.00" });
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
    const w = webhookParams({ txnid: row.provider_txn_id, amount: "399.00" });
    await handlePayuWebhook(w);
    expect(await handlePayuWebhook(w)).toEqual({ duplicate: true });
    expect(await (await getStore()).select("payment_events")).toHaveLength(1);
    expect(await (await getStore()).select("account_entitlements")).toHaveLength(1);
  });

  it("a forged success whose independent verification says failure does not activate", async () => {
    const { uid, row } = await fresherPayment();
    const fake = new FakePayu(); fake.status = "failure"; setPayuClient(fake);
    await handlePayuWebhook(webhookParams({ txnid: row.provider_txn_id, amount: "399.00" }));
    expect((await getEntitlements(uid)).fresher_access).toBe(false);
    expect((await (await getStore()).select("payments", { id: row.id }))[0].status).toBe("failed");
  });

  it("amount mismatch between PayU and our record is refused", async () => {
    const { uid, row } = await fresherPayment();
    const fake = new FakePayu(); fake.amount = "1.00"; setPayuClient(fake);
    await expect(handlePayuWebhook(webhookParams({ txnid: row.provider_txn_id, amount: "399.00" }))).rejects.toThrow(/mismatch/);
    expect((await getEntitlements(uid)).fresher_access).toBe(false);
  });

  it("currency mismatch is refused", async () => {
    const { row } = await fresherPayment();
    const fake = new FakePayu(); fake.currency = "USD"; setPayuClient(fake);
    await expect(handlePayuWebhook(webhookParams({ txnid: row.provider_txn_id, amount: "399.00" }))).rejects.toThrow(/mismatch/);
  });

  it("paid fresher tools are gated until payment, then work", async () => {
    const { uid, row } = await fresherPayment();
    const before = await call("fresher", "search_jobs", ctx(uid, "fresher"), {});
    expect(before.isError).toBe(true);
    setPayuClient(new FakePayu());
    await handlePayuWebhook(webhookParams({ txnid: row.provider_txn_id, amount: "399.00" }));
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

  it("activates on verified payment; paid-through is one year ahead", async () => {
    const { e, pay } = await pendingSub();
    setPayuClient(Object.assign(new FakePayu(), { amount: "3999.00" }));
    expect(await hasEmployerAccess(e.empId)).toBe(false);
    await handlePayuWebhook(webhookParams({ txnid: pay.provider_txn_id, amount: "3999.00", kind: "employer" }));
    expect(await hasEmployerAccess(e.empId)).toBe(true);
    const [sub] = await (await getStore()).select("employer_subscriptions", { employer_id: e.empId });
    expect(sub.status).toBe("active"); expect(sub.mandate_id).toBeNull();
    expect(new Date(sub.paid_through).getTime()).toBeGreaterThan(Date.now() + 360 * 864e5);
  });

  it("employer paid tools require an active subscription", async () => {
    const e = await mkEmployer(false);
    const r = await call("employer", "get_employer_jobs", ctx(e.uid, "employer"));
    expect(r.isError).toBe(true); expect((r.structuredContent as any).error).toBe("payment_required");
  });

  it("automatic employer renewal is disabled", async () => {
    const { subId } = await pendingSub();
    await expect(startRenewal(subId)).rejects.toThrow(/automatic renewal is disabled/i);
  });

  it("grace period is configurable by setting", async () => {
    const e = await mkEmployer(false); const s = await getStore();
    const sub = await s.insert("employer_subscriptions", { employer_id: e.empId, status: "past_due", price_amount: 3999, paid_through: new Date(Date.now() - 2 * 864e5).toISOString() });
    await s.insert("platform_settings", { key: "subscription_grace_days", value: 1 });
    expect(await hasEmployerAccess(e.empId)).toBe(false);
    expect(subscriptionActive(sub, new Date(), 7)).toBe(true);
  });

  it("cancellation keeps access until paid-through, then ends", async () => {
    const { e, pay, subId } = await pendingSub();
    setPayuClient(Object.assign(new FakePayu(), { amount: "3999.00" }));
    await handlePayuWebhook(webhookParams({ txnid: pay.provider_txn_id, amount: "3999.00" }));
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
    expect(Number((await s.select("employer_subscriptions", { id: subId }))[0].price_amount)).toBe(3999);
    expect((await getPlans()).find((p) => p.kind === "employer")!.regular_amount).toBe(349);
  });
});

describe("payments: refunds", () => {
  it("full refund revokes fresher entitlement and records the refund", async () => {
    const { uid, row } = await fresherPayment();
    const fake = new FakePayu(); setPayuClient(fake);
    await handlePayuWebhook(webhookParams({ txnid: row.provider_txn_id, amount: "399.00" }));
    await refundPayment("admin", row.id);
    expect(fake.refunds).toHaveLength(1);
    expect((await getEntitlements(uid)).fresher_access).toBe(false);
    expect(await (await getStore()).select("payment_refunds")).toHaveLength(1);
  });

  it("partial refund keeps access; pending payments cannot be refunded", async () => {
    const { uid, row } = await fresherPayment();
    setPayuClient(new FakePayu());
    await expect(refundPayment("admin", row.id)).rejects.toThrow();
    await handlePayuWebhook(webhookParams({ txnid: row.provider_txn_id, amount: "399.00" }));
    await refundPayment("admin", row.id, 3);
    expect((await getEntitlements(uid)).fresher_access).toBe(true);
  });
});

describe("payu hashing", () => {
  it("verifyResponseHash rejects wrong key/hash", () => {
    const ok = webhookParams({ txnid: "t1", amount: "399.00" });
    expect(verifyResponseHash(ok)).toBe(true);
    expect(verifyResponseHash({ ...ok, amount: "1.00" })).toBe(false);
    expect(verifyResponseHash({ ...ok, key: "other" })).toBe(false);
  });
  it("checkoutFields never contains the salt", () => {
    const f = checkoutFields({ txnid: "t", amount: "399.00", productinfo: "p", firstname: "a", email: "a@b.c", surl: "s", furl: "f" });
    expect(JSON.stringify(f)).not.toContain("testsalt");
  });
});
