# Supabase setup

1. Create a project. Note the Project URL, the **publishable** key and the **secret** key (Settings > API Keys).
2. SQL editor, run in order: `database/migrations/0001_schema.sql`, `database/migrations/0002_rls.sql`, `database/migrations/0003_fresher_profile_fields.sql`, then `database/seed.sql`.
3. Auth > Providers: enable Email. Set Site URL to `https://topstar.ai` and add `https://topstar.ai/**` as a redirect URL. Decide whether to require email confirmation (the login page handles both).
4. No resume upload or resume storage bucket is required for fresher onboarding. Freshers use the structured private profile form.
5. Environment (Vercel + local): `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY` (server only; never `NEXT_PUBLIC_`).
6. Admin: sign up on the site, then either put the email in `ADMIN_EMAILS`, or insert a role row:
   `insert into user_roles(user_id, role) values ('<auth user id>', 'admin');`
   Admin access is checked from the database on every request.

## Verified vs not
The migrations were executed on PGlite (a real Postgres engine) with a stand-in for Supabase's `auth` schema and roles, including constraint and RLS behaviour tests. They have **not** been run on a live Supabase project; run them in a staging project first. `reset role`-based RLS tests run as `authenticated`/`anon`, mirroring PostgREST.

If your Supabase project grants default privileges to `anon`/`authenticated`, migration 0002 revokes them first and re-grants only what is needed; re-run it after adding new tables.
