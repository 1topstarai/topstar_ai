import { getStore } from "@/lib/store";
import { Table, Stat } from "@/components/admin/Table";

export const dynamic = "force-dynamic";

export default async function Payments() {
  const s = await getStore();
  const rawPayments = await s.select("payments");
  const pays = rawPayments.map((p) => ({ id: p.id, kind: p.kind, status: p.status, amount_usd: p.amount_usd, txnid: p.provider_txn_id, paid_at: p.paid_at }));
  const subs = (await s.select("employer_subscriptions")).map((x) => ({ id: x.id, status: x.status, price_usd: x.price_usd, paid_through: x.paid_through }));
  const events = (await s.select("payment_events")).slice(-50).reverse().map((e) => ({ txnid: e.txnid, status: e.status, at: e.created_at }));
  const paid = rawPayments.filter((p) => ["paid", "succeeded", "completed"].includes(String(p.status).toLowerCase()));
  const total = paid.reduce((sum, p) => sum + Number(p.amount_usd || 0), 0);
  const pending = rawPayments.filter((p) => ["pending", "processing"].includes(String(p.status).toLowerCase())).length;
  return (
    <div className="admin-page">
      <div className="admin-page-heading"><div><div className="admin-eyebrow">BILLING &amp; RECONCILIATION</div><h1>Payments</h1><p>Review recorded PayU transactions, subscription state and webhook events.</p></div><span className="admin-count">USD reporting</span></div>
      <section className="admin-stat-grid" aria-label="Payment summary">
        <Stat label="Recorded payments" value={pays.length} />
        <Stat label="Confirmed payment total" value={total.toFixed(2)} />
        <Stat label="Pending transactions" value={pending} />
        <Stat label="Employer subscriptions" value={subs.length} />
      </section>
      <section className="admin-panel">
        <div className="admin-panel-heading"><div><div className="admin-eyebrow">TRANSACTION LEDGER</div><h2>Payments</h2><span className="admin-panel-note">Provider transaction identifiers are shown for reconciliation.</span></div></div>
        <Table cols={["id", "kind", "status", "amount_usd", "txnid", "paid_at"]} rows={pays} />
      </section>
      <section className="admin-panel">
        <div className="admin-panel-heading"><div><div className="admin-eyebrow">RECURRING BILLING</div><h2>Employer subscriptions</h2></div></div>
        <Table cols={["id", "status", "price_usd", "paid_through"]} rows={subs} />
      </section>
      <section className="admin-panel">
        <div className="admin-panel-heading"><div><div className="admin-eyebrow">PAYU CALLBACKS</div><h2>Webhook history</h2><span className="admin-panel-note">Latest 50 recorded events · newest first</span></div></div>
        <Table cols={["txnid", "status", "at"]} rows={events} />
      </section>
      <div className="admin-notice"><strong>High-risk billing actions</strong><p>Refunds and subscription cancellation are performed through the separately authenticated Admin MCP tools. They require explicit confirmation and are audit logged. A browser redirect alone does not prove payment success.</p></div>
      <p className="admin-footnote">Totals are calculated from recorded payment rows and are not a substitute for PayU settlement reconciliation.</p>
    </div>
  );
}
