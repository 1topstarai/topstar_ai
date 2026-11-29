import { getStore } from "@/lib/store";
import { audit } from "@/lib/audit";
import { currentUser } from "@/lib/supabase/server";
import { Table } from "@/components/admin/Table";
import { setSuspended } from "../actions";

export const dynamic = "force-dynamic";

export default async function Users() {
  const me = await currentUser();
  const s = await getStore();
  await audit(me!.id, "admin.users_viewed", null); // personal-data access is audit-logged
  const roles = await s.select("user_roles");
  const users = (await s.select("profiles")).slice(0, 200).map((u) => ({ id: u.id, email: u.email, roles: roles.filter((r) => r.user_id === u.id).map((r) => r.role).join(","), suspended: !!u.suspended }));
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold">Users</h1>
      <p className="text-sm opacity-70">Viewing this list is audit-logged. Candidate private profile data is not shown here.</p>
      <Table cols={["id", "email", "roles", "suspended"]} rows={users} />
      <form action={setSuspended} className="flex flex-wrap items-end gap-2 rounded border p-3">
        <label className="text-sm">User id<input name="id" required className="ml-2 rounded border p-1" /></label>
        <label className="text-sm"><input type="radio" name="suspended" value="true" defaultChecked /> suspend</label>
        <label className="text-sm"><input type="radio" name="suspended" value="false" /> restore</label>
        <label className="text-sm"><input type="checkbox" name="confirm" value="yes" required /> I confirm</label>
        <button className="rounded border px-3 py-1">Apply</button>
      </form>
    </div>
  );
}
