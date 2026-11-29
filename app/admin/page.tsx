import { dashboardStats, revenueReport } from "@/lib/admin/stats";
import { Stat, Table } from "@/components/admin/Table";

export const dynamic = "force-dynamic";

export default async function Dashboard() {
  const [s, r] = await Promise.all([dashboardStats(), revenueReport()]);
  return (
    <div className="admin-page">
      <div className="admin-page-heading"><div><div className="admin-eyebrow">PLATFORM HEALTH</div><h1>Overview</h1><p>A live snapshot of your topstar.ai marketplace.</p></div><span className="admin-live"><i /> LIVE DATA</span></div>
      <section className="admin-stat-grid" aria-label="Platform statistics">{Object.entries(s).map(([k, v]) => <Stat key={k} label={k} value={v as any} />)}</section>
      <section className="admin-panel">
        <div className="admin-panel-heading"><div><div className="admin-eyebrow">FINANCIALS</div><h2>Revenue overview</h2></div><span className="admin-panel-note">USD · Monthly</span></div>
        <div className="admin-revenue-summary"><div><span>Monthly recurring revenue</span><strong>${r.mrr_usd}</strong></div><div><span>Total refunded</span><strong>${r.refunded_usd}</strong></div></div>
        <Table cols={["month", "fresher", "employer"]} rows={Object.entries(r.by_month).map(([month, v]) => ({ month, ...v }))} />
      </section>
      <p className="admin-footnote">Metrics reflect recorded platform data and may exclude unsettled provider transactions.</p>
    </div>
  );
}
