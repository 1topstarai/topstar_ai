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


import { recomputeScore } from "@/lib/learning";
import { validateWeights } from "@/lib/scoring";

export async function createAdminCourse(form: FormData) {
  const u = await admin();
  if (form.get("confirm") !== "yes") throw new AppError("invalid", "Confirmation required");
  const title = String(form.get("title") ?? "").trim();
  if (title.length < 3 || title.length > 160) throw new AppError("invalid", "Course title must be 3-160 characters");
  await (await getStore()).insert("courses", { title, status: "draft", generated_by: "admin", language: "en" });
  await audit(u.id, "admin.course_created", null, { title });
  revalidatePath("/admin/courses");
}
export async function updateAdminCourse(form: FormData) {
  const u = await admin();
  if (form.get("confirm") !== "yes") throw new AppError("invalid", "Confirmation required");
  const id = String(form.get("id") ?? ""), title = String(form.get("title") ?? "").trim();
  if (title.length < 3 || title.length > 160) throw new AppError("invalid", "Course title must be 3-160 characters");
  await (await getStore()).update("courses", { id }, { title });
  await audit(u.id, "admin.course_updated", id);
  revalidatePath("/admin/courses");
}
export async function setAdminCourseStatus(form: FormData) {
  const u = await admin();
  if (form.get("confirm") !== "yes") throw new AppError("invalid", "Confirmation required");
  const id = String(form.get("id") ?? ""), status = String(form.get("status") ?? "");
  if (!["published", "archived"].includes(status)) throw new AppError("invalid", "Invalid course status");
  const s = await getStore();
  if (status === "published") {
    await s.update("courses", { id }, { status, reviewed_by: u.id });
    await s.update("assignments", { course_id: id }, { rubric_reviewed: true });
  } else await s.update("courses", { id }, { status });
  await audit(u.id, status === "published" ? "admin.course_published" : "admin.course_archived", id);
  revalidatePath("/admin/courses");
}
export async function reviewAdminEvaluation(form: FormData) {
  const u = await admin();
  if (form.get("confirm") !== "yes") throw new AppError("invalid", "Confirmation required");
  const id = String(form.get("id") ?? ""), score = Number(form.get("score"));
  if (!Number.isFinite(score) || score < 0 || score > 100) throw new AppError("invalid", "Score must be between 0 and 100");
  const note = String(form.get("note") ?? "").slice(0, 500);
  const s = await getStore();
  const [e] = await s.update("assignment_evaluations", { id }, { score, admin_reviewed: true, review_note: note || null });
  if (!e) throw new AppError("not_found", "Evaluation not found");
  await recomputeScore(e.candidate_id);
  await audit(u.id, "admin.evaluation_reviewed", id, { score });
  revalidatePath("/admin/assessments");
}
export async function setAdminScoreWeights(form: FormData) {
  const u = await admin();
  if (form.get("confirm") !== "yes") throw new AppError("invalid", "Confirmation required");
  const weights = { practical: Number(form.get("practical")), assessments: Number(form.get("assessments")), coverage: Number(form.get("coverage")), projects: Number(form.get("projects")) };
  validateWeights(weights);
  const s = await getStore();
  const [existing] = await s.select("platform_settings", { key: "score_weights" });
  if (existing) await s.update("platform_settings", { id: existing.id }, { value: weights });
  else await s.insert("platform_settings", { key: "score_weights", value: weights });
  await audit(u.id, "admin.score_weights_updated", null, weights);
  revalidatePath("/admin/scoring");
}
export async function resolveAdminScoreDispute(form: FormData) {
  const u = await admin();
  if (form.get("confirm") !== "yes") throw new AppError("invalid", "Confirmation required");
  const id = String(form.get("id") ?? ""), status = String(form.get("status") ?? "");
  if (!["upheld", "rejected"].includes(status)) throw new AppError("invalid", "Invalid resolution");
  const note = String(form.get("note") ?? "").slice(0, 500);
  const s = await getStore();
  const [d] = await s.update("score_disputes", { id }, { status, resolution_note: note || null, resolved_by: u.id });
  if (!d) throw new AppError("not_found", "Dispute not found");
  if (status === "upheld") await recomputeScore(d.candidate_id);
  await audit(u.id, "admin.score_dispute_resolved", id, { status });
  revalidatePath("/admin/scoring");
}

export async function savePromoBanner(form: FormData) {
  const u = await admin();
  if (form.get("confirm") !== "yes") throw new AppError("invalid", "Please confirm the campaign settings before saving");
  const enabled = form.get("enabled") === "on";
  const headline = String(form.get("headline") ?? "").trim();
  const startInput = String(form.get("starts_at") ?? "").trim();
  const endInput = String(form.get("ends_at") ?? "").trim();
  const destination = String(form.get("destination") ?? "").trim();

  if (headline.length < 10 || headline.length > 140) throw new AppError("invalid", "Banner text must be 10-140 characters");
  const localDateTime = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;
  if (!localDateTime.test(startInput) || !localDateTime.test(endInput)) throw new AppError("invalid", "Enter valid start and end dates");
  const starts_at = `${startInput}:00+05:30`;
  const ends_at = `${endInput}:59+05:30`;
  const startMs = Date.parse(starts_at), endMs = Date.parse(ends_at);
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || startMs >= endMs) throw new AppError("invalid", "End date and time must be after the start date and time");
  if (endMs - startMs > 90 * 24 * 60 * 60 * 1000) throw new AppError("invalid", "Banner duration cannot exceed 90 days");
  if (!destination.startsWith("/") || destination.startsWith("//") || destination.length > 200) throw new AppError("invalid", "Destination must be a safe internal path such as /pricing");

  const value = { enabled, headline, starts_at, ends_at, destination };
  const s = await getStore();
  const [existing] = await s.select("platform_settings", { key: "promo_banner" });
  if (existing) await s.update("platform_settings", { id: existing.id }, { value });
  else await s.insert("platform_settings", { key: "promo_banner", value });
  await audit(u.id, "admin.promo_banner_updated", null, value);
  revalidatePath("/");
  revalidatePath("/pricing");
  revalidatePath("/admin/promo-banner");
}
