import { redirect } from "next/navigation";
import { currentUser } from "@/lib/supabase/server";
import { ensureVisibility, listRequestsForCandidate, accessHistory } from "@/lib/privacy/consent";

export const dynamic = "force-dynamic";

/** Read-only privacy dashboard. Decisions (approve/reject/revoke) are made inside ChatGPT via the fresher tools. */
export default async function Privacy() {
  const user = await currentUser();
  if (!user) redirect("/auth/login?next=/privacy");
  const v = await ensureVisibility(user.id);
  const reqs = await listRequestsForCandidate(user.id);
  const hist = (await accessHistory(user.id)).slice(-20).reverse();
  return (
    <main className="mx-auto max-w-3xl space-y-6 p-8">
      <h1 className="text-2xl font-semibold">Privacy dashboard</h1>
      <section>
        <h2 className="font-semibold">Visibility</h2>
        <p>Profile: <b>{v.level === "discoverable" ? "Discoverable anonymous profile" : "Private"}</b> · Candidate ID shown to employers: <b>{v.level === "discoverable" ? v.pseudonym : "(not visible)"}</b></p>
        <p className="text-sm opacity-75">Shown when discoverable: location {String(v.show_location)}, education category {String(v.show_education_category)}, score {String(v.show_score)}, GitHub evidence {String(v.show_github_evidence)}, availability {String(v.show_availability)}.</p>
      </section>
      <section>
        <h2 className="font-semibold">Employer requests and permissions</h2>
        {reqs.length === 0 ? <p>None.</p> : <ul className="space-y-2">{reqs.map((r) => (
          <li key={r.request_id} className="rounded border p-3 text-sm">
            <b>{r.employer}</b>{r.company ? ` (${r.company}${r.employer_verified ? ", verified" : ", unverified"})` : ""} — <b>{r.status}</b><br />
            Requested: {r.requested_fields.join(", ")} · Approved: {r.approved_fields.join(", ") || "none"}<br />
            Reason: {r.reason} · Purpose: {r.purpose} · Expires: {String(r.expires_at).slice(0, 10)}
          </li>))}</ul>}
        <p className="text-sm opacity-75">Approve, reject or revoke inside ChatGPT. Revoking stops future access; information an employer already copied cannot be remotely erased.</p>
      </section>
      <section>
        <h2 className="font-semibold">Access history (latest 20)</h2>
        {hist.length === 0 ? <p>No employer has accessed your data.</p> : <ul className="text-sm">{hist.map((h, i) => <li key={i}>{String(h.at).slice(0, 19)} · {h.kind} · {h.allowed ? "allowed" : "denied"} · {h.fields.join(", ") || "—"}</li>)}</ul>}
      </section>
    </main>
  );
}
