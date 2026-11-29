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
