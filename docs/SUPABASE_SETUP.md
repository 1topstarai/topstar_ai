# Supabase setup

1. Create a Supabase project. Record the Project URL, publishable key, and secret key (Settings → API Keys). The secret key is server-only and must never use a `NEXT_PUBLIC_` prefix.
2. Before applying migrations, back up the target database and validate the SQL against a staging project.
3. Apply migrations in order:
   - `database/migrations/0001_schema.sql`
   - `database/migrations/0002_rls.sql`
   - `database/migrations/0003_fresher_profile_fields.sql`
   - `database/migrations/0004_inr_manual_renewal.sql`
   - `database/migrations/0005_promo_banner.sql`
   - `database/migrations/0006_oauth_atomic_lifecycle.sql`
   - `database/migrations/0007_consent_request_scope.sql`
   - `database/migrations/0008_payu_atomic_webhook.sql`
   Then apply `database/seed.sql` if the project has not already been seeded.
4. Confirm the migration history and inspect the resulting policies/functions in Supabase. In particular, verify that `employer_shared_profile(text, uuid)` is callable by the intended authenticated server-side path only, and that `apply_verified_payu_event(uuid, text, text, text, text, jsonb)` is executable only by `service_role`.
5. Auth → Providers: enable the sign-in methods you intend to support. Configure the Supabase Site URL and redirect allow-list to the actual verified application origin. Do not assume `topstar.ai` is controlled by this project until its ownership and DNS are confirmed.
6. No resume upload or resume storage bucket is required for fresher onboarding; profiles use the structured private profile form.
7. Configure the application environment in local development and the intended Vercel environments:
   - `NEXT_PUBLIC_APP_URL`: the verified canonical application origin.
   - `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`.
   - `SUPABASE_SECRET_KEY`: server-only.
   - `OAUTH_SIGNING_SECRET`: at least 32 bytes of high-entropy random secret material.
   - `TOKEN_ENCRYPTION_KEY`: a 32-byte encryption key in the encoding expected by the application.
   - `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN`: required for production distributed MCP rate limiting. Production requests fail closed when Redis is missing or unavailable.
   - PayU and GitHub OAuth credentials only for integrations that have been configured and tested. Keep PayU in test mode until merchant-specific end-to-end checks pass.
8. Admin access is granted only by a persisted role row. After the user has signed up, obtain the trusted Supabase Auth user UUID and grant the role through a controlled database-admin session:
   ```sql
   insert into public.user_roles (user_id, role)
   values ('<auth user UUID>', 'admin')
   on conflict (user_id, role) do nothing;
   ```
   Do not use `ADMIN_EMAILS` as an authorization mechanism. The application checks the database role; email addresses alone do not grant admin privileges.

## Verification and rollout

- Run `npm run typecheck && npm run lint && npm test && npm run build && npm run check:secrets` on the exact candidate commit.
- Run all migrations against a disposable/staging Supabase project before production. PGlite tests are useful regression coverage, not a substitute for staging validation against Supabase's actual roles, grants, extensions, and policies.
- Exercise the two-argument consent function and the service-role-only PayU RPC using the intended server code path. Confirm denied consent access is logged and that non-service roles cannot execute the PayU RPC.
- Confirm Upstash is configured in every deployed environment that serves production MCP traffic. Never commit Redis credentials.
- Verify OAuth registration/authorization/token/revocation and ChatGPT connector compatibility against the intended canonical origin.
- Verify PayU callbacks with the merchant's sandbox account, including amount, currency, duplicate and concurrent events. Do not enable live collection until merchant capability, settlement currency, refund behavior, and webhook delivery have been confirmed.
- Review Vercel deployment status independently. A GitHub commit or successful local build does not prove a deployment has completed.

## Current verification boundary

Repository-side tests can run against in-process fakes and a local Postgres-compatible test engine. They do not prove that migrations were applied to a live Supabase project, that Redis is configured, or that PayU/GitHub OAuth/Vercel/ChatGPT integrations work in production. Record the target project, migration versions, validation date, and operator in the deployment change record; do not mark these steps complete based only on the presence of migration files in Git.
