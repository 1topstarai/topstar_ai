import { cookies } from "next/headers";
import { ensureAccount, SESSION_COOKIE, userFromAccessToken } from "@/lib/supabase/server";
import { config } from "@/lib/config";

export const dynamic = "force-dynamic";

/** Exchanges a Supabase access token (verified with Supabase) for an httpOnly session cookie and creates the account/role on first use. */
export async function POST(req: Request) {
  const origin = req.headers.get("origin");
  if (origin && origin !== config.appUrl) return new Response("Bad origin", { status: 403 });
  const body = await req.json().catch(() => ({}));
  const { access_token, role } = body;
  if (typeof access_token !== "string" || (role !== undefined && role !== "fresher" && role !== "employer")) return Response.json({ error: "bad_request" }, { status: 400 });
  const u = await userFromAccessToken(access_token);
  if (!u) return Response.json({ error: "unauthorized" }, { status: 401 });
  const profile = await ensureAccount(u, role === "employer" ? "employer" : role === "fresher" ? "fresher" : undefined);
  if (profile?.suspended) return Response.json({ error: "suspended" }, { status: 403 });
  (await cookies()).set(SESSION_COOKIE, access_token, { httpOnly: true, secure: true, sameSite: "lax", path: "/", maxAge: 3600 });
  return Response.json({ ok: true });
}
