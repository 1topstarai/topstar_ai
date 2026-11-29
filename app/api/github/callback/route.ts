import { completeConnect } from "@/lib/github";
import { currentUser } from "@/lib/supabase/server";
import { config } from "@/lib/config";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const u = new URL(req.url);
  const state = u.searchParams.get("state"), code = u.searchParams.get("code");
  const done = (s: string) => Response.redirect(`${config.appUrl}/privacy?github=${s}`, 303);
  if (!state || !code) return done("error");
  const user = await currentUser();
  try {
    const body = Buffer.from(state.split(".")[0] ?? "", "base64url").toString();
    // The signed-in browser session must be the same user the flow was started for (prevents account-linking attacks).
    if (!user || body.split(".")[0] !== user.id) return done("denied");
    await completeConnect(state, code);
    return done("connected");
  } catch { return done("error"); }
}
