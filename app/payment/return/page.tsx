import { currentUser } from "@/lib/supabase/server";
import { paymentStatus } from "@/lib/payments/service";

export const dynamic = "force-dynamic";

/** Landing page only. Returning here never activates anything; the status below comes from the verified payment record. */
export default async function Return() {
  const user = await currentUser();
  const latest = user ? (await paymentStatus(user.id))[0] : null;
  return (
    <main className="mx-auto max-w-md space-y-4 p-8">
      <h1 className="text-xl font-semibold">Payment received by PayU?</h1>
      {latest ? <p>Latest payment status: <b>{latest.status}</b>{latest.status === "pending" ? " — we are waiting for PayU's confirmation. This can take a minute." : ""}</p>
        : <p>Sign in to see your payment status, or ask ChatGPT to run "get payment status".</p>}
      <p>Return to ChatGPT and ask it to check your account. Paid features unlock once the payment is verified.</p>
    </main>
  );
}
