import Link from "next/link";

export const metadata = {
  title: "Special offers · topstar.ai",
  description: "Black Friday and Cyber Monday promotional pricing for fresher and employer access.",
};

export default function PricingPage() {
  return (
    <main className="page-frame">
      <div className="page-topline"><Link href="/" className="page-back">← topstar.ai</Link><span className="page-kicker">LIMITED-TIME OFFERS</span></div>
      <section className="page-intro">
        <div className="page-kicker">BLACK FRIDAY & CYBER MONDAY · 60% OFF</div>
        <h1>Make your next move count.</h1>
        <p>Choose the access that fits you. Promotional prices are available through December 4, 2026 at 11:59 PM India Standard Time.</p>
      </section>
      <section className="page-grid" aria-label="Promotional plans">
        <article className="page-panel">
          <div className="page-panel-head"><div><h2>Fresher access</h2><p>One payment. Lifetime access.</p></div><span className="page-status">60% OFF</span></div>
          <p className="promo-price"><strong>₹399</strong><del>₹999</del></p>
          <p>Lifetime access for an individual candidate. Pay once; no recurring fee.</p>
          <Link className="button button-dark promo-plan-link" href="/auth/login?role=fresher&plan=fresher">Get lifetime access <span aria-hidden="true">↗</span></Link>
        </article>
        <article className="page-panel">
          <div className="page-panel-head"><div><h2>Employer access</h2><p>12 months of employer access.</p></div><span className="page-status">60% OFF</span></div>
          <p className="promo-price"><strong>₹3,999</strong><del>₹9,999</del></p>
          <p>12-month employer term. Manual renewal at the end of the term.</p>
          <Link className="button button-dark promo-plan-link" href="/auth/login?role=employer&plan=employer">Get employer access <span aria-hidden="true">↗</span></Link>
        </article>
      </section>
      <p className="admin-footnote">Promotional prices are subject to server-side checkout validation and the offer end time. Existing purchases are not repriced.</p>
    </main>
  );
}
