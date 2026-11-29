import { describe, expect, it, beforeAll } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const dir = join(__dirname, "..", "database");
let db: PGlite;

// Minimal stand-in for Supabase's auth schema/roles so the real migrations run unchanged.
const SUPABASE_STUB = `
create schema auth;
create table auth.users (id uuid primary key);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
create role anon nologin; create role authenticated nologin;
grant usage on schema public, auth to anon, authenticated;
grant execute on function auth.uid() to anon, authenticated;
`;
const U = { cand: "11111111-1111-1111-1111-111111111111", cand2: "22222222-2222-2222-2222-222222222222", emp: "33333333-3333-3333-3333-333333333333", emp2: "44444444-4444-4444-4444-444444444444" };

async function as(user: string | null, sql: string, params: any[] = []) {
  await db.exec(`reset role; select set_config('request.jwt.claim.sub', '${user ?? ""}', false); set role ${user ? "authenticated" : "anon"};`);
  try { return await db.query(sql, params); } finally { await db.exec("reset role"); }
}
const denied = async (user: string | null, sql: string) => { let err: any; try { await as(user, sql); } catch (e) { err = e; } return err; };

beforeAll(async () => {
  db = new PGlite();
  await db.exec(SUPABASE_STUB);
  await db.exec(readFileSync(join(dir, "migrations", "0001_schema.sql"), "utf8"));
  await db.exec(readFileSync(join(dir, "migrations", "0002_rls.sql"), "utf8"));
  await db.exec(readFileSync(join(dir, "seed.sql"), "utf8"));
  for (const id of Object.values(U)) await db.exec(`insert into auth.users(id) values ('${id}'); insert into profiles(id,email,full_name) values ('${id}','${id.slice(0, 4)}@x.com','Name ${id.slice(0, 4)}');`);
  await db.exec(`
    insert into user_roles(user_id, role) values ('${U.cand}','fresher'),('${U.cand2}','fresher'),('${U.emp}','employer'),('${U.emp2}','employer');
    insert into candidate_profiles(user_id, phone, city, resume_path) values ('${U.cand}','+91-900','Chennai','r.pdf'),('${U.cand2}','+91-111','Pune','r2.pdf');
    insert into candidate_visibility_settings(candidate_id, pseudonym, level, policy_version) values ('${U.cand}','EC-10000001','discoverable','v1'),('${U.cand2}','EC-10000002','private','v1');
    insert into employer_profiles(id, user_id, display_name) values ('aaaaaaaa-0000-0000-0000-000000000001','${U.emp}','E1'),('aaaaaaaa-0000-0000-0000-000000000002','${U.emp2}','E2');
    insert into employer_subscriptions(employer_id, status, price_usd, paid_through) values
      ('aaaaaaaa-0000-0000-0000-000000000001','active',299, now() + interval '10 days'),
      ('aaaaaaaa-0000-0000-0000-000000000002','active',299, now() + interval '10 days');
  `);
});

describe("migrations", () => {
  it("apply cleanly; seed is idempotent and matches default pricing", async () => {
    await db.exec(readFileSync(join(dir, "seed.sql"), "utf8"));
    const p = await db.query<any>("select kind, amount_usd::float as a, interval from pricing_plans order by kind");
    expect(p.rows).toEqual([{ kind: "employer", a: 299, interval: "monthly" }, { kind: "fresher", a: 10, interval: "one_time" }]);
    const l = await db.query<any>("select count(*)::int c from languages");
    expect(l.rows[0].c).toBe(6);
  });

  it("every public table has RLS enabled", async () => {
    const r = await db.query<any>("select tablename from pg_tables where schemaname='public' and not rowsecurity");
    expect(r.rows).toEqual([]);
  });

  it("all spec-required tables exist", async () => {
    const need = "profiles user_roles candidate_profiles employer_profiles companies jobs job_skills skills saved_jobs job_applications candidate_skills candidate_portfolios courses course_modules lessons quizzes quiz_questions assignments assignment_submissions assignment_evaluations learning_paths learning_progress learning_path_scores score_evidence score_disputes github_connections github_repositories github_selected_projects github_evidence candidate_visibility_settings candidate_share_requests candidate_share_consents candidate_data_access_logs candidate_data_exports candidate_consent_revocations candidate_employer_blocks payments payment_events payment_refunds employer_subscriptions pricing_plans payment_onboarding_sessions account_entitlements oauth_authorization_sessions oauth_clients user_consents platform_settings languages notifications audit_logs".split(" ");
    const r = await db.query<any>("select tablename from pg_tables where schemaname='public'");
    const have = new Set(r.rows.map((x) => x.tablename));
    expect(need.filter((t) => !have.has(t))).toEqual([]);
  });
});

describe("constraints", () => {
  it("rejects bad enum values, duplicate pseudonyms, non-USD, duplicate webhook events, demo mislabel, jobs without an application route", async () => {
    const bad = async (sql: string) => { try { await db.exec(sql); return null; } catch (e: any) { return e.message as string; } };
    expect(await bad(`insert into user_roles(user_id, role) values ('${U.cand}','superuser')`)).toMatch(/check/i);
    expect(await bad(`insert into candidate_visibility_settings(candidate_id, pseudonym, level, policy_version) values ('${U.emp}','EC-10000001','private','v')`)).toMatch(/unique|duplicate/i);
    expect(await bad(`insert into candidate_visibility_settings(candidate_id, pseudonym, level, policy_version) values ('${U.emp}','not-a-pseudonym','private','v')`)).toMatch(/check/i);
    expect(await bad(`insert into payments(user_id, kind, provider_txn_id, amount_usd, currency) values ('${U.cand}','fresher','t1',10,'INR')`)).toMatch(/check/i);
    await db.exec(`insert into payment_events(provider, provider_event_id) values ('payu','e1')`);
    expect(await bad(`insert into payment_events(provider, provider_event_id) values ('payu','e1')`)).toMatch(/unique|duplicate/i);
    expect(await bad(`insert into jobs(title,company_name,description,location,experience,employment_type,source,is_demo,dedupe_hash,application_process) values ('t','c','d','l','0','FT','demo',false,'h1','p')`)).toMatch(/check/i);
    expect(await bad(`insert into jobs(title,company_name,description,location,experience,employment_type,source,dedupe_hash) values ('t','c','d','l','0','FT','admin','h2')`)).toMatch(/check/i);
    expect(await bad(`insert into pricing_plans(kind, amount_usd, interval) values ('fresher', 5, 'monthly')`)).toMatch(/check/i);
    expect(await bad(`insert into candidate_share_requests(candidate_id, employer_id, requested_fields, reason, purpose, policy_version, expires_at) values ('${U.cand}','aaaaaaaa-0000-0000-0000-000000000001','{}','r','p','v', now())`)).toMatch(/check/i);
  });
});

describe("RLS", () => {
  it("candidates see only their own profile row; anon sees nothing", async () => {
    expect((await as(U.cand, "select user_id from candidate_profiles")).rows).toHaveLength(1);
    expect(await denied(null, "select * from candidate_profiles")).toBeTruthy();
  });

  it("employers cannot read candidate tables directly, nor job applications, nor consent logs", async () => {
    for (const t of ["candidate_profiles", "candidate_skills", "candidate_data_access_logs", "github_evidence", "candidate_share_consents", "learning_path_scores", "job_applications", "candidate_visibility_settings"]) {
      const r = await denied(U.emp, `select * from ${t}`).then(async (e) => e ?? ((await as(U.emp, `select count(*)::int c from ${t}`)).rows[0] as any).c);
      expect(r === 0 || r instanceof Error, t).toBe(true);
    }
  });

  it("employer discovery function returns only discoverable pseudonyms, with no identity", async () => {
    const r = await as(U.emp, "select * from employer_discoverable_candidates()");
    expect(r.rows).toEqual([{ candidate_id: "EC-10000001", preferred_role: null }]);
  });

  it("employer without an active subscription cannot use the discovery function", async () => {
    await db.exec(`insert into auth.users(id) values ('55555555-5555-5555-5555-555555555555'); insert into profiles(id,email) values ('55555555-5555-5555-5555-555555555555','e3@x.com');
      insert into employer_profiles(user_id, display_name) values ('55555555-5555-5555-5555-555555555555','E3');`);
    expect((await as("55555555-5555-5555-5555-555555555555", "select * from employer_discoverable_candidates()")).rows).toEqual([]);
  });

  it("shared profile: denied (and logged) without consent; only approved fields with consent; other employer still denied; revoke blocks", async () => {
    expect(((await as(U.emp, "select employer_shared_profile('EC-10000001') as p")).rows[0] as any).p).toEqual({ error: "forbidden" });
    expect((await db.query<any>("select allowed from candidate_data_access_logs where candidate_id = $1", [U.cand])).rows).toEqual([{ allowed: false }]);

    // candidate creates request (service role) then approves just one field via RLS-governed insert
    await db.exec(`insert into candidate_share_requests(id, candidate_id, employer_id, requested_fields, reason, purpose, policy_version, expires_at)
      values ('bbbbbbbb-0000-0000-0000-000000000001','${U.cand}','aaaaaaaa-0000-0000-0000-000000000001','{full_name,email,phone}','r','p','v', now() + interval '5 days')`);
    // approving a field that was never requested is blocked by RLS
    expect(await denied(U.cand, `insert into candidate_share_consents(request_id,candidate_id,employer_id,purpose,approved_fields,policy_version,approved_at)
      values ('bbbbbbbb-0000-0000-0000-000000000001','${U.cand}','aaaaaaaa-0000-0000-0000-000000000001','p','{resume}','v', now())`)).toBeTruthy();
    // approving for a different employer than the request is blocked
    expect(await denied(U.cand, `insert into candidate_share_consents(request_id,candidate_id,employer_id,purpose,approved_fields,policy_version,approved_at)
      values ('bbbbbbbb-0000-0000-0000-000000000001','${U.cand}','aaaaaaaa-0000-0000-0000-000000000002','p','{email}','v', now())`)).toBeTruthy();
    await as(U.cand, `insert into candidate_share_consents(request_id,candidate_id,employer_id,purpose,approved_fields,policy_version,approved_at,expires_at)
      values ('bbbbbbbb-0000-0000-0000-000000000001','${U.cand}','aaaaaaaa-0000-0000-0000-000000000001','p','{email}','v', now(), now() + interval '5 days')`);

    const ok: any = (await as(U.emp, "select employer_shared_profile('EC-10000001') as p")).rows[0];
    expect(Object.keys(ok.p).sort()).toEqual(["candidate_id", "email"]);
    expect(ok.p.phone).toBeUndefined();
    expect(((await as(U.emp2, "select employer_shared_profile('EC-10000001') as p")).rows[0] as any).p).toEqual({ error: "forbidden" }); // employer B

    await as(U.cand, "update candidate_share_consents set status='revoked', revoked_at=now() where candidate_id = auth.uid()");
    expect(((await as(U.emp, "select employer_shared_profile('EC-10000001') as p")).rows[0] as any).p).toEqual({ error: "forbidden" });
    const logs = (await db.query<any>("select allowed, fields from candidate_data_access_logs where candidate_id=$1 order by created_at", [U.cand])).rows;
    expect(logs.some((l) => l.allowed === true && l.fields.join() === "email")).toBe(true);
  });

  it("candidates cannot grant themselves protected columns: github token, quiz answers, suspension, verification", async () => {
    await db.exec(`insert into github_connections(user_id, status, token_enc) values ('${U.cand}','connected','CIPHERTEXT')`);
    expect(await denied(U.cand, "select token_enc from github_connections")).toBeTruthy();
    expect((await as(U.cand, "select github_login from github_connections")).rows).toHaveLength(1);
    expect(await denied(U.cand, "select answer_index from quiz_questions")).toBeTruthy();
    expect(await denied(U.cand, `update profiles set suspended=false where id='${U.cand}'`)).toBeTruthy();
    expect(await denied(U.cand, `update profiles set full_name='New' where id='${U.cand}'`)).toBeUndefined();
    expect(await denied(U.emp, "update companies set verified = true")).toBeTruthy();
    expect(await denied(U.cand, "insert into user_roles(user_id, role) values (auth.uid(), 'admin')")).toBeTruthy();
    expect(await denied(U.cand, "select checkout_token_hash from payments")).toBeTruthy();
  });

  it("normal users cannot touch webhook events, refunds, tokens, audit logs, settings, or approve their own jobs/entitlements", async () => {
    for (const sql of ["select * from payment_events", "insert into payment_events(provider, provider_event_id) values ('payu','x')", "select * from payment_refunds", "select * from oauth_tokens", "select * from audit_logs", "select * from platform_settings", "insert into account_entitlements(user_id, kind, status) values (auth.uid(),'fresher_lifetime','active')", "update pricing_plans set amount_usd = 1"]) {
      const e = await denied(U.cand, sql);
      expect(e, sql).toBeTruthy();
    }
    await db.exec(`insert into jobs(id,employer_id,title,company_name,description,location,experience,employment_type,source,dedupe_hash,application_process,status)
      values ('cccccccc-0000-0000-0000-000000000001','aaaaaaaa-0000-0000-0000-000000000001','t','c','d','l','0','FT','employer','hx','p','pending')`);
    expect(await denied(U.emp, "update jobs set status='approved' where id='cccccccc-0000-0000-0000-000000000001'")).toBeTruthy();
    expect(await denied(U.emp, "update jobs set status='closed' where id='cccccccc-0000-0000-0000-000000000001'")).toBeUndefined();
    expect(await denied(U.emp2, "update jobs set status='closed' where id='cccccccc-0000-0000-0000-000000000001'")).toBeUndefined();
    expect((await db.query<any>("select status from jobs where id='cccccccc-0000-0000-0000-000000000001'")).rows[0].status).toBe("closed");
  });
});
