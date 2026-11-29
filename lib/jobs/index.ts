import { getStore, UniqueViolation } from "../store";
import { AppError } from "../errors";
import { sha256 } from "../crypto";

export const JOB_SOURCES = ["employer", "api", "feed", "admin", "demo"] as const;

export const dedupeHash = (title: string, company: string, location: string) =>
  sha256([title, company, location].map((x) => x.toLowerCase().replace(/\s+/g, " ").trim()).join("|"));

export type JobInput = {
  title: string; company_name: string; description: string; location: string; skills: string[]; experience: string;
  employment_type: string; salary?: string | null; application_url?: string | null; application_process?: string | null;
  source: (typeof JOB_SOURCES)[number]; employer_id?: string | null; expires_at?: string | null; deadline?: string | null;
};

/** Employer/api/feed jobs start 'pending' until admin approval. Demo jobs are always flagged is_demo. */
export async function createJob(j: JobInput, opts: { autoApprove?: boolean } = {}) {
  if (!j.application_url && !j.application_process) throw new AppError("invalid", "application_url or application_process is required");
  const s = await getStore();
  const hash = dedupeHash(j.title, j.company_name, j.location);
  const isDemo = j.source === "demo";
  let row;
  try {
    row = await s.insert("jobs", {
      title: j.title, company_name: j.company_name, description: j.description, location: j.location, experience: j.experience,
      employment_type: j.employment_type, salary: j.salary ?? null, application_url: j.application_url ?? null,
      application_process: j.application_process ?? null, source: j.source, employer_id: j.employer_id ?? null,
      expires_at: j.expires_at ?? null, deadline: j.deadline ?? null, dedupe_hash: hash, is_demo: isDemo,
      status: opts.autoApprove ? "approved" : "pending", last_verified_at: opts.autoApprove ? new Date().toISOString() : null,
    });
  } catch (e) {
    if (e instanceof UniqueViolation) throw new AppError("conflict", "Duplicate job listing detected");
    throw e;
  }
  for (const name of j.skills) {
    const slug = name.toLowerCase().trim();
    let [sk] = await s.select("skills", { slug });
    if (!sk) sk = await s.insert("skills", { slug, name: name.trim() });
    await s.insert("job_skills", { job_id: row.id, skill_id: sk.id, skill: sk.name });
  }
  return row;
}

export async function jobSkills(jobId: string): Promise<string[]> {
  const s = await getStore();
  return (await s.select("job_skills", { job_id: jobId })).map((r) => r.skill as string);
}

export async function publicJob(row: any) {
  return {
    job_id: row.id, title: row.title, company: row.company_name, location: row.location, salary: row.salary ?? null,
    experience: row.experience, employment_type: row.employment_type, skills: await jobSkills(row.id),
    description: row.description, source: row.source, is_demo: !!row.is_demo, demo_label: row.is_demo ? "DEMO LISTING - not a real vacancy" : undefined,
    last_verified_at: row.last_verified_at, deadline: row.deadline ?? null,
    application_url: row.application_url ?? null, application_process: row.application_process ?? null,
  };
}

const live = (r: any) => r.status === "approved" && (!r.expires_at || new Date(r.expires_at) > new Date());

export async function searchJobs(q: { query?: string; location?: string; skill?: string; include_demo?: boolean; limit?: number }) {
  const s = await getStore();
  const rows = (await s.select("jobs")).filter(live).filter((r) => q.include_demo !== false || !r.is_demo);
  const terms = (q.query ?? "").toLowerCase().split(/\W+/).filter((t) => t.length > 2);
  const out = [];
  for (const r of rows) {
    if (q.location && !r.location.toLowerCase().includes(q.location.toLowerCase())) continue;
    const skills = await jobSkills(r.id);
    if (q.skill && !skills.some((k) => k.toLowerCase() === q.skill!.toLowerCase())) continue;
    const hay = `${r.title} ${r.description} ${skills.join(" ")}`.toLowerCase();
    const hits = terms.filter((t) => hay.includes(t)).length;
    if (terms.length && !hits) continue;
    out.push({ r, hits });
  }
  out.sort((a, b) => b.hits - a.hits);
  return Promise.all(out.slice(0, q.limit ?? 10).map((x) => publicJob(x.r)));
}

export async function getJob(id: string, opts: { allowUnapproved?: boolean } = {}) {
  const s = await getStore();
  const [r] = await s.select("jobs", { id });
  if (!r || (!opts.allowUnapproved && !live(r))) throw new AppError("not_found", "Job not found");
  return r;
}

export async function matchJobs(candidateId: string, limit = 10) {
  const s = await getStore();
  const mine = new Map((await s.select("candidate_skills", { candidate_id: candidateId })).map((k) => [String(k.skill).toLowerCase(), k.level]));
  const rows = (await s.select("jobs")).filter(live);
  const res = [];
  for (const r of rows) {
    const skills = await jobSkills(r.id);
    const have = skills.filter((k) => mine.has(k.toLowerCase()));
    const demonstrated = have.filter((k) => ["demonstrated", "independently_assessed"].includes(mine.get(k.toLowerCase())));
    const fit = skills.length ? Math.round((have.length / skills.length) * 100) : 0;
    res.push({ job: await publicJob(r), fit_percent: fit, matching_skills: have, demonstrated_skills: demonstrated, missing_skills: skills.filter((k) => !mine.has(k.toLowerCase())) });
  }
  return res.sort((a, b) => b.fit_percent - a.fit_percent).slice(0, limit);
}
