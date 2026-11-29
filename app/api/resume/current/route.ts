import { z } from "zod";
import { currentUser } from "@/lib/supabase/server";
import { getStore } from "@/lib/store";
import { hasFresherAccess } from "@/lib/entitlements";
import { config } from "@/lib/config";
import { audit } from "@/lib/audit";
import { candidateResumeFromProfile } from "@/lib/resume/from-profile";
import { prepareResumeQrFrames } from "@/lib/resume/qr-payload";

export const dynamic = "force-dynamic";

const privateNoStore = { "cache-control": "private, no-store" };

const profileInput = z.object({
  full_name: z.string().trim().min(1).max(120),
  phone: z.string().trim().max(40).optional().default(""),
  city: z.string().trim().max(100).optional().default(""),
  country: z.string().trim().max(100).optional().default(""),
  college_name: z.string().trim().max(160).optional().default(""),
  degree: z.string().trim().max(120).optional().default(""),
  cgpa: z.string().trim().max(32).optional().default(""),
  education_details: z.string().trim().max(3000).optional().default(""),
  internship_experience: z.string().trim().max(4000).optional().default(""),
  certifications: z.string().trim().max(3000).optional().default(""),
  preferred_role: z.string().trim().max(120).optional().default(""),
  github_url: z.union([z.literal(""), z.string().url().max(500).refine(value => /^https?:\/\//i.test(value))]).optional().default(""),
}).strict();

async function candidateContext() {
  const user = await currentUser();
  if (!user) return { response: Response.json({ error: "unauthenticated" }, { status: 401, headers: privateNoStore }) } as const;
  if (!user.roles.includes("fresher")) return { response: Response.json({ error: "fresher_role_required" }, { status: 403, headers: privateNoStore }) } as const;
  const store = await getStore();
  const profile: Record<string, any> | null = (await store.select("profiles", { id: user.id }))[0] ?? null;
  const candidateProfile: Record<string, any> | null = (await store.select("candidate_profiles", { user_id: user.id }))[0] ?? null;
  const skills = await store.select("candidate_skills", { candidate_id: user.id });
  const portfolios = await store.select("candidate_portfolios", { candidate_id: user.id });
  return { user, store, profile, candidateProfile: candidateProfile ?? null, skills, portfolios } as const;
}

function profileFields(row: Record<string, any> | null) {
  return {
    full_name: "",
    phone: row?.phone ?? "",
    city: row?.city ?? "",
    country: row?.country ?? "",
    college_name: row?.college_name ?? "",
    degree: row?.degree ?? "",
    cgpa: row?.cgpa ?? "",
    education_details: row?.education_details ?? "",
    internship_experience: row?.internship_experience ?? "",
    certifications: row?.certifications ?? "",
    preferred_role: row?.preferred_role ?? "",
    github_url: row?.github_url ?? "",
  };
}

export async function GET() {
  const ctx = await candidateContext();
  if ("response" in ctx) return ctx.response;
  return Response.json({
    email: ctx.profile?.email ?? ctx.user.email,
    profile: { ...profileFields(ctx.candidateProfile), full_name: ctx.profile?.full_name ?? ctx.user.name ?? "" },
    skill_count: ctx.skills.filter(row => ["claimed", "demonstrated", "independently_assessed"].includes(row.level)).length,
    project_count: ctx.portfolios.filter(row => typeof row.title === "string" && row.title.trim()).length,
    included_skills: ctx.skills.filter(row => ["claimed", "demonstrated", "independently_assessed"].includes(row.level)).map(row => ({ name: row.skill, evidence: row.level })),
    included_projects: ctx.portfolios.filter(row => typeof row.title === "string" && row.title.trim()).map(row => ({ title: row.title, description: row.summary ?? null, url: row.url ?? null })),
  }, { headers: privateNoStore });
}

export async function PUT(request: Request) {
  const origin = request.headers.get("origin");
  if (origin && origin !== config.appUrl) return Response.json({ error: "bad_origin" }, { status: 403, headers: privateNoStore });
  const ctx = await candidateContext();
  if ("response" in ctx) return ctx.response;
  const raw = await request.json().catch(() => null);
  const parsed = profileInput.safeParse(raw);
  if (!parsed.success) return Response.json({ error: "invalid_profile", details: parsed.error.flatten() }, { status: 400, headers: privateNoStore });

  const { full_name, ...candidateFields } = parsed.data;
  const nullable = Object.fromEntries(Object.entries(candidateFields).map(([key, value]) => [key, value || null]));
  await ctx.store.update("profiles", { id: ctx.user.id }, { full_name });
  const updated = await ctx.store.update("candidate_profiles", { user_id: ctx.user.id }, nullable);
  if (!updated.length) await ctx.store.insert("candidate_profiles", { user_id: ctx.user.id, ...nullable });
  await audit(ctx.user.id, "resume.profile_updated", ctx.user.id, {
    fields: ["full_name", ...Object.keys(candidateFields)],
  });
  return Response.json({ ok: true }, { headers: privateNoStore });
}

export async function POST(request: Request) {
  const origin = request.headers.get("origin");
  if (origin && origin !== config.appUrl) return Response.json({ error: "bad_origin" }, { status: 403, headers: privateNoStore });
  const ctx = await candidateContext();
  if ("response" in ctx) return ctx.response;
  if (!(await hasFresherAccess(ctx.user.id))) return Response.json({ error: "payment_required" }, { status: 402, headers: privateNoStore });
  const body = await request.json().catch(() => ({}));
  if (body?.acknowledgeFullData !== true) {
    return Response.json({ error: "explicit_full_data_acknowledgement_required" }, { status: 400, headers: privateNoStore });
  }
  try {
    const resume = candidateResumeFromProfile({
      profile: ctx.profile ?? {},
      candidateProfile: ctx.candidateProfile,
      skills: ctx.skills,
      portfolios: ctx.portfolios,
    });
    const prepared = prepareResumeQrFrames(resume);
    await audit(ctx.user.id, "resume.full_data_qr_consent", ctx.user.id, {
      schema_version: resume.schemaVersion,
      frame_count: prepared.frames.length,
      compressed_bytes: prepared.compressedBytes,
      included_sections: [
        "identity_and_contact",
        ...(resume.educationHistory.length ? ["education"] : []),
        ...(resume.skills.length ? ["skills"] : []),
        ...(resume.projects.length ? ["projects"] : []),
        ...(resume.certifications.length ? ["certifications"] : []),
        ...(resume.additionalSections?.length ? ["additional_candidate_sections"] : []),
      ],
      acknowledgement: "candidate_confirmed_full_resume_data_may_be_read_by_anyone_scanning_qr",
    });
    return Response.json({ resume, frames: prepared.frames, frame_count: prepared.frames.length }, { headers: privateNoStore });
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : "resume_generation_failed" }, { status: 400, headers: privateNoStore });
  }
}
