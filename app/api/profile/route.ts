import { currentUser } from "@/lib/supabase/server";
import { getStore } from "@/lib/store";
import { config } from "@/lib/config";

export const dynamic = "force-dynamic";
const headers = { "cache-control": "private, no-store" };

async function context() {
  const user = await currentUser();
  if (!user) return { response: Response.json({ error: "unauthenticated" }, { status: 401, headers }) } as const;
  if (!user.roles.includes("fresher")) return { response: Response.json({ error: "fresher_role_required" }, { status: 403, headers }) } as const;
  return { user, store: await getStore() } as const;
}

export async function GET() {
  const ctx = await context();
  if ("response" in ctx) return ctx.response;
  const [profile] = await ctx.store.select("profiles", { id: ctx.user.id });
  const [candidate] = await ctx.store.select("candidate_profiles", { user_id: ctx.user.id });
  const skills = await ctx.store.select("candidate_skills", { candidate_id: ctx.user.id });
  const projects = await ctx.store.select("candidate_portfolios", { candidate_id: ctx.user.id });
  return Response.json({
    email: ctx.user.email,
    profile: {
      full_name: profile?.full_name ?? ctx.user.name ?? "",
      phone: candidate?.phone ?? "", city: candidate?.city ?? "", country: candidate?.country ?? "",
      college_name: candidate?.college_name ?? "", degree: candidate?.degree ?? "", cgpa: candidate?.cgpa ?? "",
      education_details: candidate?.education_details ?? "", internship_experience: candidate?.internship_experience ?? "",
      certifications: candidate?.certifications ?? "", preferred_role: candidate?.preferred_role ?? "",
      github_url: candidate?.github_url ?? "", availability: candidate?.availability ?? "",
    },
    skills: skills.map(s => ({ id: s.id, skill: s.skill, level: s.level })),
    projects: projects.map(p => ({ id: p.id, title: p.title, summary: p.summary ?? "", url: p.url ?? "" })),
  }, { headers });
}

export async function PUT(request: Request) {
  const origin = request.headers.get("origin");
  if (origin && origin !== config.appUrl) return Response.json({ error: "bad_origin" }, { status: 403, headers });
  const ctx = await context();
  if ("response" in ctx) return ctx.response;
  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object" || Array.isArray(body)) return Response.json({ error: "invalid_profile" }, { status: 400, headers });
  const fields = ["full_name","phone","city","country","college_name","degree","cgpa","education_details","internship_experience","certifications","preferred_role","github_url","availability"];
  for (const key of fields) if (body[key] !== undefined && (typeof body[key] !== "string" || body[key].length > (key === "education_details" || key === "internship_experience" || key === "certifications" ? 4000 : 500))) {
    return Response.json({ error: "invalid_profile_field", field: key }, { status: 400, headers });
  }
  const fullName = String(body.full_name ?? "").trim();
  if (!fullName || fullName.length > 120) return Response.json({ error: "full_name_required" }, { status: 400, headers });
  const github = String(body.github_url ?? "").trim();
  if (github && (!/^https?:\/\//i.test(github) || !URL.canParse(github))) return Response.json({ error: "invalid_github_url" }, { status: 400, headers });
  const candidate = Object.fromEntries(fields.filter(k => k !== "full_name").map(k => [k, String(body[k] ?? "").trim() || null]));
  await ctx.store.update("profiles", { id: ctx.user.id }, { full_name: fullName });
  const updated = await ctx.store.update("candidate_profiles", { user_id: ctx.user.id }, candidate);
  if (!updated.length) await ctx.store.insert("candidate_profiles", { user_id: ctx.user.id, ...candidate });
  return Response.json({ ok: true }, { headers });
}

export async function POST(request: Request) {
  const origin = request.headers.get("origin");
  if (origin && origin !== config.appUrl) return Response.json({ error: "bad_origin" }, { status: 403, headers });
  const ctx = await context();
  if ("response" in ctx) return ctx.response;
  const body = await request.json().catch(() => null);
  if (body?.type === "skill") {
    const skill = typeof body.skill === "string" ? body.skill.trim() : "";
    if (!skill || skill.length > 80) return Response.json({ error: "invalid_skill" }, { status: 400, headers });
    await ctx.store.insert("candidate_skills", { candidate_id: ctx.user.id, skill, level: "claimed" });
    return Response.json({ ok: true }, { headers });
  }
  if (body?.type === "project") {
    const title = typeof body.title === "string" ? body.title.trim() : "";
    const summary = typeof body.summary === "string" ? body.summary.trim() : "";
    const url = typeof body.url === "string" ? body.url.trim() : "";
    if (!title || title.length > 160 || summary.length > 3000 || url.length > 500 || (url && (!/^https?:\/\//i.test(url) || !URL.canParse(url)))) {
      return Response.json({ error: "invalid_project" }, { status: 400, headers });
    }
    await ctx.store.insert("candidate_portfolios", { candidate_id: ctx.user.id, title, summary: summary || null, url: url || null, public: false });
    return Response.json({ ok: true }, { headers });
  }
  return Response.json({ error: "invalid_action" }, { status: 400, headers });
}
