import { getPlans } from "@/lib/payments/service";
import { setPrice } from "../actions";

export const dynamic = "force-dynamic";

export default async function Pricing() {
  const plans = await getPlans();
  return (
    <div className="admin-page">
      <div className="admin-page-heading"><div><div className="admin-eyebrow">COMMERCIAL SETTINGS</div><h1>Pricing</h1><p>Manage regular INR plan prices for future purchases.</p></div><span className="admin-count">INR · PayU</span></div>
      <div className="admin-notice"><strong>Black Friday promotion</strong><p>Promotional prices are applied automatically through December 4, 2026 (11:59 PM IST), then regular prices resume. A completed purchase keeps its original price and access term.</p></div>
      <div className="admin-notice"><strong>Existing subscriptions are protected</strong><p>Changing a regular plan price applies to new purchases only. Employer access is annual and renews only when the employer starts a new checkout. Every price change is audit logged.</p></div>
      <section className="admin-plan-grid">
        {plans.map((p) => (
          <form key={p.kind} action={setPrice} className="admin-plan-card">
            <input type="hidden" name="kind" value={p.kind} />
            <div className="admin-plan-top"><span className="admin-eyebrow">{p.interval === "annual" ? "ANNUAL PLAN" : "LIFETIME PLAN"}</span><span className="admin-status admin-status-muted">{p.interval}</span></div>
            <h2>{p.kind === "fresher" ? "Fresher access" : "Employer access"}</h2>
            <p>{p.kind === "fresher" ? "One-time payment for lifetime candidate access." : "One-time annual payment for employer access; manual renewal."}</p>
            <p>Current checkout price: <strong>₹{p.amount.toLocaleString("en-IN")}</strong>{p.promotional ? " (promotional)" : ""}</p>
            <label className="admin-price-field">Regular price <span>INR ₹</span><input name="amount" type="number" step="1" min="1" defaultValue={p.regular_amount} required /></label>
            <label className="admin-confirm"><input type="checkbox" name="confirm" value="yes" required /> I confirm this regular price change applies to new purchases only.</label>
            <button className="admin-submit">Save {p.kind} regular price</button>
          </form>
        ))}
      </section>
    </div>
  );
}
