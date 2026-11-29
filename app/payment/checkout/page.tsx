export const dynamic = "force-dynamic";

export default async function Checkout({ searchParams }: { searchParams: Promise<{ p?: string; t?: string }> }) {
  const { p, t } = await searchParams;
  if (!p || !t) return <main className="mx-auto max-w-md p-8">Invalid checkout link.</main>;
  return (
    <main className="mx-auto max-w-md space-y-4 p-8">
      <h1 className="text-xl font-semibold">Continue to secure payment</h1>
      <p>You will be taken to PayU's hosted checkout. We never see or store your card details.</p>
      <p className="text-sm opacity-75">Access is activated only after PayU confirms the payment to our server — not by returning to this site.</p>
      <form method="post" action="/api/payment/checkout">
        <input type="hidden" name="p" value={p} /><input type="hidden" name="t" value={t} />
        <button className="rounded bg-blue-600 px-4 py-2 text-white">Continue to PayU</button>
      </form>
    </main>
  );
}
