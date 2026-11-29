import Link from "next/link";
import { redirect } from "next/navigation";
import { currentUser } from "@/lib/supabase/server";
import { getStore } from "@/lib/store";
import { getEmployerSubscription, hasEmployerAccess } from "@/lib/entitlements";

export const dynamic = "force-dynamic";

function Metric({ label, value }: { label: string; value: string | number }) {
  return <div className="rounded-xl border bg-white p-4"><p className="text-sm text-slate-500">{label}</p><p className="mt-1 text-2xl font-semibold">{value}</p></div>;
}

export default async function EmployerDashboard() {
  const user = await currentUser();
  if (!user) redirect("/auth/login?next=%2Fdashboard%2Femployer");
  if (!user.roles.includes("employer")) redirect("/dashboard");
  const store = await getStore();
  const [employer] = await store.select("employer_profiles", { user_id: user.id });
  const company = employer?.company_id ? (await store.select("companies", { id: employer.company_id }))[0] : null;
  const jobs = employer ? (await store.select("jobs", { employer_id: employer.id })).sort((a,b)=>a.created_at<b.created_at?1:-1) : [];
  const applications = jobs.length ? await store.select("job_applications", { job_id: jobs.map(j=>j.id) }) : [];
  const subscription = employer ? await getEmployerSubscription(employer.id) : null;
  const paid = employer ? await hasEmployerAccess(employer.id) : false;
  const pending = jobs.filter(j=>j.status==="pending").length;
  const live = jobs.filter(j=>j.status==="approved").length;
  return <main className="mx-auto max-w-6xl space-y-7 p-5 md:p-8">
    <nav className="flex flex-wrap items-center justify-between gap-3"><Link href="/" className="font-semibold">topstar.ai</Link><Link href="/connect" className="text-sm underline">ChatGPT connection</Link></nav>
    <header><p className="text-xs font-semibold uppercase tracking-widest text-slate-500">Employer workspace</p><h1 className="mt-2 text-3xl font-bold">Welcome{employer?.display_name ? `, ${employer.display_name}` : ""}</h1><p className="mt-2 text-slate-600">Your company, hiring activity and subscription status.</p></header>
    <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4"><Metric label="Jobs posted" value={jobs.length}/><Metric label="Live jobs" value={live}/><Metric label="Pending review" value={pending}/><Metric label="Applications" value={applications.length}/></section>
    <section className="grid gap-5 lg:grid-cols-3">
      <article className="rounded-xl border p-5 lg:col-span-2"><h2 className="text-xl font-semibold">Hiring overview</h2>{!employer?<div className="mt-4 rounded-lg bg-amber-50 p-4 text-sm text-amber-900">Your employer profile has not been created yet. Open the Employer tools in ChatGPT connection to register your employer profile.</div>:!jobs.length?<div className="mt-4 rounded-lg bg-slate-50 p-4"><strong>No job listings yet</strong><p className="mt-1 text-sm text-slate-600">When you create a job through your Employer workspace tools, its review status will appear here.</p></div>:<ul className="mt-4 divide-y">{jobs.slice(0,8).map(j=><li key={j.id} className="flex flex-wrap items-center justify-between gap-2 py-3"><div><strong>{j.title}</strong><p className="text-sm text-slate-500">{j.company_name} · {j.location}</p></div><span className="rounded-full bg-slate-100 px-3 py-1 text-xs">{j.status}</span></li>)}</ul>}</article>
      <aside className="space-y-4 rounded-xl border p-5"><h2 className="text-xl font-semibold">Company & access</h2><p className="text-sm text-slate-600">Company: {company?.name ?? "Not linked yet"}</p><p className="text-sm text-slate-600">Verification: {company?.verified?"Verified":"Not verified"}</p><p className="text-sm text-slate-600">Subscription: {subscription?.status ?? "No subscription"}</p><p className="text-sm text-slate-600">Access: {paid?"Active":"Not active"}</p>{!paid&&<Link href="/pricing" className="inline-block rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white">View employer plans</Link>}<div className="border-t pt-4"><h3 className="font-semibold">Manage hiring</h3><p className="mt-1 text-sm text-slate-600">Use your authenticated Employer tools to create jobs, review pseudonymous applicants and manage consent-based candidate sharing.</p><Link href="/connect" className="mt-3 inline-block text-sm underline">Open connection guide ↗</Link></div></aside>
    </section>
  </main>;
}
