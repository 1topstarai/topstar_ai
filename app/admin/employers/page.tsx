import { getStore } from "@/lib/store";
import { audit } from "@/lib/audit";
import { currentUser } from "@/lib/supabase/server";
import { Stat } from "@/components/admin/Table";
import { setEmployerSuspended, setEmployerVerification } from "../actions";

export const dynamic = "force-dynamic";

export default async function Employers() {
  const me = await currentUser();
  const s = await getStore();
  await audit(me!.id, "admin.employers_viewed", null);
  const records = await s.select("employer_profiles");
  const companies = await s.select("companies");
  const subscriptions = await s.select("employer_subscriptions");
  const employers = records.map((e) => {
    const company = companies.find((c) => c.id === e.company_id);
    return { id: e.id, name: e.display_name, company: company?.name ?? "Company not linked", verified: !!company?.verified, suspended: !!e.suspended, subscription: subscriptions.find((x) => x.employer_id === e.id)?.status ?? "No subscription record" };
  });
  const verified = employers.filter((e) => e.verified).length;
  const suspended = employers.filter((e) => e.suspended).length;
  return (
    <div className="admin-page">
      <div className="admin-page-heading"><div><div className="admin-eyebrow">EMPLOYER TRUST &amp; ACCESS</div><h1>Employers</h1><p>Verify company records and manage employer account access.</p></div><span className="admin-count">{employers.length} employer records</span></div>
      <section className="admin-stat-grid" aria-label="Employer summary">
        <Stat label="Employers" value={employers.length} />
        <Stat label="Verified companies" value={verified} />
        <Stat label="Unverified companies" value={employers.length - verified} />
        <Stat label="Suspended accounts" value={suspended} />
      </section>
      <section className="admin-panel">
        <div className="admin-panel-heading"><div><div className="admin-eyebrow">COMPANY DIRECTORY</div><h2>Employer records</h2><span className="admin-panel-note">Only employer and company account metadata is shown here; candidate data is not included.</span></div></div>
        {!employers.length ? <div className="admin-empty"><span>No employer accounts yet</span><small>New employer registrations will appear here.</small></div> : <ul className="admin-job-list">
          {employers.map((e) => (
            <li key={e.id} className="admin-job-row">
              <div className="admin-job-main">
                <div className="admin-job-title">{e.name}</div>
                <div className="admin-job-meta">{e.company}</div>
                <div className="admin-job-tags">
                  <span className={`admin-status ${e.verified ? "admin-status-good" : "admin-status-wait"}`}>{e.verified ? "VERIFIED" : "UNVERIFIED"}</span>
                  <span className={`admin-status ${e.suspended ? "admin-status-wait" : "admin-status-muted"}`}>{e.suspended ? "SUSPENDED" : "ACTIVE"}</span>
                  <span>Subscription: {e.subscription}</span>
                </div>
              </div>
              <div className="admin-employer-controls">
                <form action={setEmployerVerification} className="admin-job-actions">
                  <input type="hidden" name="id" value={e.id} />
                  <input type="hidden" name="verified" value={String(!e.verified)} />
                  <label className="admin-confirm"><input type="checkbox" name="confirm" value="yes" required /> Confirm verification change</label>
                  <button>{e.verified ? "Revoke verification" : "Verify company"}</button>
                </form>
                <form action={setEmployerSuspended} className="admin-job-actions">
                  <input type="hidden" name="id" value={e.id} />
                  <input type="hidden" name="suspended" value={String(!e.suspended)} />
                  <label className="admin-confirm"><input type="checkbox" name="confirm" value="yes" required /> Confirm access change</label>
                  <button>{e.suspended ? "Restore account" : "Suspend account"}</button>
                </form>
              </div>
            </li>
          ))}
        </ul>}
      </section>
      <div className="admin-notice"><strong>Verification boundary</strong><p>Verification confirms the company record reviewed by an administrator. It does not grant access to candidate identity or bypass candidate-specific consent.</p></div>
    </div>
  );
}
