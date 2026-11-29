import { currentUser } from "@/lib/supabase/server";
import { getStore } from "@/lib/store";
import { hasFresherAccess } from "@/lib/entitlements";
import { config } from "@/lib/config";
import { candidateResumeFromProfile } from "@/lib/resume/from-profile";
import { createResumeDocx } from "@/lib/resume/docx";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(request: Request) {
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
    const file = createResumeDocx(resume);
    const safeName = resume.person.name.givenName.replace(/[^a-z0-9_-]/gi, "_").slice(0, 40) || "candidate";
    return new Response(new Uint8Array(file), {
      headers: {
        "content-type": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        "content-disposition": `attachment; filename="${safeName}_resume.docx"`,
        "cache-control": "private, no-store",
        "content-length": String(file.length),
      },
    });
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : "resume_export_failed" }, { status: 400 });
  }
}
