import { getStore } from "../lib/store";
import { invokeTool, type ToolDef } from "../mcp/shared/registry";
import { fresherTools } from "../mcp/fresher/tools";
import { employerTools } from "../mcp/employer/tools";
import { adminTools } from "../mcp/admin/tools";
import type { AuthContext } from "../lib/auth/oauth";
import { sha512 } from "../lib/crypto";
import { PayuClient } from "../lib/payu";

export const all: Record<string, ToolDef[]> = { fresher: fresherTools, employer: employerTools, admin: adminTools };

export async function mkUser(role: "fresher" | "employer" | "admin", email = `${role}${Math.random().toString(36).slice(2)}@example.com`) {
  const s = await getStore();
  const p = await s.insert("profiles", { id: crypto.randomUUID(), email, full_name: `Name of ${email}`, suspended: false });
  await s.insert("user_roles", { user_id: p.id, role });
  return p.id as string;
}

export const ctx = (userId: string, ns: "fresher" | "employer" | "admin", email: string | null = null): AuthContext => ({
  userId, email, scopes: [`careers.${ns}`], roles: [ns],
});

export async function call(ns: "fresher" | "employer" | "admin", name: string, auth: AuthContext | null, args: any = {}) {
  const t = all[ns].find((x) => x.name === name);
  if (!t) throw new Error(`no tool ${name}`);
  return invokeTool(t, auth, args);
}

export const payFresher = async (id: string) => (await getStore()).insert("account_entitlements", { user_id: id, kind: "fresher_lifetime", status: "active" });

export async function mkEmployer(active = true) {
  const uid = await mkUser("employer");
  const s = await getStore();
  const co = await s.insert("companies", { name: "Acme Ltd", verified: true });
  const emp = await s.insert("employer_profiles", { user_id: uid, company_id: co.id, display_name: "Acme Hiring", suspended: false });
  if (active) await s.insert("employer_subscriptions", { employer_id: emp.id, status: "active", price_amount: 9999, currency: "INR", interval: "annual", paid_through: new Date(Date.now() + 20 * 864e5).toISOString() });
  return { uid, empId: emp.id as string };
}

/** Fresher with a discoverable profile and some evidence. */
export async function mkDiscoverableCandidate(opts: { showScore?: boolean } = {}) {
  const uid = await mkUser("fresher");
  await payFresher(uid);
  const a = ctx(uid, "fresher");
  await call("fresher", "save_candidate_profile", a, { full_name: "Priya Raman", phone: "+91-9000000000", city: "Chennai", preferred_role: "Junior Data Analyst" });
  await call("fresher", "update_privacy_settings", a, { level: "discoverable", show_location: true, show_score: !!opts.showScore });
  const s = await getStore();
  await s.update("profiles", { id: uid }, { full_name: "Priya Raman" });
  const [candidateProfile] = await s.select("candidate_profiles", { user_id: uid });
  const candidateFields = { city: "Chennai", phone: "+91-9000000000", address_detail: "12 Secret Street", resume_path: "resumes/priya.pdf" };
  if (candidateProfile) await s.update("candidate_profiles", { user_id: uid }, candidateFields);
  else await s.insert("candidate_profiles", { user_id: uid, ...candidateFields });
  await s.update("candidate_visibility_settings", { candidate_id: uid }, { level: "discoverable", show_location: true });
  await s.insert("candidate_skills", { candidate_id: uid, skill: "SQL", level: "demonstrated", score: 90 });
  const [v] = await s.select("candidate_visibility_settings", { candidate_id: uid });
  return { uid, pseudonym: v.pseudonym as string, a };
}

/** Fake PayU transport: no network. */
export class FakePayu extends PayuClient {
  status = "success"; amount = "399.00"; currency = "INR"; refunds: any[] = []; charges: any[] = []; verifyCalls = 0;
  async verifyPayment(txnid: string) { this.verifyCalls++; return { status: this.status, amount: this.amount, mihpayid: `mih-${txnid}`, currency: this.currency }; }
  async refund(mihpayid: string, amount: string, token: string) { this.refunds.push({ mihpayid, amount, token }); return { request_id: token, raw: {} }; }
  async chargeRecurring(a: any) { this.charges.push(a); return { status: 1 }; }
}

/** Builds a PayU-style webhook body with a valid reverse hash. */
export function webhookParams(p: { txnid: string; amount: string; status?: string; kind?: string; mihpayid?: string; tamper?: boolean }) {
  const f = { key: "testkey", txnid: p.txnid, amount: p.amount, productinfo: "x", firstname: "User", email: "u@example.com", status: p.status ?? "success", udf1: p.kind ?? "", udf2: "", udf3: "", udf4: "", udf5: "", mihpayid: p.mihpayid ?? "mih1" };
  const seq = ["testsalt", f.status, "", "", "", "", "", f.udf5, f.udf4, f.udf3, f.udf2, f.udf1, f.email, f.firstname, f.productinfo, f.amount, f.txnid, f.key].join("|");
  return { ...f, hash: p.tamper ? "0".repeat(128) : sha512(seq) } as Record<string, string>;
}
