import Link from "next/link";
import { redirect } from "next/navigation";
import { currentUser } from "@/lib/supabase/server";
import { ensureVisibility, listRequestsForCandidate, accessHistory } from "@/lib/privacy/consent";

export const dynamic = "force-dynamic";
export const metadata = { title: "Privacy centre · topstar.ai", robots: { index: false } };

/** Read-only privacy dashboard. Decisions are made inside ChatGPT using the fresher tools. */
export default async function Privacy() {
  const user = await currentUser();
  if (!user) redirect("/auth/login?next=/privacy");
  const v = await ensureVisibility(user.id);
  const reqs = await listRequestsForCandidate(user.id);
  const hist = (await accessHistory(user.id)).slice(-20).reverse();
  const visible = v.level === "discoverable";
  const switches = [
    ["General location", v.show_location],
    ["Education category", v.show_education_category],
    ["Learning-path score", v.show_score],
    ["GitHub evidence", v.show_github_evidence],
    ["Availability", v.show_availability],
  ] as const;
  return (
    <main className="page-frame">
      <div className="page-topline"><Link href="/" className="brand" aria-label="topstar.ai home"><span className="brand-mark">t<span>✳</span></span><span>topstar<span className="brand-dot">.</span>ai</span></Link><Link href="/connect" className="page-back">Back to your app ↗</Link></div>
      <header className="page-intro"><div className="page-kicker">YOUR DATA, YOUR DECISIONS</div><h1>Privacy centre</h1><p>See what is visible, review employer requests and understand when your information has been accessed. Your profile remains private unless you choose otherwise.</p></header>
      <div className="page-grid">
        <section className="page-panel">
          <div className="page-panel-head"><div><h2>Profile visibility</h2><p>Current discoverability setting</p></div><span className={`page-status ${visible ? "" : "page-status-private"}`}>{visible ? "Anonymous discovery on" : "Private"}</span></div>
          <div className="page-data-list">
            <div className="page-data-row"><span>Employer visibility</span><strong>{visible ? "Anonymous profile only" : "Not discoverable"}</strong></div>
            <div className="page-data-row"><span>Candidate reference</span><strong>{visible ? v.pseudonym : "Hidden"}</strong></div>
          </div>
          <div className="page-note">Your name, email, phone number, address, resume and private documents are not part of anonymous discovery.</div>
        </section>
        <section className="page-panel">
          <div className="page-panel-head"><div><h2>Anonymous profile fields</h2><p>Only relevant when discovery is enabled</p></div></div>
          <div className="page-data-list">{switches.map(([label, enabled]) => <div className="page-data-row" key={label}><span>{label}</span><strong>{enabled ? "Included" : "Hidden"}</strong></div>)}</div>
        </section>
        <section className="page-panel page-panel-wide">
          <div className="page-panel-head"><div><h2>Employer requests</h2><p>Each request is limited to its stated company, purpose and approved fields.</p></div><span className="page-status page-status-private">{reqs.length} total</span></div>
          {reqs.length === 0 ? <div className="page-empty">No employer requests. Nothing is being shared with employers.</div> : <ul className="page-request-list">{reqs.map((r) => <li className="page-request" key={r.request_id}>
            <div className="page-request-top"><strong>{r.employer}{r.company ? ` · ${r.company}` : ""}</strong><span className="page-status page-status-private">{r.status}</span></div>
            <p>{r.employer_verified ? "Employer verified" : "Employer verification not confirmed"} · Expires {String(r.expires_at).slice(0, 10)}</p>
            <p>Requested fields: {r.requested_fields.join(", ") || "None"}</p>
            <p>Approved fields: {r.approved_fields.join(", ") || "None"}</p>
            <p>Purpose: {r.purpose} · Reason: {r.reason}</p>
          </li>)}</ul>}
          <div className="page-note">Review, approve, reject or revoke requests inside ChatGPT. Revocation blocks future access; it cannot remotely erase information an employer already copied or downloaded.</div>
        </section>
        <section className="page-panel page-panel-wide">
          <div className="page-panel-head"><div><h2>Recent access history</h2><p>Latest 20 employer access events</p></div></div>
          {hist.length === 0 ? <div className="page-empty">No employer access events recorded.</div> : <ul className="page-history-list">{hist.map((h, i) => <li key={i}><strong>{h.kind} · {h.allowed ? "Allowed" : "Denied"}</strong><span>{String(h.at).slice(0, 19)}</span><span>{h.fields.join(", ") || "No fields recorded"}</span></li>)}</ul>}
        </section>
      </div>
    </main>
  );
}
