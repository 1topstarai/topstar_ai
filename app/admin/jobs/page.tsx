import { getStore } from "@/lib/store";
import { setJobStatus } from "../actions";
import { Stat } from "@/components/admin/Table";

export const dynamic = "force-dynamic";

export default async function Jobs() {
  const jobs = (await (await getStore()).select("jobs")).sort((a, b) => (a.created_at < b.created_at ? 1 : -1)).slice(0, 200);
  const pending = jobs.filter((j) => j.status === "pending").length;
  const approved = jobs.filter((j) => j.status === "approved").length;
  const rejected = jobs.filter((j) => j.status === "rejected").length;
  return (
    <div className="admin-page">
      <div className="admin-page-heading"><div><div className="admin-eyebrow">MARKETPLACE MODERATION</div><h1>Job listings</h1><p>Review employer-submitted roles and manage publication status.</p></div><span className="admin-count">{jobs.length} recent records</span></div>
      <section className="admin-stat-grid" aria-label="Job moderation summary"><Stat label="Pending review" value={pending} /><Stat label="Approved" value={approved} /><Stat label="Rejected" value={rejected} /><Stat label="Recent listings" value={jobs.length} /></section>
      <section className="admin-panel">
        <div className="admin-panel-heading"><div><h2>Recent submissions</h2><span className="admin-panel-note">Newest first · up to 200 listings</span></div></div>
        {!jobs.length ? <div className="admin-empty"><span>No job listings yet</span><small>New submissions will appear here for review.</small></div> : <ul className="admin-job-list">
          {jobs.map((j) => (
            <li key={j.id} className="admin-job-row">
              <div className="admin-job-main"><div className="admin-job-title">{j.title}</div><div className="admin-job-meta">{j.company_name} <span>·</span> {j.location}</div><div className="admin-job-tags"><span className="admin-status admin-status-muted">{j.status}</span><span>{j.source}</span>{j.is_demo && <span className="admin-status admin-status-wait">DEMO</span>}</div></div>
              <form action={setJobStatus} className="admin-job-actions"><input type="hidden" name="id" value={j.id} /><button name="status" value="approved" className="admin-action-approve">Approve</button><button name="status" value="rejected">Reject</button><button name="status" value="closed">Close</button></form>
            </li>
          ))}
        </ul>}
      </section>
    </div>
  );
}
