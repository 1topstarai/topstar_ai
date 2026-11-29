"use server";
import { revalidatePath } from "next/cache";
import { currentUser } from "@/lib/supabase/server";
import { getStore } from "@/lib/store";
import { audit } from "@/lib/audit";
import { updatePricing } from "@/lib/payments/service";
import { AppError } from "@/lib/errors";

/** Every action re-verifies the admin role; the layout gate is not trusted. */
async function admin() {
  const u = await currentUser();
  if (!u?.isAdmin) throw new AppError("forbidden", "Admins only");
  return u;
}

export async function setJobStatus(form: FormData) {
  const u = await admin();
  const id = String(form.get("id")), status = String(form.get("status"));
  if (!["approved", "rejected", "closed"].includes(status)) throw new AppError("invalid", "bad status");
  await (await getStore()).update("jobs", { id }, { status, ...(status === "approved" ? { last_verified_at: new Date().toISOString() } : {}) });
  await audit(u.id, `admin.job_${status}`, id);
  revalidatePath("/admin/jobs");
}

export async function setPrice(form: FormData) {
  const u = await admin();
  if (form.get("confirm") !== "yes") throw new AppError("invalid", "Confirmation required");
  const kind = String(form.get("kind")) as "fresher" | "employer";
  if (!["fresher", "employer"].includes(kind)) throw new AppError("invalid", "bad plan");
  await updatePricing(u.id, kind, Number(form.get("amount")));
  revalidatePath("/admin/pricing");
}

export async function setSuspended(form: FormData) {
  const u = await admin();
  if (form.get("confirm") !== "yes") throw new AppError("invalid", "Confirmation required");
  const id = String(form.get("id")), suspended = form.get("suspended") === "true";
  const s = await getStore();
  await s.update("profiles", { id }, { suspended });
  if (suspended) await s.update("oauth_tokens", { user_id: id }, { revoked: true });
  await audit(u.id, suspended ? "admin.user_suspended" : "admin.user_restored", id);
  revalidatePath("/admin/users");
}


export async function setEmployerVerification(form: FormData) {
  const u = await admin();
  if (form.get("confirm") !== "yes") throw new AppError("invalid", "Confirmation required");
  const id = String(form.get("id") ?? "");
  const verified = form.get("verified") === "true";
  const s = await getStore();
  const [employer] = await s.select("employer_profiles", { id });
  if (!employer?.company_id) throw new AppError("not_found", "Employer company not found");
  await s.update("companies", { id: employer.company_id }, {
    verified, verification_status: verified ? "verified" : "unverified",
    verified_by: verified ? u.id : null, verified_at: verified ? new Date().toISOString() : null,
  });
  await audit(u.id, verified ? "admin.employer_verified" : "admin.employer_verification_revoked", id);
  revalidatePath("/admin/employers");
}
export async function setEmployerSuspended(form: FormData) {
  const u = await admin();
  if (form.get("confirm") !== "yes") throw new AppError("invalid", "Confirmation required");
  const id = String(form.get("id") ?? "");
  const suspended = form.get("suspended") === "true";
  const s = await getStore();
  const [employer] = await s.select("employer_profiles", { id });
  if (!employer) throw new AppError("not_found", "Employer not found");
  await s.update("employer_profiles", { id }, { suspended });
  await audit(u.id, suspended ? "admin.employer_suspended" : "admin.employer_restored", id);
  revalidatePath("/admin/employers");
}
