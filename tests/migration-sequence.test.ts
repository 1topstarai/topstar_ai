import { beforeAll, describe, expect, it } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const databaseDir = join(__dirname, "..", "database");
let db: PGlite;

const SUPABASE_STUB = `
create schema auth;
create table auth.users (id uuid primary key);
create function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
$$;
create role anon nologin;
create role authenticated nologin;
create role service_role nologin;
grant usage on schema public, auth to anon, authenticated, service_role;
grant execute on function auth.uid() to anon, authenticated, service_role;
`;

beforeAll(async () => {
  db = new PGlite();
  await db.exec(SUPABASE_STUB);
  await db.exec(readFileSync(join(databaseDir, "migrations/0001_schema.sql"), "utf8"));
  await db.exec(readFileSync(join(databaseDir, "migrations/0002_rls.sql"), "utf8"));
  await db.exec(readFileSync(join(databaseDir, "migrations/0003_fresher_profile_fields.sql"), "utf8"));
  await db.exec(readFileSync(join(databaseDir, "seed.sql"), "utf8"));

  // Exercise the same ordered migration sequence used for an existing Supabase project.
  for (const migration of [
    "0004_inr_manual_renewal.sql",
    "0005_promo_banner.sql",
    "0006_oauth_atomic_lifecycle.sql",
    "0007_consent_request_scope.sql",
    "0008_payu_atomic_webhook.sql",
  ]) {
    await db.exec(readFileSync(join(databaseDir, "migrations", migration), "utf8"));
  }
});

describe("ordered migration sequence", () => {
  it("applies the complete ordered migration sequence and exposes profile-form columns", async () => {
    const columns = await db.query<{ column_name: string }>(`
      select column_name from information_schema.columns
      where table_schema = 'public' and table_name = 'candidate_profiles'
    `);
    const names = new Set(columns.rows.map((row) => row.column_name));
    for (const name of [
      "age", "gender", "country", "college_name", "degree", "cgpa",
      "internship_experience", "certifications",
    ]) expect(names.has(name), name).toBe(true);

    const promo = await db.query<{ value: any }>(
      "select value from platform_settings where key = 'promo_banner'",
    );
    expect(promo.rows).toHaveLength(1);
  });

  it("consent-scoped disclosure can read all newly modelled profile fields", async () => {
    const candidate = "11111111-1111-1111-1111-111111111111";
    const employerUser = "22222222-2222-2222-2222-222222222222";
    const employer = "aaaaaaaa-0000-0000-0000-000000000001";
    const request = "bbbbbbbb-0000-0000-0000-000000000001";
    await db.exec(`
      insert into auth.users(id) values ('${candidate}'), ('${employerUser}');
      insert into profiles(id, email, full_name) values
        ('${candidate}', 'candidate@example.test', 'Candidate'),
        ('${employerUser}', 'employer@example.test', 'Employer');
      insert into candidate_profiles(
        user_id, age, gender, country, city, college_name, degree, cgpa,
        internship_experience, certifications
      ) values (
        '${candidate}', 22, 'not specified', 'India', 'Hosur', 'Example College',
        'BSc Computer Science', '8.5', 'QA internship', 'AWS Cloud Practitioner'
      );
      insert into employer_profiles(id, user_id, display_name)
        values ('${employer}', '${employerUser}', 'Example Employer');
      insert into employer_subscriptions(employer_id, status, price_amount, currency, paid_through)
        values ('${employer}', 'active', 9999, 'INR', now() + interval '30 days');
      insert into candidate_visibility_settings(candidate_id, pseudonym, level, policy_version)
        values ('${candidate}', 'EC-12345678', 'discoverable', 'v1');
      insert into candidate_share_requests(
        id, candidate_id, employer_id, requested_fields, reason, purpose, status, policy_version, expires_at
      ) values (
        '${request}', '${candidate}', '${employer}',
        '{location_detail,college_name,degree,cgpa,internship_experience,certifications}',
        'Recruitment review', 'Hiring', 'approved', 'v1', now() + interval '5 days'
      );
      insert into candidate_share_consents(
        request_id, candidate_id, employer_id, purpose, approved_fields, policy_version, approved_at, expires_at
      ) values (
        '${request}', '${candidate}', '${employer}', 'Hiring',
        '{location_detail,college_name,degree,cgpa,internship_experience,certifications}',
        'v1', now(), now() + interval '5 days'
      );
    `);

    await db.exec(`
      reset role;
      select set_config('request.jwt.claim.sub', '${employerUser}', false);
      set role authenticated;
    `);
    try {
      const result = await db.query<{ profile: any }>(
        "select employer_shared_profile('EC-12345678', $1::uuid) as profile",
        [request],
      );
      expect(result.rows[0].profile).toMatchObject({
        location_detail: "Hosur, India",
        college_name: "Example College",
        degree: "BSc Computer Science",
        cgpa: "8.5",
        internship_experience: "QA internship",
        certifications: "AWS Cloud Practitioner",
      });
    } finally {
      await db.exec("reset role");
    }
  });
});
