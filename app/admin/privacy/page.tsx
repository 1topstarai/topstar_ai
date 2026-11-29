import { privacyMetrics } from "@/lib/admin/stats";
import { getStore } from "@/lib/store";
import { Stat, Table } from "@/components/admin/Table";

export const dynamic = "force-dynamic";

export default async function PrivacyAdmin() {
  const m = await privacyMetrics();
  const s = await getStore();
  const vis = await s.select("candidate_visibility_settings");
  const ps = new Map(vis.map((v) => [v.candidate_id, v.pseudonym]));
  const rows = (await s.select("candidate_data_access_logs")).slice(-100).map((l) => ({ candidate: ps.get(l.candidate_id), employer_id: l.employer_id, kind: l.access_kind, allowed: l.allowed, at: l.created_at }));
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold">Privacy administration</h1>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">{Object.entries(m).map(([k, v]) => <Stat key={k} label={k} value={v} />)}</div>
      <p className="text-sm opacity-70">Candidates appear by pseudonym only. Identity lookups are not available here.</p>
      <Table cols={["candidate", "employer_id", "kind", "allowed", "at"]} rows={rows} />
    </div>
  );
}
