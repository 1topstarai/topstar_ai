import { currentUser } from "@/lib/supabase/server";
import { getStore } from "@/lib/store";
import { hasFresherAccess } from "@/lib/entitlements";
import { config } from "@/lib/config";
import { candidateResumeFromProfile } from "@/lib/resume/from-profile";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const origin = request.headers.get("origin");
  if (origin && origin !== config.appUrl) return Response.json({ error: "bad_origin" }, { status: 403 });
  const user = await currentUser();
  if (!user) return Response.json({ error: "unauthenticated" }, { status: 401 });
  if (!user.roles.includes("fresher")) return Response.json({ error: "fresher_role_required" }, { status: 403 });
  if (!(await hasFresherAccess(user.id))) return Response.json({ error: "payment_required" }, { status: 402, headers: { "cache-control": "private, no-store" } });
  try {
    const store = await getStore();
    const profile = (await store.select("profiles", { id: user.id }))[0] ?? {};
    const candidateProfile = (await store.select("candidate_profiles", { user_id: user.id }))[0] ?? null;
    const skills = await store.select("candidate_skills", { candidate_id: user.id });
    const portfolios = await store.select("candidate_portfolios", { candidate_id: user.id });
    const resume = candidateResumeFromProfile({ profile, candidateProfile, skills, portfolios });
    return Response.json({ resume }, { headers: { "cache-control": "private, no-store" } });
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : "resume_generation_failed" }, { status: 400 });
  }
}
