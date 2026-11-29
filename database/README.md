# Database

Apply in order in the Supabase SQL editor (as `postgres`):
1. `migrations/0001_schema.sql` - tables, constraints, indexes, `updated_at` triggers.
2. `migrations/0002_rls.sql` - RLS, column-level grants, consent-aware SECURITY DEFINER functions.
3. `seed.sql` - languages, default prices (USD 10 one-time, USD 299 monthly), settings, base skills. No users and no vacancies.

Key constraints: unique pseudonym with `EC-########` check; one active price per plan kind; USD-only payments; unique `(provider, provider_event_id)` for webhook idempotency; `is_demo = (source='demo')`; jobs need an application route; consent rows need at least one field.

The server uses the secret key (bypasses RLS); RLS protects direct client access. See docs/ARCHITECTURE.md and tests/sql.test.ts.
