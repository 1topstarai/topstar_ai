import { privacyMetrics } from "@/lib/admin/stats";
import { getStore } from "@/lib/store";
import { Stat, Table } from "@/components/admin/Table";

export const dynamic = "force-dynamic";

export default async function PrivacyAdmin() {
  const m = await privacyMetrics();
  const s = await getStore();
  const vis = await s.select("candidate_visibility_settings");
  const ps = new Map(vis.map((v) => [v.candidate_id, v.pseudonym]));
  const logs = (await s.select("candidate_data_access_logs")).slice(-100).reverse();
  const rows = logs.map((l) => ({ candidate: ps.get(l.candidate_id) ?? "Pseudonym unavailable", employer_id: l.employer_id, kind: l.access_kind, allowed: l.allowed, at: l.created_at }));
  const allowed = logs.filter((l) => l.allowed).length;
  const denied = logs.length - allowed;
  return (
    <div className="admin-page">
      <div className="admin-page-heading"><div><div className="admin-eyebrow">TRUST &amp; GOVERNANCE</div><h1>Privacy administration</h1><p>Monitor candidate visibility settings and employer access events.</p></div><span className="admin-count">Latest {logs.length} access events</span></div>
      <section className="admin-stat-grid" aria-label="Privacy metrics">{Object.entries(m).map(([k, v]) => <Stat key={k} label={k} value={v} />)}</section>
      <section className="admin-panel">
        <div className="admin-panel-heading"><div><div className="admin-eyebrow">ACCESS CONTROL</div><h2>Recent employer access</h2><span className="admin-panel-note">Candidate identifiers are shown as pseudonyms only.</span></div></div>
        <div className="admin-stat-grid admin-stat-grid-compact"><Stat label="Allowed events" value={allowed} /><Stat label="Denied events" value={denied} /></div>
        <Table cols={["candidate", "employer_id", "kind", "allowed", "at"]} rows={rows} />
      </section>
      <div className="admin-notice"><strong>Privacy boundary</strong><p>This console does not provide candidate identity lookups. Access records are for oversight and incident review; any exceptional access to personal data must follow the platform's separate authorization and audit controls.</p></div>
    </div>
  );
}
