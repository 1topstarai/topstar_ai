import { sha512, safeEqual } from "../crypto";
import { AppError } from "../errors";
import { config, env } from "../config";

export type Fetcher = (url: string, init: { method: string; headers: Record<string, string>; body: string }) => Promise<{ ok: boolean; json(): Promise<any> }>;

export const payuHosts = () =>
  config.payuEnv === "live"
    ? { pay: "https://secure.payu.in/_payment", api: "https://info.payu.in/merchant/postservice?form=2" }
    : { pay: "https://test.payu.in/_payment", api: "https://test.payu.in/merchant/postservice?form=2" };

function creds() {
  const key = env("PAYU_MERCHANT_KEY"), salt = env("PAYU_MERCHANT_SALT");
  if (!key || !salt) throw new AppError("unavailable", "PayU merchant credentials are not configured");
  return { key, salt };
}

export type CheckoutInput = {
  txnid: string; amount: string; productinfo: string; firstname: string; email: string;
  surl: string; furl: string; udf?: string[];
};

export function requestHash(i: CheckoutInput, key: string, salt: string) {
  const u = [...(i.udf ?? []), "", "", "", "", ""].slice(0, 5);
  return sha512([key, i.txnid, i.amount, i.productinfo, i.firstname, i.email, ...u, "", "", "", "", "", salt].join("|"));
}

export function checkoutFields(i: CheckoutInput): { action: string; fields: Record<string, string> } {
  const { key, salt } = creds();
  const u = [...(i.udf ?? []), "", "", "", "", ""].slice(0, 5);
  const fields: Record<string, string> = {
    key, txnid: i.txnid, amount: i.amount, currency: "INR", productinfo: i.productinfo, firstname: i.firstname, email: i.email,
    surl: i.surl, furl: i.furl, udf1: u[0], udf2: u[1], udf3: u[2], udf4: u[3], udf5: u[4],
  };
  fields.hash = requestHash(i, key, salt);
  return { action: payuHosts().pay, fields };
}

export function verifyResponseHash(p: Record<string, string>): boolean {
  const { key, salt } = creds();
  if (!p.hash || p.key !== key) return false;
  const parts = [salt, p.status, "", "", "", "", "", p.udf5 ?? "", p.udf4 ?? "", p.udf3 ?? "", p.udf2 ?? "", p.udf1 ?? "", p.email ?? "", p.firstname ?? "", p.productinfo ?? "", p.amount ?? "", p.txnid ?? "", key];
  let seq = parts.join("|");
  if (p.additionalCharges) seq = `${p.additionalCharges}|${seq}`;
  return safeEqual(sha512(seq).toLowerCase(), p.hash.toLowerCase());
}

export class PayuClient {
  constructor(private fetcher: Fetcher = (u, i) => fetch(u, i) as any) {}
  private async call(command: string, var1: string, extra: Record<string, string> = {}) {
    const { key, salt } = creds();
    const body = new URLSearchParams({ key, command, var1, hash: sha512([key, command, var1, salt].join("|")), ...extra });
    const res = await this.fetcher(payuHosts().api, { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: body.toString() });
    if (!res.ok) throw new AppError("unavailable", "PayU API request failed");
    return res.json();
  }
  async verifyPayment(txnid: string): Promise<{ status: string; amount: string; mihpayid: string; currency?: string } | null> {
    const r = await this.call("verify_payment", txnid);
    const d = r?.transaction_details?.[txnid];
    if (!d || r.status !== 1) return null;
    return { status: String(d.status), amount: String(d.amt ?? d.amount), mihpayid: String(d.mihpayid), currency: d.currency };
  }
  async refund(mihpayid: string, amount: string, token: string) {
    const { key, salt } = creds();
    const body = new URLSearchParams({ key, command: "cancel_refund_transaction", var1: mihpayid, var2: token, var3: amount, hash: sha512([key, "cancel_refund_transaction", mihpayid, salt].join("|")) });
    const res = await this.fetcher(payuHosts().api, { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: body.toString() });
    const j = await res.json();
    if (!res.ok || j?.status !== 1) throw new AppError("unavailable", `PayU refund rejected: ${j?.msg ?? "unknown"}`);
    return { request_id: String(j.request_id ?? token), raw: j };
  }
}
let client: PayuClient | null = null;
export const payu = () => (client ??= new PayuClient());
export function setPayuClient(c: PayuClient | null) { client = c; }
