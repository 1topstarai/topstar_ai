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
