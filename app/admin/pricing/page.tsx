import { getPlans } from "@/lib/payments/service";
import { setPrice } from "../actions";

export const dynamic = "force-dynamic";

export default async function Pricing() {
  const plans = await getPlans();
  return (
    <div className="admin-page">
      <div className="admin-page-heading"><div><div className="admin-eyebrow">COMMERCIAL SETTINGS</div><h1>Pricing</h1><p>Manage published plan prices for future purchases.</p></div><span className="admin-count">USD · PayU</span></div>
      <div className="admin-notice"><strong>Existing subscriptions are protected</strong><p>Changing a plan price applies to new purchases only. Existing employer subscriptions retain the price they were sold at. Every change is audit logged.</p></div>
      <section className="admin-plan-grid">
        {plans.map((p) => (
          <form key={p.kind} action={setPrice} className="admin-plan-card">
            <input type="hidden" name="kind" value={p.kind} />
            <div className="admin-plan-top"><span className="admin-eyebrow">{p.interval === "monthly" ? "RECURRING PLAN" : "ONE-TIME PLAN"}</span><span className="admin-status admin-status-muted">{p.interval}</span></div>
            <h2>{p.kind === "fresher" ? "Fresher access" : "Employer access"}</h2>
            <p>{p.kind === "fresher" ? "Lifetime access entitlement for an individual candidate." : "Monthly access for an employer account."}</p>
            <label className="admin-price-field">New price <span>USD</span><input name="amount" type="number" step="0.01" min="0.01" defaultValue={p.amount_usd} required /></label>
            <label className="admin-confirm"><input type="checkbox" name="confirm" value="yes" required /> I confirm this price change applies to new purchases only.</label>
            <button className="admin-submit">Save {p.kind} price</button>
          </form>
        ))}
      </section>
    </div>
  );
}
