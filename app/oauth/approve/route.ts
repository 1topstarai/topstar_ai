import { currentUser } from "@/lib/supabase/server";
import { issueAuthorizationCode, validateAuthorizeRequest } from "@/lib/auth/oauth";
import { csrfValid } from "@/lib/auth/csrf";
import { config } from "@/lib/config";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  // Same-origin only (CSRF defence in depth on top of the signed form token and SameSite cookie).
  const origin = req.headers.get("origin");
  if (origin && origin !== config.appUrl) return new Response("Bad origin", { status: 403 });
  const f = Object.fromEntries((await req.formData()).entries()) as Record<string, string>;
  const user = await currentUser();
  if (!user) return new Response("Sign in required", { status: 401 });
  if (!f.csrf || !csrfValid(user.id, f, f.csrf)) return new Response("Invalid form token", { status: 403 });
  const params = { client_id: f.client_id, redirect_uri: f.redirect_uri, code_challenge: f.code_challenge, code_challenge_method: f.code_challenge_method, scope: f.scope, resource: f.resource, state: f.state };
  try { await validateAuthorizeRequest(params); } catch { return new Response("Invalid request", { status: 400 }); }
  const back = new URL(f.redirect_uri);
  if (f.state) back.searchParams.set("state", f.state);
  back.searchParams.set("iss", config.issuer); // RFC 9207
  if (f.decision !== "approve") back.searchParams.set("error", "access_denied");
  else {
    try { back.searchParams.set("code", await issueAuthorizationCode(user.id, user.email, params)); }
    catch { back.searchParams.set("error", "access_denied"); }
  }
  return Response.redirect(back.toString(), 303);
}
