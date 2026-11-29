import { getStore } from "@/lib/store";
import { audit } from "@/lib/audit";
import { currentUser } from "@/lib/supabase/server";
import { Table, Stat } from "@/components/admin/Table";
import { setSuspended } from "../actions";

export const dynamic = "force-dynamic";

export default async function Users() {
  const me = await currentUser();
  const s = await getStore();
  await audit(me!.id, "admin.users_viewed", null);
  const roles = await s.select("user_roles");
  const profiles = await s.select("profiles");
  const users = profiles.slice(0, 200).map((u) => ({
    id: u.id,
    email: u.email,
    roles: roles.filter((r) => r.user_id === u.id).map((r) => r.role).join(", "),
    suspended: !!u.suspended,
  }));
  const suspended = users.filter((u) => u.suspended).length;
  return (
    <div className="admin-page">
      <div className="admin-page-heading">
        <div><div className="admin-eyebrow">ACCESS &amp; ACCOUNTS</div><h1>Users</h1><p>Manage account access without exposing candidate private profile data.</p></div>
        <span className="admin-count">Latest {users.length} records</span>
      </div>
      <section className="admin-stat-grid" aria-label="User account summary">
        <Stat label="Users in view" value={users.length} />
        <Stat label="Suspended accounts" value={suspended} />
        <Stat label="Active accounts" value={users.length - suspended} />
      </section>
      <section className="admin-panel">
        <div className="admin-panel-heading"><div><div className="admin-eyebrow">ACCOUNT DIRECTORY</div><h2>Recent accounts</h2><span className="admin-panel-note">Viewing this list is audit-logged · up to 200 records</span></div></div>
        <Table cols={["id", "email", "roles", "suspended"]} rows={users} />
      </section>
      <section className="admin-panel">
        <div className="admin-panel-heading"><div><div className="admin-eyebrow">RESTRICTED ACTION</div><h2>Change account access</h2><span className="admin-panel-note">Confirm the exact user ID before applying a suspension or restoration.</span></div></div>
        <form action={setSuspended} className="admin-control-form">
          <label>User ID<input name="id" required placeholder="Paste the account UUID" /></label>
          <fieldset><legend>Account state</legend>
            <label className="admin-choice"><input type="radio" name="suspended" value="true" defaultChecked /> Suspend access</label>
            <label className="admin-choice"><input type="radio" name="suspended" value="false" /> Restore access</label>
          </fieldset>
          <label className="admin-confirm"><input type="checkbox" name="confirm" value="yes" required /> I reviewed the account ID and confirm this change.</label>
          <button className="admin-submit">Apply account change</button>
        </form>
        <p className="admin-footnote">User-list access and account changes are recorded in the audit log. Private candidate profile fields are not displayed on this page.</p>
      </section>
    </div>
  );
}
