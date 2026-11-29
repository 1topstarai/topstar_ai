import Link from "next/link";
import { redirect } from "next/navigation";
import { currentUser } from "@/lib/supabase/server";
import { getStore } from "@/lib/store";
import { hasFresherAccess } from "@/lib/entitlements";

export const dynamic = "force-dynamic";

function Metric({ label, value }: { label: string; value: string | number }) {
  return <div className="rounded-xl border bg-white p-4"><p className="text-sm text-slate-500">{label}</p><p className="mt-1 text-2xl font-semibold">{value}</p></div>;
}

export default async function FresherDashboard() {
  const user = await currentUser();
  if (!user) redirect("/auth/login?next=%2Fdashboard%2Ffresher");
  if (!user.roles.includes("fresher")) redirect("/dashboard");
  const store = await getStore();
  const [profile] = await store.select("candidate_profiles", { user_id: user.id });
  const skills = await store.select("candidate_skills", { candidate_id: user.id });
  const projects = await store.select("candidate_portfolios", { candidate_id: user.id });
  const applications = await store.select("job_applications", { candidate_id: user.id });
  const saved = await store.select("saved_jobs", { user_id: user.id });
  const paths = await store.select("learning_paths", { candidate_id: user.id });
  const paid = await hasFresherAccess(user.id);
  const complete = [profile?.phone, profile?.city, profile?.college_name, profile?.degree, profile?.preferred_role].filter(Boolean).length;
  const profileProgress = Math.round(complete / 5 * 100);
  return <main className="mx-auto max-w-6xl space-y-7 p-5 md:p-8">
    <nav className="flex flex-wrap items-center justify-between gap-3"><Link href="/" className="font-semibold">topstar.ai</Link><div className="flex gap-4 text-sm"><Link href="/profile" className="underline">My Profile</Link><Link href="/connect" className="underline">ChatGPT connection</Link></div></nav>
    <header><p className="text-xs font-semibold uppercase tracking-widest text-slate-500">Fresher workspace</p><h1 className="mt-2 text-3xl font-bold">Welcome{user.name ? `, ${user.name}` : ""}</h1><p className="mt-2 text-slate-600">Your career progress, profile and next steps in one place.</p></header>
    <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4"><Metric label="Profile completion" value={`${profileProgress}%`}/><Metric label="Skills added" value={skills.length}/><Metric label="Projects" value={projects.length}/><Metric label="Applications" value={applications.length}/></section>
    <section className="grid gap-5 lg:grid-cols-3">
      <article className="rounded-xl border p-5 lg:col-span-2"><div className="flex flex-wrap items-center justify-between gap-2"><h2 className="text-xl font-semibold">Your next steps</h2><span className={paid?"rounded-full bg-emerald-50 px-3 py-1 text-xs text-emerald-800":"rounded-full bg-amber-50 px-3 py-1 text-xs text-amber-800"}>{paid?"Lifetime access active":"Access not purchased"}</span></div><div className="mt-4 space-y-3"><Link href="/profile" className="block rounded-lg bg-slate-50 p-4 hover:bg-slate-100"><strong>Complete your profile</strong><p className="mt-1 text-sm text-slate-600">Add your education, contact details, skills and projects. Current completion: {profileProgress}%.</p></Link><Link href="/explore" className="block rounded-lg bg-slate-50 p-4 hover:bg-slate-100"><strong>Explore opportunities</strong><p className="mt-1 text-sm text-slate-600">Browse available jobs and internships.</p></Link><Link href="/connect" className="block rounded-lg bg-slate-50 p-4 hover:bg-slate-100"><strong>Use your career companion in ChatGPT</strong><p className="mt-1 text-sm text-slate-600">Open the setup guide and your account-specific connection.</p></Link></div></article>
      <aside className="space-y-4 rounded-xl border p-5"><h2 className="text-xl font-semibold">Your activity</h2><p className="text-sm text-slate-600">{saved.length} saved jobs</p><p className="text-sm text-slate-600">{paths.length} learning paths</p><p className="text-sm text-slate-600">{applications.filter(a=>a.status==="interview").length} interviews</p><div className="border-t pt-4"><h3 className="font-semibold">Plan access</h3><p className="mt-1 text-sm text-slate-600">{paid?"Your Fresher lifetime entitlement is active.":"Purchase lifetime access to unlock paid Fresher features."}</p>{!paid&&<Link href="/pricing" className="mt-3 inline-block rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white">View plans</Link>}</div></aside>
    </section>
  </main>;
}
