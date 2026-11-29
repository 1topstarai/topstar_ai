"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";

type Profile = {
  full_name: string; phone: string; city: string; country: string; college_name: string; degree: string; cgpa: string;
  education_details: string; internship_experience: string; certifications: string; preferred_role: string; github_url: string; availability: string;
};
type Data = { email: string; profile: Profile; skills: {id:string;skill:string;level:string}[]; projects: {id:string;title:string;summary:string;url:string}[] };
const blank: Profile = { full_name:"", phone:"", city:"", country:"India", college_name:"", degree:"", cgpa:"", education_details:"", internship_experience:"", certifications:"", preferred_role:"", github_url:"", availability:"" };

export default function ProfilePage() {
  const [data,setData]=useState<Data|null>(null);
  const [form,setForm]=useState<Profile>(blank);
  const [skill,setSkill]=useState("");
  const [project,setProject]=useState({title:"",summary:"",url:""});
  const [message,setMessage]=useState("Loading your profile…");
  const [busy,setBusy]=useState(false);
  const load=useCallback(async()=>{
    const r=await fetch("/api/profile",{cache:"no-store"});
    if(r.status===401){window.location.href="/auth/login?next=%2Fprofile";return}
    if(!r.ok){setMessage(r.status===403?"This page is for Fresher accounts.":"Could not load your profile.");return}
    const d=await r.json() as Data;setData(d);setForm({...blank,...d.profile});setMessage("");
  },[]);
  useEffect(()=>{void load()},[load]);
  async function save(e:React.FormEvent){e.preventDefault();setBusy(true);setMessage("");try{const r=await fetch("/api/profile",{method:"PUT",headers:{"content-type":"application/json"},body:JSON.stringify(form)});const d=await r.json();if(!r.ok)throw new Error(d.error||"Could not save profile");setMessage("Profile saved successfully.");await load()}catch(e){setMessage(e instanceof Error?e.message:"Could not save profile.")}finally{setBusy(false)}}
  async function add(type:"skill"|"project"){setBusy(true);setMessage("");try{const body=type==="skill"?{type,skill}:{type,...project};const r=await fetch("/api/profile",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(body)});const d=await r.json();if(!r.ok)throw new Error(d.error||"Could not add item");setSkill("");setProject({title:"",summary:"",url:""});await load();setMessage(type==="skill"?"Skill added.":"Project added.")}catch(e){setMessage(e instanceof Error?e.message:"Could not add item.")}finally{setBusy(false)}}
  const field=(key:keyof Profile,label:string,area=false)=><label className="block text-sm font-medium">{label}{area?<textarea className="mt-1 w-full rounded-lg border p-3" rows={3} value={form[key]} onChange={e=>setForm({...form,[key]:e.target.value})}/>:<input className="mt-1 w-full rounded-lg border p-3" value={form[key]} onChange={e=>setForm({...form,[key]:e.target.value})}/>}</label>;
  return <main className="mx-auto max-w-3xl space-y-6 p-5 md:p-8">
    <nav className="flex items-center justify-between"><Link href="/" className="font-semibold">topstar.ai</Link><div className="flex gap-4 text-sm"><Link href="/dashboard/fresher" className="underline">Dashboard</Link><Link href="/connect" className="underline">ChatGPT connection</Link></div></nav>
    <header><p className="text-xs font-semibold uppercase tracking-widest opacity-60">Your career workspace</p><h1 className="mt-2 text-3xl font-bold">My Profile</h1><p className="mt-2 opacity-70">Complete your profile so your skills, education and projects are ready when you need them. Your projects are private by default.</p>{data?.email&&<p className="mt-1 text-sm opacity-60">{data.email}</p>}</header>
    {message&&<p role="status" className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-900">{message}</p>}
    <form onSubmit={save} className="space-y-4 rounded-xl border p-5"><h2 className="text-xl font-semibold">Personal and career details</h2><div className="grid gap-4 md:grid-cols-2">{field("full_name","Full name")}{field("phone","Phone")}{field("city","City")}{field("country","Country")}{field("college_name","College / institution")}{field("degree","Degree")}{field("cgpa","CGPA / grade")}{field("preferred_role","Career interest / preferred role")}{field("availability","Availability")}{field("github_url","GitHub profile URL")}</div>{field("education_details","Education details",true)}{field("internship_experience","Internship / experience",true)}{field("certifications","Certifications (one per line)",true)}<button disabled={busy} className="rounded-lg bg-slate-900 px-5 py-3 font-semibold text-white disabled:opacity-50">{busy?"Saving…":"Save profile"}</button></form>
    <section className="space-y-3 rounded-xl border p-5"><h2 className="text-xl font-semibold">Skills</h2>{data?.skills.length?<ul className="flex flex-wrap gap-2">{data.skills.map(s=><li key={s.id} className="rounded-full bg-slate-100 px-3 py-1 text-sm">{s.skill} <span className="opacity-60">· {s.level}</span></li>)}</ul>:<p className="text-sm opacity-60">No skills added yet. Add skills you can discuss or demonstrate.</p>}<div className="flex gap-2"><input aria-label="New skill" className="min-w-0 flex-1 rounded-lg border p-3" placeholder="e.g. Excel, Python, communication" value={skill} onChange={e=>setSkill(e.target.value)}/><button type="button" disabled={busy||!skill.trim()} onClick={()=>void add("skill")} className="rounded-lg border px-4">Add</button></div></section>
    <section className="space-y-3 rounded-xl border p-5"><h2 className="text-xl font-semibold">Projects</h2>{data?.projects.length?data.projects.map(p=><article key={p.id} className="rounded-lg bg-slate-50 p-3"><h3 className="font-semibold">{p.title}</h3>{p.summary&&<p className="text-sm">{p.summary}</p>}{p.url&&<a className="text-sm underline" href={p.url} target="_blank" rel="noreferrer">Open project</a>}</article>):<p className="text-sm opacity-60">No projects added yet. Your projects remain private by default.</p>}<input aria-label="Project title" className="w-full rounded-lg border p-3" placeholder="Project title" value={project.title} onChange={e=>setProject({...project,title:e.target.value})}/><textarea aria-label="Project summary" className="w-full rounded-lg border p-3" placeholder="What did you build?" rows={3} value={project.summary} onChange={e=>setProject({...project,summary:e.target.value})}/><input aria-label="Project URL" className="w-full rounded-lg border p-3" placeholder="Project URL (optional)" value={project.url} onChange={e=>setProject({...project,url:e.target.value})}/><button type="button" disabled={busy||!project.title.trim()} onClick={()=>void add("project")} className="rounded-lg border px-4 py-2">Add project</button></section>
  </main>;
}
