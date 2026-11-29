import { expireSubscriptions } from "@/lib/entitlements";
import { safeEqual } from "@/lib/crypto";
import { env } from "@/lib/config";

export const dynamic = "force-dynamic";

/** Vercel Cron sends `Authorization: Bearer $CRON_SECRET`. */
export async function GET(req: Request) {
  const secret = env("CRON_SECRET");
  const got = req.headers.get("authorization") ?? "";
  if (!secret || !safeEqual(got, `Bearer ${secret}`)) return new Response("Unauthorized", { status: 401 });
  return Response.json({ expired: await expireSubscriptions() });
}
