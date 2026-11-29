import { getStore } from "@/lib/store";
import { setJobStatus } from "../actions";

export const dynamic = "force-dynamic";

export default async function Jobs() {
  const jobs = (await (await getStore()).select("jobs")).sort((a, b) => (a.created_at < b.created_at ? 1 : -1)).slice(0, 200);
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold">Jobs</h1>
      <ul className="space-y-2">
        {jobs.map((j) => (
          <li key={j.id} className="flex flex-wrap items-center gap-3 rounded border p-3 text-sm">
            <span className="font-semibold">{j.title}</span> · {j.company_name} · {j.location} · <b>{j.status}</b> · source {j.source}{j.is_demo ? " · DEMO" : ""}
            <form action={setJobStatus} className="ml-auto flex gap-2">
              <input type="hidden" name="id" value={j.id} />
              {["approved", "rejected", "closed"].map((s) => <button key={s} name="status" value={s} className="rounded border px-2 py-1">{s}</button>)}
            </form>
          </li>
        ))}
      </ul>
    </div>
  );
}
