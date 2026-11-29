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
