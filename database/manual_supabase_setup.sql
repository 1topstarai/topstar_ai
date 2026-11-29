-- Topstar AI — consolidated Supabase bootstrap SQL
-- Generated from the canonical schema, RLS, seed, and migrations below.
--
-- IMPORTANT:
-- 1. Intended ONLY for a brand-new / empty Supabase project.
-- 2. Do NOT run this on an existing project; use the individual migrations
--    through your normal migration process instead.
-- 3. Review the complete file and take a database backup before execution.
-- 4. Run in the Supabase SQL Editor with the required project-owner privileges.
-- 5. This does not deploy application code, configure PayU credentials, or
--    enable live payments. PayU remains test-mode until separately validated.
-- 6. No production database has been modified by generating this file.
--
-- Migration order:
--   0001_schema.sql
--   0002_rls.sql
--   0003_fresher_profile_fields.sql
--   seed.sql
--   0004_inr_manual_renewal.sql
--   0005_promo_banner.sql
--   0006_oauth_atomic_lifecycle.sql
--   0007_consent_request_scope.sql
--   0008_payu_atomic_webhook.sql
--

-- ============================================================================
-- SOURCE: database/migrations/0001_schema.sql
-- ============================================================================

-- EVERYTHING CAREERS schema. Requires Supabase (auth.users). UUID PKs, FKs, constraints, indexes.

create or replace function set_updated_at() returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end $$;

-- ===== Identity =====
create table profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text, full_name text, suspended boolean not null default false,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table user_roles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references profiles(id) on delete cascade,
  role text not null check (role in ('fresher','employer','admin')),
  created_at timestamptz not null default now(), unique (user_id, role)
);
create table candidate_profiles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references profiles(id) on delete cascade,
  phone text, age integer check (age between 16 and 100), gender text,
  country text, city text, address_detail text, college_name text, degree text, cgpa text,
  internship_experience text, certifications text,
  education_category text, education_details text, resume_path text,
  github_url text, preferred_role text, availability text,
  language text not null default 'en' check (language in ('en','ta','hi','te','kn','ml')),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table companies (
  id uuid primary key default gen_random_uuid(),
  name text not null, website text, registration_number text,
  verified boolean not null default false, verification_status text not null default 'unsubmitted',
  verified_by uuid references profiles(id), verified_at timestamptz,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table employer_profiles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references profiles(id) on delete cascade,
  company_id uuid references companies(id), display_name text not null, email text,
  suspended boolean not null default false,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);

-- ===== Jobs =====
create table skills (
  id uuid primary key default gen_random_uuid(), slug text not null unique, name text not null, category text,
  created_at timestamptz not null default now()
);
create table job_categories (id uuid primary key default gen_random_uuid(), name text not null unique, created_at timestamptz not null default now());
create table jobs (
  id uuid primary key default gen_random_uuid(),
  employer_id uuid references employer_profiles(id) on delete set null,
  title text not null, company_name text not null, description text not null, location text not null,
  experience text not null, employment_type text not null, salary text,
  application_url text, application_process text,
  source text not null check (source in ('employer','api','feed','admin','demo')),
  is_demo boolean not null default false,
  status text not null default 'pending' check (status in ('pending','approved','rejected','closed')),
  dedupe_hash text not null unique, reject_reason text,
  last_verified_at timestamptz, expires_at timestamptz, deadline timestamptz,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  check (application_url is not null or application_process is not null),
  check (is_demo = (source = 'demo'))
);
create index jobs_status_idx on jobs(status, created_at desc);
create index jobs_employer_idx on jobs(employer_id);
create table job_skills (
  id uuid primary key default gen_random_uuid(),
  job_id uuid not null references jobs(id) on delete cascade, skill_id uuid not null references skills(id), skill text not null,
  unique (job_id, skill_id)
);
create index job_skills_job_idx on job_skills(job_id);
create table saved_jobs (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references profiles(id) on delete cascade,
  job_id uuid not null references jobs(id) on delete cascade, created_at timestamptz not null default now(), unique (user_id, job_id)
);
create table job_applications (
  id uuid primary key default gen_random_uuid(),
  job_id uuid not null references jobs(id) on delete cascade, candidate_id uuid not null references profiles(id) on delete cascade,
  note text, status text not null default 'submitted' check (status in ('submitted','external','under_review','shortlisted','rejected','interview','offered')),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(), unique (job_id, candidate_id)
);
create index job_applications_candidate_idx on job_applications(candidate_id);
create table shortlists (
  id uuid primary key default gen_random_uuid(), employer_id uuid not null references employer_profiles(id) on delete cascade,
  candidate_id uuid not null references profiles(id) on delete cascade, job_id uuid not null references jobs(id) on delete cascade,
  created_at timestamptz not null default now(), unique (employer_id, candidate_id, job_id)
);

-- ===== Learning =====
create table candidate_skills (
  id uuid primary key default gen_random_uuid(), candidate_id uuid not null references profiles(id) on delete cascade,
  skill text not null, level text not null check (level in ('claimed','inferred','demonstrated','independently_assessed')), score int check (score between 0 and 100),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index candidate_skills_candidate_idx on candidate_skills(candidate_id);
create table candidate_portfolios (
  id uuid primary key default gen_random_uuid(), candidate_id uuid not null references profiles(id) on delete cascade,
  title text not null, summary text, url text, public boolean not null default false, created_at timestamptz not null default now()
);
create table courses (
  id uuid primary key default gen_random_uuid(), title text not null, job_id uuid references jobs(id) on delete set null,
  status text not null default 'draft' check (status in ('draft','generated','published','archived')),
  generated_by text not null default 'admin', language text not null default 'en', review_note text, reviewed_by uuid references profiles(id),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table course_modules (
  id uuid primary key default gen_random_uuid(), course_id uuid not null references courses(id) on delete cascade, title text not null, skill text, position int not null default 0,
  created_at timestamptz not null default now()
);
create table lessons (
  id uuid primary key default gen_random_uuid(), module_id uuid not null references course_modules(id) on delete cascade,
  course_id uuid not null references courses(id) on delete cascade, title text not null, skill text, content jsonb not null, minutes int not null default 30, position int not null default 0,
  created_at timestamptz not null default now()
);
create table quizzes (id uuid primary key default gen_random_uuid(), lesson_id uuid references lessons(id) on delete cascade, skill text not null, created_at timestamptz not null default now());
create table quiz_questions (
  id uuid primary key default gen_random_uuid(), quiz_id uuid not null references quizzes(id) on delete cascade, prompt text not null, options jsonb not null, answer_index int not null,
  created_at timestamptz not null default now()
);
create table quiz_attempts (
  id uuid primary key default gen_random_uuid(), candidate_id uuid not null references profiles(id) on delete cascade, quiz_id uuid not null references quizzes(id) on delete cascade,
  skill text not null, score int not null check (score between 0 and 100), created_at timestamptz not null default now()
);
create table assignments (
  id uuid primary key default gen_random_uuid(), lesson_id uuid references lessons(id) on delete cascade, course_id uuid not null references courses(id) on delete cascade,
  skill text not null, title text not null, prompt text not null, rubric jsonb not null, rubric_reviewed boolean not null default false, created_at timestamptz not null default now()
);
create table assignment_submissions (
  id uuid primary key default gen_random_uuid(), assignment_id uuid not null references assignments(id) on delete cascade,
  candidate_id uuid not null references profiles(id) on delete cascade, content text not null, status text not null default 'submitted',
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table assignment_evaluations (
  id uuid primary key default gen_random_uuid(), submission_id uuid not null references assignment_submissions(id) on delete cascade,
  candidate_id uuid not null references profiles(id) on delete cascade, assignment_id uuid not null references assignments(id) on delete cascade,
  skill text not null, score int not null check (score between 0 and 100), detail jsonb, evaluator text not null, rubric_reviewed boolean not null default false,
  admin_reviewed boolean not null default false, review_note text, feedback text, created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table learning_paths (
  id uuid primary key default gen_random_uuid(), candidate_id uuid not null references profiles(id) on delete cascade,
  job_id uuid not null references jobs(id) on delete cascade, course_id uuid not null references courses(id) on delete cascade,
  gaps jsonb not null, required_skills jsonb not null, est_minutes int not null default 0, created_at timestamptz not null default now(), unique (candidate_id, job_id)
);
create table learning_progress (
  id uuid primary key default gen_random_uuid(), candidate_id uuid not null references profiles(id) on delete cascade,
  lesson_id uuid not null references lessons(id) on delete cascade, course_id uuid not null references courses(id) on delete cascade,
  status text not null default 'completed', created_at timestamptz not null default now(), unique (candidate_id, lesson_id)
);
create table learning_path_scores (
  id uuid primary key default gen_random_uuid(), candidate_id uuid not null references profiles(id) on delete cascade,
  overall int not null check (overall between 0 and 100), confidence text not null, model_version text not null,
  skill_scores jsonb not null default '{}', sources_included jsonb not null default '[]', components jsonb, weights jsonb,
  evidence_count int not null default 0, hidden boolean not null default false, created_at timestamptz not null default now()
);
create index lps_candidate_idx on learning_path_scores(candidate_id, created_at desc);
create table score_evidence (
  id uuid primary key default gen_random_uuid(), score_id uuid not null references learning_path_scores(id) on delete cascade,
  kind text not null check (kind in ('assignment','assessment','project')), ref_id uuid, skill text, value int, created_at timestamptz not null default now()
);
create table score_disputes (
  id uuid primary key default gen_random_uuid(), score_id uuid not null references learning_path_scores(id) on delete cascade,
  candidate_id uuid not null references profiles(id) on delete cascade, reason text not null,
  status text not null default 'open' check (status in ('open','upheld','rejected')), resolution_note text, resolved_by uuid references profiles(id),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);

-- ===== GitHub =====
create table github_connections (
  id uuid primary key default gen_random_uuid(), user_id uuid not null unique references profiles(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending','connected')), github_login text, github_user_id text,
  token_enc text,           -- AES-256-GCM ciphertext; never returned to clients
  private_access boolean not null default false, pending_state_hash text, connected_at timestamptz,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table github_repositories (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references profiles(id) on delete cascade,
  repo_id text not null, full_name text not null, is_private boolean not null, description text, language text,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(), unique (user_id, repo_id)
);
create table github_selected_projects (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references profiles(id) on delete cascade,
  repo_id text not null, excluded boolean not null default false, share_with_employers boolean not null default false,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(), unique (user_id, repo_id)
);
create table github_evidence (
  id uuid primary key default gen_random_uuid(), candidate_id uuid not null references profiles(id) on delete cascade,
  repo_id text not null, title text not null, skills jsonb not null default '[]', indicators jsonb, quality_score int check (quality_score between 0 and 100),
  status text not null default 'reviewed', approved boolean not null default false, is_private boolean not null default false, dispute_note text,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(), unique (candidate_id, repo_id)
);

-- ===== Privacy / consent =====
create table candidate_visibility_settings (
  id uuid primary key default gen_random_uuid(), candidate_id uuid not null unique references profiles(id) on delete cascade,
  pseudonym text not null unique check (pseudonym ~ '^EC-[0-9]{8}$'),
  level text not null default 'private' check (level in ('private','discoverable')),
  show_location boolean not null default false, show_education_category boolean not null default false, show_score boolean not null default false,
  show_github_evidence boolean not null default false, show_availability boolean not null default false, preferred_role text,
  policy_version text not null, created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index cvs_discoverable_idx on candidate_visibility_settings(level) where level = 'discoverable';
create table candidate_share_requests (
  id uuid primary key default gen_random_uuid(), candidate_id uuid not null references profiles(id) on delete cascade,
  employer_id uuid not null references employer_profiles(id) on delete cascade, job_id uuid references jobs(id) on delete set null,
  requested_fields text[] not null check (cardinality(requested_fields) > 0), reason text not null, purpose text not null,
  status text not null default 'pending' check (status in ('pending','approved','rejected','revoked','expired')),
  policy_version text not null, expires_at timestamptz not null, created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index csr_candidate_idx on candidate_share_requests(candidate_id, status);
create table candidate_share_consents (
  id uuid primary key default gen_random_uuid(), request_id uuid not null unique references candidate_share_requests(id) on delete cascade,
  candidate_id uuid not null references profiles(id) on delete cascade, employer_id uuid not null references employer_profiles(id) on delete cascade,
  job_id uuid references jobs(id) on delete set null, purpose text not null, approved_fields text[] not null check (cardinality(approved_fields) > 0),
  status text not null default 'active' check (status in ('active','revoked','expired')), policy_version text not null,
  approved_at timestamptz not null, expires_at timestamptz, revoked_at timestamptz,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index csc_lookup_idx on candidate_share_consents(candidate_id, employer_id, status);
create table candidate_data_access_logs (
  id uuid primary key default gen_random_uuid(), candidate_id uuid not null references profiles(id) on delete cascade,
  employer_id uuid references employer_profiles(id) on delete set null, access_kind text not null, fields text[] not null default '{}',
  allowed boolean not null, reason text, created_at timestamptz not null default now()
);
create index cdal_candidate_idx on candidate_data_access_logs(candidate_id, created_at desc);
create table candidate_data_exports (
  id uuid primary key default gen_random_uuid(), candidate_id uuid not null references profiles(id) on delete cascade,
  kind text not null default 'export' check (kind in ('export','deletion')), status text not null default 'requested', created_at timestamptz not null default now(), completed_at timestamptz
);
create table candidate_consent_revocations (
  id uuid primary key default gen_random_uuid(), consent_id uuid not null references candidate_share_consents(id) on delete cascade,
  candidate_id uuid not null references profiles(id) on delete cascade, employer_id uuid not null references employer_profiles(id) on delete cascade,
  reason text, revoked_at timestamptz not null default now(), created_at timestamptz not null default now()
);
create table candidate_employer_blocks (
  id uuid primary key default gen_random_uuid(), candidate_id uuid not null references profiles(id) on delete cascade,
  employer_id uuid not null references employer_profiles(id) on delete cascade, created_at timestamptz not null default now(), unique (candidate_id, employer_id)
);

-- ===== Payments =====
create table pricing_plans (
  id uuid primary key default gen_random_uuid(), kind text not null check (kind in ('fresher','employer')),
  amount_usd numeric(10,2) not null check (amount_usd > 0), interval text not null check (interval in ('one_time','monthly')),
  active boolean not null default true, created_at timestamptz not null default now(),
  check ((kind = 'fresher' and interval = 'one_time') or (kind = 'employer' and interval = 'monthly'))
);
create unique index pricing_one_active on pricing_plans(kind) where active;
create table employer_subscriptions (
  id uuid primary key default gen_random_uuid(), employer_id uuid not null references employer_profiles(id) on delete cascade,
  plan_id uuid references pricing_plans(id), price_usd numeric(10,2) not null,   -- price snapshot: never changes silently
  interval text not null default 'monthly',
  status text not null default 'pending' check (status in ('pending','active','past_due','cancelled','expired')),
  paid_through timestamptz, mandate_id text, failed_attempts int not null default 0, last_payment_id uuid, cancelled_at timestamptz,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index emp_sub_employer_idx on employer_subscriptions(employer_id);
create table payments (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references profiles(id),
  kind text not null check (kind in ('fresher','employer')), provider text not null default 'payu', provider_txn_id text not null, provider_payment_id text,
  amount_usd numeric(10,2) not null, currency text not null default 'USD' check (currency = 'USD'),
  status text not null default 'pending' check (status in ('pending','succeeded','failed','refunded')),
  subscription_id uuid references employer_subscriptions(id), plan_id uuid references pricing_plans(id),
  checkout_token_hash text, checkout_expires_at timestamptz, payer_email text, payer_name text, paid_at timestamptz,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(), unique (provider, provider_txn_id)
);
create index payments_user_idx on payments(user_id, created_at desc);
create table payment_events (
  id uuid primary key default gen_random_uuid(), provider text not null, provider_event_id text not null, txnid text, status text, payload jsonb,
  created_at timestamptz not null default now(), unique (provider, provider_event_id)   -- duplicate webhook prevention
);
create table payment_refunds (
  id uuid primary key default gen_random_uuid(), payment_id uuid not null references payments(id), amount_usd numeric(10,2) not null check (amount_usd > 0),
  provider_refund_id text, status text not null, actor_id uuid references profiles(id), created_at timestamptz not null default now()
);
create table payment_onboarding_sessions (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references profiles(id) on delete cascade, kind text not null, status text not null default 'started',
  created_at timestamptz not null default now()
);
create table account_entitlements (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references profiles(id) on delete cascade,
  kind text not null check (kind in ('fresher_lifetime')), status text not null check (status in ('active','revoked')), payment_id uuid references payments(id),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(), unique (user_id, kind)
);

-- ===== OAuth =====
create table oauth_clients (
  id uuid primary key default gen_random_uuid(), client_id text not null unique, client_name text, redirect_uris text[] not null, created_at timestamptz not null default now()
);
create table oauth_authorization_sessions (
  id uuid primary key default gen_random_uuid(), code_hash text not null unique, user_id uuid not null references profiles(id) on delete cascade,
  client_id text not null, redirect_uri text not null, code_challenge text not null, scopes text[] not null, resource text not null,
  expires_at timestamptz not null, used boolean not null default false, created_at timestamptz not null default now()
);
create table oauth_tokens (
  id uuid primary key default gen_random_uuid(), jti text not null unique, user_id uuid not null references profiles(id) on delete cascade, client_id text not null,
  family_id uuid not null, refresh_hash text not null unique, scopes text[] not null, resource text not null, revoked boolean not null default false,
  refresh_used boolean not null default false, refresh_expires_at timestamptz not null, created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index oauth_tokens_user_idx on oauth_tokens(user_id);
create table user_consents (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references profiles(id) on delete cascade, client_id text not null, scopes text[] not null,
  created_at timestamptz not null default now()
);

-- ===== Administration =====
create table platform_settings (
  id uuid primary key default gen_random_uuid(), key text not null unique, value jsonb not null, created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table languages (code text primary key, name text not null, enabled boolean not null default true, created_at timestamptz not null default now());
create table notifications (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references profiles(id) on delete cascade, kind text not null, payload jsonb, read boolean not null default false,
  created_at timestamptz not null default now()
);
create table audit_logs (
  id uuid primary key default gen_random_uuid(), actor_id uuid, action text not null, target text, meta jsonb, created_at timestamptz not null default now()
);
create index audit_logs_idx on audit_logs(created_at desc);

-- updated_at triggers
do $$ declare t text; begin
  for t in select table_name from information_schema.columns where table_schema = 'public' and column_name = 'updated_at' loop
    execute format('create trigger %I_upd before update on %I for each row execute function set_updated_at()', t, t);
  end loop;
end $$;


-- ============================================================================
-- SOURCE: database/migrations/0002_rls.sql
-- ============================================================================

-- Row Level Security. The application's server uses the Supabase secret key (bypasses RLS) and ALSO enforces
-- authorization in the service layer; these policies protect direct PostgREST/client access.

-- 1. Deny by default for client roles.
revoke all on all tables in schema public from anon, authenticated;
revoke all on all functions in schema public from anon, authenticated, public;

do $$ declare t text; begin
  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute format('alter table %I enable row level security', t);
  end loop;
end $$;

create or replace function is_employer_owner(eid uuid) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from employer_profiles where id = eid and user_id = auth.uid());
$$;

-- 2. Table grants (RLS still filters rows). Sensitive columns are narrowed below.
grant select on profiles, user_roles, languages, skills, job_skills, job_categories, pricing_plans, jobs to authenticated;
grant select, insert, update, delete on candidate_profiles, saved_jobs, candidate_portfolios, candidate_skills to authenticated;
grant select on job_applications, learning_paths, learning_progress, learning_path_scores, score_evidence, assignment_evaluations, quiz_attempts,
  account_entitlements, notifications, candidate_data_access_logs, candidate_consent_revocations,
  github_repositories, github_evidence, github_selected_projects, candidate_visibility_settings, candidate_share_requests, candidate_share_consents,
  employer_profiles, companies, courses, course_modules, lessons, assignments, quizzes, quiz_questions, candidate_employer_blocks to authenticated;
grant insert on job_applications, assignment_submissions, score_disputes, candidate_data_exports to authenticated;
grant select on assignment_submissions, score_disputes, candidate_data_exports to authenticated;
grant insert, delete on candidate_employer_blocks, github_selected_projects to authenticated;
grant update (full_name) on profiles to authenticated;
grant update (read) on notifications to authenticated;
grant update (level, show_location, show_education_category, show_score, show_github_evidence, show_availability, preferred_role) on candidate_visibility_settings to authenticated;
grant update (hidden) on learning_path_scores to authenticated;
grant update (status) on candidate_share_requests to authenticated;
grant insert (request_id, candidate_id, employer_id, job_id, purpose, approved_fields, status, policy_version, approved_at, expires_at) on candidate_share_consents to authenticated;
grant update (status, revoked_at) on candidate_share_consents to authenticated;
grant update (display_name) on employer_profiles to authenticated;
grant update (name, website, registration_number) on companies to authenticated;
grant insert, update (title, description, location, salary, experience, employment_type, application_url, application_process, expires_at, status, employer_id, company_name, source, dedupe_hash, is_demo)
  on jobs to authenticated;
-- Never expose secrets/answers to client roles.
revoke select on quiz_questions from authenticated;
grant select (id, quiz_id, prompt, options) on quiz_questions to authenticated;
grant select (id, user_id, status, github_login, github_user_id, private_access, connected_at) on github_connections to authenticated;
grant delete on github_connections to authenticated;
grant select (id, user_id, kind, provider, provider_txn_id, amount_usd, currency, status, subscription_id, paid_at, created_at) on payments to authenticated;
grant select (id, employer_id, status, price_usd, interval, paid_through, created_at) on employer_subscriptions to authenticated;

-- 3. Policies.
create policy profiles_self on profiles for select using (id = auth.uid());
create policy profiles_self_upd on profiles for update using (id = auth.uid()) with check (id = auth.uid());
create policy roles_self on user_roles for select using (user_id = auth.uid());
create policy languages_all on languages for select using (enabled);
create policy skills_all on skills for select using (true);
create policy job_skills_all on job_skills for select using (exists (select 1 from jobs j where j.id = job_id and (j.status = 'approved' or is_employer_owner(j.employer_id))));
create policy categories_all on job_categories for select using (true);
create policy pricing_all on pricing_plans for select using (active);

create policy cp_own on candidate_profiles for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy saved_own on saved_jobs for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy portfolio_own on candidate_portfolios for all using (candidate_id = auth.uid()) with check (candidate_id = auth.uid());
create policy cskills_own on candidate_skills for all using (candidate_id = auth.uid()) with check (candidate_id = auth.uid());

-- Employers do NOT get row access to candidate tables; they use the SECURITY DEFINER functions below.
create policy jobs_public on jobs for select using (status = 'approved' or is_employer_owner(employer_id));
create policy jobs_employer_ins on jobs for insert with check (is_employer_owner(employer_id) and status = 'pending' and source = 'employer' and not is_demo);
create policy jobs_employer_upd on jobs for update using (is_employer_owner(employer_id)) with check (is_employer_owner(employer_id) and status in ('pending','closed'));

create policy apps_cand on job_applications for select using (candidate_id = auth.uid());
create policy apps_cand_ins on job_applications for insert with check (candidate_id = auth.uid());

create policy lp_own on learning_paths for select using (candidate_id = auth.uid());
create policy lprog_own on learning_progress for select using (candidate_id = auth.uid());
create policy lps_own on learning_path_scores for select using (candidate_id = auth.uid());
create policy lps_hide on learning_path_scores for update using (candidate_id = auth.uid()) with check (candidate_id = auth.uid());
create policy se_own on score_evidence for select using (exists (select 1 from learning_path_scores s where s.id = score_id and s.candidate_id = auth.uid()));
create policy ae_own on assignment_evaluations for select using (candidate_id = auth.uid());
create policy qa_own on quiz_attempts for select using (candidate_id = auth.uid());
create policy sub_own on assignment_submissions for select using (candidate_id = auth.uid());
create policy sub_ins on assignment_submissions for insert with check (candidate_id = auth.uid());
create policy sd_own on score_disputes for select using (candidate_id = auth.uid());
create policy sd_ins on score_disputes for insert with check (candidate_id = auth.uid());

create policy courses_read on courses for select using (status in ('published','generated'));
create policy modules_read on course_modules for select using (exists (select 1 from courses c where c.id = course_id and c.status in ('published','generated')));
create policy lessons_read on lessons for select using (exists (select 1 from courses c where c.id = course_id and c.status in ('published','generated')));
create policy assign_read on assignments for select using (exists (select 1 from courses c where c.id = course_id and c.status in ('published','generated')));
create policy quizzes_read on quizzes for select using (exists (select 1 from lessons l join courses c on c.id = l.course_id where l.id = lesson_id and c.status in ('published','generated')));
create policy qq_read on quiz_questions for select using (exists (select 1 from quizzes z join lessons l on l.id = z.lesson_id join courses c on c.id = l.course_id where z.id = quiz_id and c.status in ('published','generated')));

create policy ghc_own on github_connections for select using (user_id = auth.uid());
create policy ghc_del on github_connections for delete using (user_id = auth.uid());
create policy ghr_own on github_repositories for select using (user_id = auth.uid());
create policy ghe_own on github_evidence for select using (candidate_id = auth.uid());
create policy ghs_own on github_selected_projects for select using (user_id = auth.uid());
create policy ghs_ins on github_selected_projects for insert with check (user_id = auth.uid());
create policy ghs_del on github_selected_projects for delete using (user_id = auth.uid());

create policy cvs_own on candidate_visibility_settings for select using (candidate_id = auth.uid());
create policy cvs_upd on candidate_visibility_settings for update using (candidate_id = auth.uid()) with check (candidate_id = auth.uid());
create policy csr_cand on candidate_share_requests for select using (candidate_id = auth.uid());
create policy csr_emp on candidate_share_requests for select using (is_employer_owner(employer_id));
create policy csr_decide on candidate_share_requests for update using (candidate_id = auth.uid() and status = 'pending') with check (candidate_id = auth.uid() and status in ('approved','rejected'));
create policy csc_cand on candidate_share_consents for select using (candidate_id = auth.uid());
-- A candidate may only approve fields that were actually requested, for the request's own employer.
create policy csc_ins on candidate_share_consents for insert with check (
  candidate_id = auth.uid() and exists (select 1 from candidate_share_requests r where r.id = request_id and r.candidate_id = auth.uid()
    and r.employer_id = candidate_share_consents.employer_id and approved_fields <@ r.requested_fields));
create policy csc_revoke on candidate_share_consents for update using (candidate_id = auth.uid()) with check (candidate_id = auth.uid() and status = 'revoked');
create policy cdal_own on candidate_data_access_logs for select using (candidate_id = auth.uid());
create policy ccr_own on candidate_consent_revocations for select using (candidate_id = auth.uid());
create policy blocks_own on candidate_employer_blocks for all using (candidate_id = auth.uid()) with check (candidate_id = auth.uid());
create policy exports_own on candidate_data_exports for select using (candidate_id = auth.uid());
create policy exports_ins on candidate_data_exports for insert with check (candidate_id = auth.uid());

create policy ep_own on employer_profiles for select using (user_id = auth.uid());
create policy ep_upd on employer_profiles for update using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy co_own on companies for select using (exists (select 1 from employer_profiles e where e.company_id = companies.id and e.user_id = auth.uid()));
create policy co_upd on companies for update using (exists (select 1 from employer_profiles e where e.company_id = companies.id and e.user_id = auth.uid()))
  with check (exists (select 1 from employer_profiles e where e.company_id = companies.id and e.user_id = auth.uid()));
create policy esub_own on employer_subscriptions for select using (is_employer_owner(employer_id));

create policy pay_own on payments for select using (user_id = auth.uid());
create policy ent_own on account_entitlements for select using (user_id = auth.uid());
create policy notif_own on notifications for select using (user_id = auth.uid());
create policy notif_upd on notifications for update using (user_id = auth.uid()) with check (user_id = auth.uid());

-- No policies (hence no client access, even for authenticated): payment_events, payment_refunds, payment_onboarding_sessions,
-- oauth_clients, oauth_authorization_sessions, oauth_tokens, user_consents, platform_settings, audit_logs, shortlists.

-- 4. Employer-facing, consent-aware access paths (DB-level enforcement of the same rules as the service layer).
create or replace function employer_has_active_subscription(eid uuid) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from employer_subscriptions s where s.employer_id = eid
    and ((s.status in ('active','cancelled') and s.paid_through > now())
      or (s.status = 'past_due' and s.paid_through + interval '7 days' > now())));
$$;

create or replace function employer_discoverable_candidates() returns table (candidate_id text, preferred_role text)
language sql stable security definer set search_path = public as $$
  select v.pseudonym, v.preferred_role from candidate_visibility_settings v
  join employer_profiles e on e.user_id = auth.uid()
  where v.level = 'discoverable' and employer_has_active_subscription(e.id) and not e.suspended
    and not exists (select 1 from candidate_employer_blocks b where b.candidate_id = v.candidate_id and b.employer_id = e.id);
$$;

create or replace function employer_shared_profile(p_pseudonym text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare emp employer_profiles; v candidate_visibility_settings; fields text[]; cp candidate_profiles; pr profiles; result jsonb;
begin
  select * into emp from employer_profiles where user_id = auth.uid();
  if emp.id is null or emp.suspended or not employer_has_active_subscription(emp.id) then raise exception 'forbidden'; end if;
  select * into v from candidate_visibility_settings where pseudonym = p_pseudonym;
  if v.id is null then raise exception 'forbidden'; end if;
  select coalesce(array_agg(distinct f), '{}') into fields from candidate_share_consents c, unnest(c.approved_fields) f
   where c.candidate_id = v.candidate_id and c.employer_id = emp.id and c.status = 'active' and (c.expires_at is null or c.expires_at > now());
  if cardinality(fields) = 0 or exists (select 1 from candidate_employer_blocks b where b.candidate_id = v.candidate_id and b.employer_id = emp.id) then
    -- Return (not raise) so the denial log row is committed; raising would roll the log back.
    insert into candidate_data_access_logs(candidate_id, employer_id, access_kind, fields, allowed, reason) values (v.candidate_id, emp.id, 'shared_profile', '{}', false, 'no_valid_consent');
    return jsonb_build_object('error', 'forbidden');
  end if;
  select * into cp from candidate_profiles where user_id = v.candidate_id;
  select * into pr from profiles where id = v.candidate_id;
  result := jsonb_build_object('candidate_id', v.pseudonym);
  if 'full_name' = any(fields) then result := result || jsonb_build_object('full_name', pr.full_name); end if;
  if 'email' = any(fields) then result := result || jsonb_build_object('email', pr.email); end if;
  if 'phone' = any(fields) then result := result || jsonb_build_object('phone', cp.phone); end if;
  if 'resume' = any(fields) then result := result || jsonb_build_object('resume', cp.resume_path); end if;
  if 'education_details' = any(fields) then result := result || jsonb_build_object('education_details', cp.education_details); end if;
  if 'location_detail' = any(fields) then result := result || jsonb_build_object('location_detail', coalesce(cp.address_detail, cp.city)); end if;
  if 'github_profile_url' = any(fields) then result := result || jsonb_build_object('github_profile_url', cp.github_url); end if;
  insert into candidate_data_access_logs(candidate_id, employer_id, access_kind, fields, allowed) values (v.candidate_id, emp.id, 'shared_profile', fields, true);
  return result;
end $$;

revoke execute on function employer_has_active_subscription(uuid), employer_discoverable_candidates(), employer_shared_profile(text), is_employer_owner(uuid) from public, anon;
grant execute on function employer_discoverable_candidates() to authenticated;
grant execute on function employer_shared_profile(text) to authenticated;
grant execute on function is_employer_owner(uuid) to authenticated;




-- ============================================================================
-- SOURCE: database/migrations/0003_fresher_profile_fields.sql
-- ============================================================================

-- Add structured, resume-free fresher profile fields.
-- These are private candidate-owned fields. Employer discovery continues to expose only
-- the allow-listed anonymous profile; direct sharing requires per-employer field consent.
alter table candidate_profiles
  add column if not exists age smallint check (age is null or age between 16 and 100),
  add column if not exists gender text,
  add column if not exists country text,
  add column if not exists college_name text,
  add column if not exists degree text,
  add column if not exists cgpa text,
  add column if not exists internship_experience text,
  add column if not exists certifications text;

comment on column candidate_profiles.age is 'Private profile field; never included in employer discovery or shareable-field allow-list.';
comment on column candidate_profiles.gender is 'Private profile field; never included in employer discovery or shareable-field allow-list.';
comment on column candidate_profiles.college_name is 'Private unless explicitly requested and approved for one employer.';
comment on column candidate_profiles.cgpa is 'Private unless explicitly requested and approved for one employer.';
comment on column candidate_profiles.internship_experience is 'Private unless explicitly requested and approved for one employer.';
comment on column candidate_profiles.certifications is 'Private unless explicitly requested and approved for one employer.';

-- ============================================================================
-- SOURCE: database/seed.sql
-- ============================================================================

-- Reference data only. No users, no vacancies. Demo jobs must be created explicitly by an admin (source = 'demo', shown as DEMO).
insert into languages (code, name) values
  ('en','English'), ('ta','தமிழ்'), ('hi','हिन्दी'), ('te','తెలుగు'), ('kn','ಕನ್ನಡ'), ('ml','മലയാളം')
on conflict (code) do nothing;

insert into pricing_plans (kind, amount_usd, interval, active) values
  ('fresher', 10, 'one_time', true), ('employer', 299, 'monthly', true)
on conflict do nothing;

insert into platform_settings (key, value) values
  ('subscription_grace_days', '7'::jsonb),
  ('score_weights', '{"practical":0.4,"assessments":0.3,"coverage":0.2,"projects":0.1}'::jsonb)
on conflict (key) do nothing;

insert into skills (slug, name, category) values
  ('sql','SQL','data'), ('excel','Excel','data'), ('python','Python','programming'), ('data visualization','Data Visualization','data'),
  ('javascript','JavaScript','programming'), ('communication','Communication','general'), ('customer support','Customer Support','general'),
  ('accounting','Accounting','finance'), ('financial analysis','Financial Analysis','finance')
on conflict (slug) do nothing;

insert into job_categories (name) values ('Software'), ('Data'), ('Finance'), ('Customer Support'), ('Marketing') on conflict (name) do nothing;


-- ============================================================================
-- SOURCE: database/migrations/0004_inr_manual_renewal.sql
-- ============================================================================

-- INR pricing and manual employer renewals.
-- Historical USD amounts are retained in legacy columns; new writes use amount/currency.
begin;

alter table public.pricing_plans
  add column if not exists amount numeric(10,2),
  add column if not exists currency text;

alter table public.pricing_plans
  alter column amount_usd drop not null;

alter table public.pricing_plans
  drop constraint if exists pricing_plans_interval_check;
alter table public.pricing_plans
  drop constraint if exists pricing_plans_check;

update public.pricing_plans
set interval = case when kind = 'employer' then 'annual' else 'one_time' end
where active = true;

alter table public.pricing_plans
  add constraint pricing_plans_interval_check
    check (interval in ('one_time', 'annual')),
  add constraint pricing_plans_kind_interval_check
    check (
      (kind = 'fresher' and interval = 'one_time') or
      (kind = 'employer' and interval = 'annual')
    );

-- Preserve the old USD amount as an audit/history value; publish new INR amounts.
update public.pricing_plans
set amount = case when kind = 'fresher' then 999.00 else 9999.00 end,
    currency = 'INR'
where active = true;

alter table public.pricing_plans
  alter column amount set not null,
  alter column currency set default 'INR',
  alter column currency set not null,
  add constraint pricing_plans_currency_check check (currency = 'INR'),
  add constraint pricing_plans_amount_check check (amount > 0);

alter table public.employer_subscriptions
  add column if not exists price_amount numeric(10,2),
  add column if not exists currency text;

alter table public.employer_subscriptions
  alter column price_usd drop not null;

update public.employer_subscriptions
set interval = 'annual'
where interval = 'monthly';

alter table public.employer_subscriptions
  alter column interval set default 'annual';

-- Existing subscriptions retain their original USD snapshot; new subscriptions
-- will set price_amount and currency explicitly.
alter table public.payments
  add column if not exists amount numeric(10,2);

alter table public.payments
  alter column amount_usd drop not null;

alter table public.payments
  drop constraint if exists payments_currency_check;

alter table public.payments
  alter column currency set default 'INR';

alter table public.payments
  add constraint payments_amount_check
    check ((amount is not null and amount > 0) or (amount_usd is not null and amount_usd > 0)),
  add constraint payments_currency_check check (currency in ('INR', 'USD'));

alter table public.payment_refunds
  add column if not exists amount numeric(10,2);

alter table public.payment_refunds
  alter column amount_usd drop not null;

alter table public.payment_refunds
  add constraint payment_refunds_amount_check
    check ((amount is not null and amount > 0) or (amount_usd is not null and amount_usd > 0));

-- Do not retain recurring mandate identifiers for new annual subscriptions.
-- The legacy column remains for historical records and is never populated by new code.

commit;


-- ============================================================================
-- SOURCE: database/migrations/0005_promo_banner.sql
-- ============================================================================

-- Seed the initial Black Friday / Cyber Monday campaign configuration.
-- Admins can change the enabled flag, copy, date range and internal destination in /admin/promo-banner.
insert into public.platform_settings (key, value)
values (
  'promo_banner',
  jsonb_build_object(
    'enabled', true,
    'headline', 'Black Friday & Cyber Monday Deals — 60% OFF',
    'starts_at', '2026-11-29T00:00:00+05:30',
    'ends_at', '2026-12-04T23:59:00+05:30',
    'destination', '/pricing'
  )
)
on conflict (key) do nothing;


-- ============================================================================
-- SOURCE: database/migrations/0006_oauth_atomic_lifecycle.sql
-- ============================================================================

-- Atomic OAuth authorization-code redemption and refresh-token rotation.
-- All state transitions and replacement-token inserts commit or roll back together.

create or replace function redeem_oauth_authorization_code(
  p_session_id uuid,
  p_client_id text,
  p_redirect_uri text,
  p_resource text,
  p_jti text,
  p_refresh_hash text,
  p_refresh_expires_at timestamptz
) returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_session oauth_authorization_sessions%rowtype;
  v_token oauth_tokens%rowtype;
begin
  select * into v_session
    from oauth_authorization_sessions
    where id = p_session_id
    for update;

  if not found then
    return jsonb_build_object('ok', false, 'reason', 'invalid_grant');
  end if;

  if v_session.used then
    update oauth_tokens set revoked = true
      where family_id = v_session.id and revoked = false;
    return jsonb_build_object('ok', false, 'reason', 'replay');
  end if;

  if v_session.expires_at <= now()
     or v_session.client_id <> p_client_id
     or v_session.redirect_uri <> p_redirect_uri
     or v_session.resource <> p_resource then
    return jsonb_build_object('ok', false, 'reason', 'invalid_grant');
  end if;

  update oauth_authorization_sessions set used = true where id = v_session.id;

  insert into oauth_tokens (
    jti, user_id, client_id, family_id, refresh_hash, scopes, resource,
    revoked, refresh_used, refresh_expires_at
  ) values (
    p_jti, v_session.user_id, v_session.client_id, v_session.id,
    p_refresh_hash, v_session.scopes, v_session.resource,
    false, false, p_refresh_expires_at
  ) returning * into v_token;

  return jsonb_build_object('ok', true, 'token', to_jsonb(v_token));
end;
$$;

create or replace function rotate_oauth_refresh_token(
  p_refresh_hash text,
  p_client_id text,
  p_jti text,
  p_new_refresh_hash text,
  p_refresh_expires_at timestamptz
) returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_old oauth_tokens%rowtype;
  v_new oauth_tokens%rowtype;
begin
  select * into v_old
    from oauth_tokens
    where refresh_hash = p_refresh_hash
    for update;

  if not found or v_old.client_id <> p_client_id then
    return jsonb_build_object('ok', false, 'reason', 'invalid_grant');
  end if;

  if v_old.refresh_used then
    update oauth_tokens set revoked = true
      where family_id = v_old.family_id and revoked = false;
    return jsonb_build_object('ok', false, 'reason', 'replay');
  end if;

  if v_old.revoked or v_old.refresh_expires_at <= now() then
    return jsonb_build_object('ok', false, 'reason', 'invalid_grant');
  end if;

  update oauth_tokens
    set refresh_used = true, revoked = true
    where id = v_old.id;

  insert into oauth_tokens (
    jti, user_id, client_id, family_id, refresh_hash, scopes, resource,
    revoked, refresh_used, refresh_expires_at
  ) values (
    p_jti, v_old.user_id, v_old.client_id, v_old.family_id,
    p_new_refresh_hash, v_old.scopes, v_old.resource,
    false, false, p_refresh_expires_at
  ) returning * into v_new;

  return jsonb_build_object('ok', true, 'token', to_jsonb(v_new));
end;
$$;

revoke all on function redeem_oauth_authorization_code(uuid, text, text, text, text, text, timestamptz) from public, anon, authenticated;
revoke all on function rotate_oauth_refresh_token(text, text, text, text, timestamptz) from public, anon, authenticated;
grant execute on function redeem_oauth_authorization_code(uuid, text, text, text, text, text, timestamptz) to service_role;
grant execute on function rotate_oauth_refresh_token(text, text, text, text, timestamptz) to service_role;


-- ============================================================================
-- SOURCE: database/migrations/0007_consent_request_scope.sql
-- ============================================================================

-- Bind protected-profile disclosure to one exact candidate-approved request.
-- Apply after 0002_rls.sql. The application server also enforces the same checks.

-- Keep existing installations compatible with the fresher profile form.
alter table candidate_profiles
  add column if not exists age integer check (age between 16 and 100),
  add column if not exists gender text,
  add column if not exists country text,
  add column if not exists college_name text,
  add column if not exists degree text,
  add column if not exists cgpa text,
  add column if not exists internship_experience text,
  add column if not exists certifications text;

drop function if exists employer_shared_profile(text);

drop policy if exists csr_decide on candidate_share_requests;
create policy csr_decide on candidate_share_requests for update
  using (candidate_id = auth.uid() and status = 'pending' and expires_at > now())
  with check (candidate_id = auth.uid() and status in ('approved','rejected') and expires_at > now());

drop policy if exists csc_ins on candidate_share_consents;
create policy csc_ins on candidate_share_consents for insert with check (
  candidate_id = auth.uid()
  and status = 'active'
  and approved_at <= now()
  and expires_at > now()
  and exists (
    select 1 from candidate_share_requests r
    where r.id = request_id
      and r.candidate_id = auth.uid()
      and r.employer_id = candidate_share_consents.employer_id
      and r.job_id is not distinct from candidate_share_consents.job_id
      and r.purpose = candidate_share_consents.purpose
      and r.status = 'approved'
      and r.expires_at > now()
      and approved_fields <@ r.requested_fields
      and approved_fields <@ array[
        'full_name','email','phone','education_details','location_detail','github_profile_url',
        'project_details','college_name','degree','cgpa','internship_experience','certifications'
      ]::text[]
  )
);

create function employer_shared_profile(p_pseudonym text, p_request_id uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  emp employer_profiles;
  v candidate_visibility_settings;
  req candidate_share_requests;
  con candidate_share_consents;
  fields text[];
  cp candidate_profiles;
  pr profiles;
  result jsonb;
begin
  select * into emp from employer_profiles where user_id = auth.uid();
  if emp.id is null or emp.suspended or not employer_has_active_subscription(emp.id) then
    return jsonb_build_object('error', 'forbidden');
  end if;

  select * into v from candidate_visibility_settings where pseudonym = p_pseudonym;
  if v.id is null then return jsonb_build_object('error', 'forbidden'); end if;

  select * into req from candidate_share_requests
    where id = p_request_id and candidate_id = v.candidate_id
      and employer_id = emp.id and status = 'approved' and expires_at > now();
  if req.id is not null then
    select * into con from candidate_share_consents
      where request_id = req.id and candidate_id = v.candidate_id
        and employer_id = emp.id and status = 'active'
        and (expires_at is null or expires_at > now())
        and job_id is not distinct from req.job_id and purpose = req.purpose;
  end if;

  if v.level <> 'discoverable'
    or req.id is null or con.id is null
    or cardinality(con.approved_fields) = 0
    or not (con.approved_fields <@ req.requested_fields)
    or not (con.approved_fields <@ array[
      'full_name','email','phone','education_details','location_detail','github_profile_url',
      'project_details','college_name','degree','cgpa','internship_experience','certifications'
    ]::text[])
    or exists (select 1 from candidate_employer_blocks b where b.candidate_id = v.candidate_id and b.employer_id = emp.id)
  then
    insert into candidate_data_access_logs(candidate_id, employer_id, access_kind, fields, allowed, reason)
      values (v.candidate_id, emp.id, 'shared_profile', '{}', false, 'no_valid_request_consent');
    return jsonb_build_object('error', 'forbidden');
  end if;

  fields := con.approved_fields;
  select * into cp from candidate_profiles where user_id = v.candidate_id;
  select * into pr from profiles where id = v.candidate_id;
  result := jsonb_build_object('candidate_id', v.pseudonym);
  if 'full_name' = any(fields) then result := result || jsonb_build_object('full_name', pr.full_name); end if;
  if 'email' = any(fields) then result := result || jsonb_build_object('email', pr.email); end if;
  if 'phone' = any(fields) then result := result || jsonb_build_object('phone', cp.phone); end if;
  if 'education_details' = any(fields) then result := result || jsonb_build_object('education_details', cp.education_details); end if;
  if 'location_detail' = any(fields) then result := result || jsonb_build_object('location_detail', coalesce(cp.address_detail, concat_ws(', ', cp.city, cp.country))); end if;
  if 'github_profile_url' = any(fields) then result := result || jsonb_build_object('github_profile_url', cp.github_url); end if;
  if 'college_name' = any(fields) then result := result || jsonb_build_object('college_name', cp.college_name); end if;
  if 'degree' = any(fields) then result := result || jsonb_build_object('degree', cp.degree); end if;
  if 'cgpa' = any(fields) then result := result || jsonb_build_object('cgpa', cp.cgpa); end if;
  if 'internship_experience' = any(fields) then result := result || jsonb_build_object('internship_experience', cp.internship_experience); end if;
  if 'certifications' = any(fields) then result := result || jsonb_build_object('certifications', cp.certifications); end if;
  if 'project_details' = any(fields) then
    result := result || jsonb_build_object('project_details',
      coalesce((select jsonb_agg(jsonb_build_object('title', p.title, 'summary', p.summary))
        from candidate_portfolios p where p.candidate_id = v.candidate_id and p.public = true), '[]'::jsonb));
  end if;

  insert into candidate_data_access_logs(candidate_id, employer_id, access_kind, fields, allowed)
    values (v.candidate_id, emp.id, 'shared_profile', fields, true);
  return result;
end $$;

revoke all on function employer_shared_profile(text, uuid) from public, anon;
grant execute on function employer_shared_profile(text, uuid) to authenticated;


-- ============================================================================
-- SOURCE: database/migrations/0008_payu_atomic_webhook.sql
-- ============================================================================

-- Atomically deduplicate a verified PayU callback and apply its payment effects.
-- Called only by the server-side Supabase service-role client after hash + PayU verification.

create or replace function apply_verified_payu_event(
  p_payment_id uuid,
  p_event_id text,
  p_provider_txn_id text,
  p_provider_payment_id text,
  p_status text,
  p_payload jsonb
) returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  pay payments;
  sub employer_subscriptions;
  paid_until timestamptz;
begin
  if p_status not in ('success','failure') then
    raise exception 'unsupported verified payment status';
  end if;
  if coalesce(length(p_event_id),0) < 1 or length(p_event_id) > 200 then
    raise exception 'invalid provider event id';
  end if;

  select * into pay
    from payments
    where id = p_payment_id and provider = 'payu' and provider_txn_id = p_provider_txn_id
    for update;

  if pay.id is null then raise exception 'payment not found'; end if;

  -- The payment-row lock serializes distinct PayU event IDs for the same transaction.
  -- Only a pending payment may transition, so entitlement effects can happen once.
  if pay.status <> 'pending' then
    return jsonb_build_object('duplicate', true);
  end if;

  begin
    insert into payment_events(provider, provider_event_id, txnid, status, payload)
      values ('payu', p_event_id, p_provider_txn_id, p_status, coalesce(p_payload, '{}'::jsonb));
  exception when unique_violation then
    return jsonb_build_object('duplicate', true);
  end;

  if p_status = 'success' then
    update payments
      set status = 'succeeded', provider_payment_id = p_provider_payment_id, paid_at = now()
      where id = pay.id;

    if pay.kind = 'fresher' then
      insert into account_entitlements(user_id, kind, status, payment_id)
        values (pay.user_id, 'fresher_lifetime', 'active', pay.id)
        on conflict (user_id, kind) do update
          set status = 'active', payment_id = excluded.payment_id, updated_at = now();
      insert into user_roles(user_id, role) values (pay.user_id, 'fresher')
        on conflict (user_id, role) do nothing;
    elsif pay.kind = 'employer' then
      select * into sub from employer_subscriptions where id = pay.subscription_id for update;
      if sub.id is null then raise exception 'employer subscription missing'; end if;
      paid_until := case when sub.paid_through is not null and sub.paid_through > now()
        then sub.paid_through + interval '1 year' else now() + interval '1 year' end;
      update employer_subscriptions
        set status = 'active', paid_through = paid_until, failed_attempts = 0,
            last_payment_id = pay.id
        where id = sub.id;
    else
      raise exception 'unsupported payment kind';
    end if;

    insert into audit_logs(actor_id, action, target, meta)
      values (null, 'payment.succeeded', pay.id::text, jsonb_build_object('kind', pay.kind));
    return jsonb_build_object('activated', true, 'kind', pay.kind);
  end if;

  update payments set status = 'failed' where id = pay.id;
  if pay.kind = 'employer' and pay.subscription_id is not null then
    select * into sub from employer_subscriptions where id = pay.subscription_id for update;
    if sub.id is not null then
      if sub.paid_through is not null then
        update employer_subscriptions
          set status = 'past_due', failed_attempts = failed_attempts + 1
          where id = sub.id;
      else
        update employer_subscriptions set status = 'expired' where id = sub.id;
      end if;
    end if;
  end if;
  insert into audit_logs(actor_id, action, target, meta)
    values (null, 'payment.failed', pay.id::text, jsonb_build_object('kind', pay.kind));
  return jsonb_build_object('failed', true);
end;
$$;

revoke all on function apply_verified_payu_event(uuid, text, text, text, text, jsonb) from public, anon, authenticated;
grant execute on function apply_verified_payu_event(uuid, text, text, text, text, jsonb) to service_role;
