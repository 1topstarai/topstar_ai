import { getPlans } from "@/lib/payments/service";
import { setPrice } from "../actions";

export const dynamic = "force-dynamic";

export default async function Pricing() {
  const plans = await getPlans();
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold">Pricing (USD)</h1>
      {plans.map((p) => (
        <form key={p.kind} action={setPrice} className="flex flex-wrap items-end gap-3 rounded border p-3">
          <input type="hidden" name="kind" value={p.kind} />
          <span className="w-40 font-semibold">{p.kind} ({p.interval})</span>
          <label className="text-sm">New price<input name="amount" type="number" step="0.01" min="0.01" defaultValue={p.amount_usd} className="ml-2 w-24 rounded border p-1" /></label>
          <label className="text-sm"><input type="checkbox" name="confirm" value="yes" required /> I confirm (new purchases only)</label>
          <button className="rounded border px-3 py-1">Update</button>
        </form>
      ))}
      <p className="text-sm opacity-70">Existing subscriptions keep the price they were sold at. Every change is recorded in the audit log.</p>
    </div>
  );
}
