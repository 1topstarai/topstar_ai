import { currentUser } from "@/lib/supabase/server";
import { getStore } from "@/lib/store";
import { createFresherPayment, createEmployerSubscription } from "@/lib/payments/service";
import { AppError } from "@/lib/errors";
import { config } from "@/lib/config";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Starts a server-priced checkout for the authenticated account. Client input selects only the plan kind. */
export async function POST(req: Request) {
  const origin = req.headers.get("origin");
  if (origin !== config.appUrl) return Response.json({ error: "Bad origin" }, { status: 403 });

  const user = await currentUser();
  if (!user) return Response.json({ error: "Please sign in again to continue to checkout." }, { status: 401 });

  const body = await req.json().catch(() => ({}));
  const kind = body?.kind;
  if (kind !== "fresher" && kind !== "employer") {
    return Response.json({ error: "Choose a valid plan." }, { status: 400 });
  }
  if (!user.roles.includes(kind)) {
    return Response.json({ error: "This plan does not match the account type selected at sign-up. Please use an account with the matching role." }, { status: 403 });
  }
  if (!user.email) return Response.json({ error: "Add and verify an email address before starting payment." }, { status: 400 });

  try {
    let checkout;
    if (kind === "fresher") {
      checkout = await createFresherPayment(user.id, user.email, user.name ?? "Fresher");
    } else {
      const store = await getStore();
      let [employer] = await store.select("employer_profiles", { user_id: user.id });
      if (!employer) {
        const [profile] = await store.select("profiles", { id: user.id });
        employer = await store.insert("employer_profiles", {
          user_id: user.id,
          display_name: user.name || profile?.full_name || user.email.split("@")[0],
          email: user.email,
          suspended: false,
        });
      }
      if (employer.suspended) return Response.json({ error: "This employer account is suspended. Contact support for help." }, { status: 403 });
      checkout = await createEmployerSubscription(user.id, employer.id, user.email, user.name ?? employer.display_name);
    }
    return Response.json({ checkout_url: checkout.checkout_url, payment_id: checkout.payment_id, amount: checkout.amount, currency: checkout.currency });
  } catch (error) {
    if (error instanceof AppError) {
      const status = error.code === "conflict" ? 409 : error.code === "forbidden" ? 403 : error.code === "invalid" ? 400 : 503;
      return Response.json({ error: error.message }, { status });
    }
    console.error("payment checkout start failed", error instanceof Error ? error.message : error);
    return Response.json({ error: "Checkout is temporarily unavailable. Please try again." }, { status: 503 });
  }
}
