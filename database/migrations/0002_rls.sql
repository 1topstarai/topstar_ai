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
