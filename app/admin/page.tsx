import { dashboardStats, revenueReport } from "@/lib/admin/stats";
import { Stat, Table } from "@/components/admin/Table";

export const dynamic = "force-dynamic";

export default async function Dashboard() {
  const [s, r] = await Promise.all([dashboardStats(), revenueReport()]);
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold">Dashboard</h1>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">{Object.entries(s).map(([k, v]) => <Stat key={k} label={k} value={v as any} />)}</div>
      <h2 className="text-lg font-semibold">Revenue (USD) — MRR {r.mrr_usd}, refunded {r.refunded_usd}</h2>
      <Table cols={["month", "fresher", "employer"]} rows={Object.entries(r.by_month).map(([month, v]) => ({ month, ...v }))} />
    </div>
  );
}
