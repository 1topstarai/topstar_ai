"use client";

import { createResumeQrSvg } from "@/lib/resume/qr-symbol";
import type { CandidateResume } from "@/lib/resume/model";
import ResumeDocument from "./resume-document";
import { useEffect, useMemo, useState } from "react";

interface ProfileData {
  full_name: string;
  phone: string;
  city: string;
  country: string;
  college_name: string;
  degree: string;
  cgpa: string;
  education_details: string;
  internship_experience: string;
  certifications: string;
  preferred_role: string;
  github_url: string;
}
interface ResumeQrFrame {
  format: "topstar.resume.qr";
  version: 1;
  resumeSetId: string;
  index: number;
  total: number;
  encoding: "gzip+base64url";
  sha256: string;
  chunk: string;
}
const emptyProfile: ProfileData = {
  full_name: "", phone: "", city: "", country: "", college_name: "", degree: "", cgpa: "",
  education_details: "", internship_experience: "", certifications: "", preferred_role: "", github_url: "",
};

export default function ResumeQrRenderer() {
  const [profile, setProfile] = useState<ProfileData>(emptyProfile);
  const [email, setEmail] = useState("");
  const [skillCount, setSkillCount] = useState(0);
  const [projectCount, setProjectCount] = useState(0);
  const [includedSkills, setIncludedSkills] = useState<Array<{ name: string; evidence: string }>>([]);
  const [includedProjects, setIncludedProjects] = useState<Array<{ title: string; description: string | null; url: string | null }>>([]);
  const [frames, setFrames] = useState<ResumeQrFrame[]>([]);
  const [resume, setResume] = useState<CandidateResume | null>(null);
  const [acknowledged, setAcknowledged] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    fetch("/api/resume/current", { cache: "no-store" })
      .then(async response => {
        const body = await response.json();
        if (!response.ok) throw new Error(body.error === "unauthenticated" ? "Sign in as a job seeker to build your resume." : body.error ?? "Could not load your profile.");
        if (!active) return;
        setProfile({ ...emptyProfile, ...body.profile });
        setEmail(body.email ?? "");
        setSkillCount(body.skill_count ?? 0);
        setProjectCount(body.project_count ?? 0);
        setIncludedSkills(body.included_skills ?? []);
        setIncludedProjects(body.included_projects ?? []);
      })
      .catch(cause => { if (active) setError(cause instanceof Error ? cause.message : "Could not load your profile."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  const qrImages = useMemo(() => frames.map(frame => {
    const svg = createResumeQrSvg(JSON.stringify(frame));
    return { index: frame.index, total: frame.total, src: `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}` };
  }), [frames]);

  function change(field: keyof ProfileData, value: string) {
    setProfile(previous => ({ ...previous, [field]: value }));
    setFrames([]);
    setResume(null);
    setMessage("");
  }

  async function saveProfile(): Promise<boolean> {
    const response = await fetch("/api/resume/current", {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(profile),
    });
    const body = await response.json();
    if (!response.ok) throw new Error(body.error === "invalid_profile" ? "Please check the profile fields and try again." : body.error ?? "Could not save your profile.");
    return true;
  }

  async function save() {
    setBusy(true); setError(""); setMessage("");
    try { await saveProfile(); setMessage("Profile saved. Your resume will use these details."); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Could not save profile."); }
    finally { setBusy(false); }
  }

  async function generateResume() {
    setBusy(true); setError(""); setMessage("");
    try {
      await saveProfile();
      const response = await fetch("/api/resume/document", { cache: "no-store" });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? "Could not generate resume.");
      setResume(body.resume);
      setMessage("Your resume preview is ready. QR sharing consent is separate.");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not generate resume."); }
    finally { setBusy(false); }
  }

  async function downloadDocx() {
    setBusy(true); setError(""); setMessage("");
    try {
      await saveProfile();
      const response = await fetch("/api/resume/docx", { method: "POST" });
      if (!response.ok) { const body = await response.json().catch(() => ({})); throw new Error(body.error ?? "Could not create DOCX."); }
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url; anchor.download = "topstar_resume.docx"; anchor.click();
      URL.revokeObjectURL(url);
      setMessage("Your ATS-friendly DOCX is ready.");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not create DOCX."); }
    finally { setBusy(false); }
  }

  async function generate() {
    setBusy(true); setError(""); setMessage(""); setFrames([]); setResume(null);
    try {
      await saveProfile();
      const response = await fetch("/api/resume/current", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ acknowledgeFullData: true }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? "Could not generate QR codes.");
      setResume(body.resume);
      setFrames(body.frames);
      setMessage("Your full-data QR set is ready. It was generated locally in your browser.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not generate QR codes.");
    } finally { setBusy(false); }
  }

  const field = (key: keyof ProfileData, label: string, hint?: string) => (
    <label className="block space-y-1 text-sm font-medium" key={key}>
      <span>{label}</span>
      <input value={profile[key]} onChange={event => change(key, event.target.value)}
        className="w-full rounded-lg border px-3 py-2 font-normal" />
      {hint && <span className="block text-xs font-normal text-slate-500">{hint}</span>}
    </label>
  );

  return (
    <main className="mx-auto w-full max-w-5xl space-y-6 px-4 py-8">
      <header className="space-y-2">
        <p className="text-sm font-semibold uppercase tracking-wide text-slate-500">Topstar AI · Resume tools</p>
        <h1 className="text-3xl font-bold">Build your resume QR</h1>
        <p className="max-w-2xl text-sm text-slate-600">Your resume is assembled from the details you entered in your Topstar AI profile, your listed skills and your portfolio projects. No resume upload is needed.</p>
      </header>

      {loading ? <p role="status">Loading your profile…</p> : (
        <>
          {error && <p role="alert" className="rounded-lg border border-red-300 p-3 text-sm text-red-800">{error}</p>}
          {message && <p role="status" className="rounded-lg border border-emerald-300 p-3 text-sm text-emerald-800">{message}</p>}
          <section className="space-y-4 rounded-xl border p-4">
            <div>
              <h2 className="text-xl font-semibold">Your profile details</h2>
              <p className="text-sm text-slate-600">Only resume-relevant fields are used. Your age, gender, street address, account credentials and payment details are never included.</p>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              {field("full_name", "Full name")}
              <label className="block space-y-1 text-sm font-medium"><span>Email address</span><input value={email} readOnly className="w-full rounded-lg border bg-slate-50 px-3 py-2 font-normal" /></label>
              {field("phone", "Phone")}
              {field("city", "City")}
              {field("country", "Country")}
              {field("preferred_role", "Preferred role")}
              {field("college_name", "College / institution")}
              {field("degree", "Degree / qualification")}
              {field("cgpa", "CGPA / grade")}
              {field("github_url", "GitHub / professional link", "Use a complete https:// URL.")}
            </div>
            <label className="block space-y-1 text-sm font-medium"><span>Additional education details</span>
              <textarea rows={3} value={profile.education_details} onChange={event => change("education_details", event.target.value)} className="w-full rounded-lg border p-3 font-normal" />
            </label>
            <label className="block space-y-1 text-sm font-medium"><span>Internship experience</span>
              <textarea rows={3} value={profile.internship_experience} onChange={event => change("internship_experience", event.target.value)} className="w-full rounded-lg border p-3 font-normal" />
            </label>
            <label className="block space-y-1 text-sm font-medium"><span>Certifications</span>
              <textarea rows={3} value={profile.certifications} onChange={event => change("certifications", event.target.value)} className="w-full rounded-lg border p-3 font-normal" placeholder="Enter one certification per line" />
            </label>
            <div className="rounded-lg bg-slate-50 p-3 text-sm text-slate-700">
              **Also included from your profile:** {skillCount} skill record(s) and {projectCount} portfolio project(s). Inferred-only skills are excluded; demonstrated skills are labeled as platform-assessed.
            </div>
            <div className="flex flex-wrap gap-3">
              <button type="button" onClick={save} disabled={busy || !profile.full_name.trim()} className="rounded-lg border px-4 py-2 disabled:opacity-50">Save profile</button>
                <button type="button" onClick={generateResume} disabled={busy || !profile.full_name.trim()} className="rounded-lg bg-slate-900 px-4 py-2 text-white disabled:opacity-50">Generate resume preview</button>
            </div>
          </section>

          <section className="space-y-4 rounded-xl border p-4">
            <div>
              <h2 className="text-xl font-semibold">Review before generating QR</h2>
              <p className="text-sm text-slate-600">The QR stores the resume data itself, not a private URL. Anyone who scans every frame can read the included resume details. Printed or shared QR copies cannot be remotely revoked or updated.</p>
            </div>
            <ul className="list-disc space-y-1 pl-5 text-sm text-slate-700">
              <li>Name and available contact details</li>
              <li>Education details and internship experience you entered</li>
              <li>Certifications, skills and portfolio projects</li>
              <li>Preferred role and professional link, if supplied</li>
            </ul>
            <div className="space-y-3 rounded-lg bg-slate-50 p-3 text-sm">
              <div><h3 className="font-semibold">Skills included</h3>{includedSkills.length ? <ul className="list-disc pl-5">{includedSkills.map((skill, index) => <li key={`${skill.name}-${index}`}>{skill.name} — {skill.evidence === "claimed" ? "candidate-claimed" : "platform-assessed"}</li>)}</ul> : <p className="text-slate-500">No eligible skills currently listed.</p>}</div>
              <div><h3 className="font-semibold">Portfolio projects included</h3>{includedProjects.length ? <ul className="list-disc space-y-1 pl-5">{includedProjects.map((project, index) => <li key={`${project.title}-${index}`}><strong>{project.title}</strong>{project.description ? ` — ${project.description}` : ""}{project.url ? ` (${project.url})` : ""}</li>)}</ul> : <p className="text-slate-500">No portfolio projects currently listed.</p>}</div>
            </div>
            <label className="flex items-start gap-3 rounded-lg border border-amber-300 p-3 text-sm text-amber-950">
              <input type="checkbox" checked={acknowledged} onChange={event => setAcknowledged(event.target.checked)} className="mt-1" />
              <span>I understand this QR contains my full resume data, can be read by anyone who scans it, and may remain accessible in copies I cannot revoke. I have reviewed the information above and consent to generating it.</span>
            </label>
            <button type="button" onClick={generate} disabled={busy || !acknowledged || !profile.full_name.trim()} className="rounded-lg bg-slate-900 px-4 py-2 text-white disabled:opacity-50">
              {busy ? "Working…" : "Save and generate full-data QR"}
            </button>
          </section>
        </>
      )}

      {resume && (
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
            <div><h2 className="text-xl font-semibold">ATS-ready resume</h2><p className="text-sm text-slate-600">One-column, selectable text generated from the same resume data as your QR.</p></div>
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={downloadDocx} disabled={busy} className="rounded-lg border px-4 py-2 disabled:opacity-50">Download DOCX</button>
              <button type="button" onClick={() => window.print()} className="rounded-lg bg-slate-900 px-4 py-2 text-white">Save as PDF</button>
            </div>
          </div>
          <ResumeDocument resume={resume} />
          <p className="text-xs text-slate-500 print:hidden">For PDF, choose “Save as PDF” in your browser print dialog. The print view contains selectable text and no QR graphics.</p>
        </section>
      )}

      {qrImages.length > 0 && (
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 print:hidden">
            <div><h2 className="text-xl font-semibold">Your printable QR set</h2><p className="text-sm text-slate-600">{qrImages.length} symbols · scan every numbered frame</p></div>
            <button type="button" onClick={() => window.print()} className="rounded-lg border px-4 py-2">Print QR set</button>
          </div>
          <p className="hidden text-center text-sm print:block">Topstar AI — Full resume data QR set. Scan every numbered code.</p>
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 print:grid-cols-2">
            {qrImages.map(item => (
              <article key={item.index} className="flex break-inside-avoid flex-col items-center rounded-xl border p-4 print:rounded-none print:border-0">
                <p className="mb-2 text-sm font-semibold">Frame {item.index + 1} of {item.total}</p>
                <img src={item.src} alt={`Resume QR frame ${item.index + 1} of ${item.total}`} width={640} height={640} className="h-auto w-full max-w-64" />
              </article>
            ))}
          </div>
          <p className="rounded-lg border border-amber-300 p-3 text-sm text-amber-900 print:hidden">Privacy reminder: this QR contains full resume data. Share only with a recipient you trust.</p>
          {resume && <details className="rounded-lg border p-3"><summary className="cursor-pointer font-semibold">Review encoded resume details</summary><pre className="mt-3 overflow-x-auto whitespace-pre-wrap break-words text-xs">{JSON.stringify(resume, null, 2)}</pre></details>}
        </section>
      )}
    </main>
  );
}
