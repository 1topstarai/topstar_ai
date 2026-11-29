import Link from "next/link";
import { redirect } from "next/navigation";
import { currentUser } from "@/lib/supabase/server";
import { ensureVisibility, listRequestsForCandidate, accessHistory } from "@/lib/privacy/consent";

export const dynamic = "force-dynamic";

/** Read-only privacy dashboard. Decisions are made inside ChatGPT via the fresher tools. */
export default async function Privacy() {
  const user = await currentUser();
  if (!user) redirect("/auth/login?next=/privacy");
  const v = await ensureVisibility(user.id);
  const reqs = await listRequestsForCandidate(user.id);
  const hist = (await accessHistory(user.id)).slice(-20).reverse();
  const flags = [
    ["Location", v.show_location], ["Education category", v.show_education_category],
    ["Learning score", v.show_score], ["GitHub evidence", v.show_github_evidence],
    ["Availability", v.show_availability],
  ] as const;
  return (
    <main className="site-shell account-page">
      <header className="account-top"><Link href="/" className="brand"><span className="brand-mark">t<span>✳</span></span><span>topstar<span className="brand-dot">.</span>ai</span></Link><Link href="/connect" className="account-back">ChatGPT app ↗</Link></header>
      <div className="account-heading"><div className="eyebrow">YOUR DATA, YOUR DECISIONS</div><h1>Privacy <em>center.</em></h1><p>A clear view of what employers can see, what they have asked for, and when your information was accessed.</p></div>
      <section className="privacy-status-card">
        <div className="status-icon">⌑</div><div className="status-copy"><span className="mini-label">CURRENT VISIBILITY</span><h2>{v.level === "discoverable" ? "Anonymous profile is discoverable" : "Your profile is private"}</h2><p>{v.level === "discoverable" ? "Employers may see only the anonymous professional details you have enabled." : "Your profile is not listed for employers. You can change visibility inside the topstar.ai ChatGPT app."}</p></div><span className={v.level === "discoverable" ? "status-pill status-on" : "status-pill"}><i />{v.level === "discoverable" ? "OPTED IN" : "PRIVATE"}</span>
      </section>
      {v.level === "discoverable" && <section className="account-panel"><div className="panel-heading"><div><div className="eyebrow">ANONYMOUS PROFILE</div><h2>What can be discovered</h2></div><span className="candidate-id">ID · {v.pseudonym}</span></div><div className="visibility-grid">{flags.map(([label, enabled]) => <div className="visibility-item" key={label}><span className={enabled ? "visibility-check is-on" : "visibility-check"}>{enabled ? "✓" : "—"}</span><span>{label}</span><b>{enabled ? "Visible" : "Hidden"}</b></div>)}</div></section>}
      <section className="account-panel"><div className="panel-heading"><div><div className="eyebrow">FIELD-LEVEL PERMISSIONS</div><h2>Employer requests</h2></div><span className="count-pill">{reqs.length} total</span></div>
        {reqs.length === 0 ? <div className="empty-state"><span>✳</span><b>No employer requests yet</b><p>If an employer asks to connect, you’ll see their company, reason, requested fields and expiry here.</p></div> : <div className="request-list">{reqs.map((r) => <article key={r.request_id} className="request-item"><div className="request-top"><b>{r.employer}</b><span className={r.status === "approved" ? "request-status approved" : "request-status"}>{r.status}</span></div><p>{r.company ? `${r.company} · ${r.employer_verified ? "Verified employer" : "Not verified"}` : "Employer details unavailable"}</p><div className="request-fields"><span>Requested</span><b>{r.requested_fields.join(", ")}</b></div><div className="request-fields"><span>Approved</span><b>{r.approved_fields.join(", ") || "None"}</b></div><small>Reason: {r.reason} · Purpose: {r.purpose} · Expires: {String(r.expires_at).slice(0, 10)}</small></article>)}</div>}
        <p className="privacy-footnote">Approve, reject or revoke requests inside ChatGPT. Revoking blocks future access; it cannot erase information an employer has already copied.</p>
      </section>
      <section className="account-panel"><div className="panel-heading"><div><div className="eyebrow">TRANSPARENCY LOG</div><h2>Recent access history</h2></div><span className="count-pill">Latest 20</span></div>
        {hist.length === 0 ? <div className="empty-state"><span>✓</span><b>No employer access recorded</b><p>When an employer accesses approved information, the event appears here.</p></div> : <div className="history-list">{hist.map((h, i) => <div className="history-item" key={i}><span className={h.allowed ? "history-dot allowed" : "history-dot denied"} /><div><b>{h.kind}</b><small>{h.fields.join(", ") || "No fields listed"}</small></div><span className="history-result">{h.allowed ? "Allowed" : "Denied"}</span><time>{String(h.at).slice(0, 16).replace("T", " ")}</time></div>)}</div>}
      </section>
      <div className="account-help"><b>Want to change your privacy settings?</b><span>Open topstar.ai in ChatGPT to manage discoverability, permissions and consent.</span><Link href="/connect">How to connect ↗</Link></div>
    </main>
  );
}
