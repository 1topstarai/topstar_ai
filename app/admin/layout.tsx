import Link from "next/link";
import { notFound } from "next/navigation";
import { currentUser } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";
export const metadata = { title: "Admin · topstar.ai", robots: { index: false } };

const links = [
  ["", "Overview", "↗"],
  ["users", "Users", "◎"],
  ["employers", "Employers", "▣"],
  ["jobs", "Jobs", "▤"],
  ["courses", "Courses", "▧"],
  ["assessments", "Assessments", "✓"],
  ["scoring", "Scoring", "◉"],
  ["payments", "Payments", "＄"],
  ["pricing", "Pricing", "◇"],
  ["promo-banner", "Promo banner", "✦"],
  ["privacy", "Privacy", "◈"],
];

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const u = await currentUser();
  if (!u?.isAdmin) notFound();
  return (
    <div className="admin-shell">
      <aside className="admin-sidebar">
        <Link href="/" className="admin-brand"><span className="admin-brand-mark">t.</span><span>topstar<span className="admin-brand-muted">.ai</span><small>CONTROL ROOM</small></span></Link>
        <div className="admin-nav-label">WORKSPACE</div>
        <nav aria-label="Admin navigation" className="admin-nav">
          {links.map(([p, label, mark], i) => <Link key={p} href={`/admin/${p}`} className={`admin-nav-link${i === 0 ? " admin-nav-overview" : ""}`}><span aria-hidden="true">{mark}</span>{label}</Link>)}
        </nav>
        <div className="admin-sidebar-foot"><span className="admin-online-dot" /> Admin session active</div>
      </aside>
      <div className="admin-main">
        <a className="skip-link admin-skip-link" href="#admin-main-content">Skip to admin content</a>
        <header className="admin-topbar"><div><span className="admin-breadcrumb">TOPSTAR /</span> ADMINISTRATION</div><div className="admin-user"><span className="admin-user-avatar">{(u.email ?? "A").slice(0,1).toUpperCase()}</span><span>{u.email}</span></div></header>
        <main id="admin-main-content" tabIndex={-1} className="admin-content">{children}</main>
        <footer className="admin-footer">Private workspace · Admin actions are permission-checked and audit logged</footer>
      </div>
    </div>
  );
}
