import { getStore } from "@/lib/store";
import { Table } from "@/components/admin/Table";

export const dynamic = "force-dynamic";

export default async function Payments() {
  const s = await getStore();
  const pays = (await s.select("payments")).map((p) => ({ id: p.id, kind: p.kind, status: p.status, amount_usd: p.amount_usd, txnid: p.provider_txn_id, paid_at: p.paid_at }));
  const subs = (await s.select("employer_subscriptions")).map((x) => ({ id: x.id, status: x.status, price_usd: x.price_usd, paid_through: x.paid_through }));
  const events = (await s.select("payment_events")).slice(-50).map((e) => ({ txnid: e.txnid, status: e.status, at: e.created_at }));
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold">Payments</h1>
      <Table cols={["id", "kind", "status", "amount_usd", "txnid", "paid_at"]} rows={pays} />
      <h2 className="text-lg font-semibold">Employer subscriptions</h2>
      <Table cols={["id", "status", "price_usd", "paid_through"]} rows={subs} />
      <h2 className="text-lg font-semibold">Webhook history (latest 50)</h2>
      <Table cols={["txnid", "status", "at"]} rows={events} />
      <p className="text-sm opacity-70">Refunds and subscription cancellation are performed through the Admin MCP tools (admin_refund_payment, admin_cancel_subscription), which require explicit confirmation.</p>
    </div>
  );
}
