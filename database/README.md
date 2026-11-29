# Database

## Canonical migration order

Run the following files in order in a disposable or staging Supabase project, using the documented privileged migration process:

1. `migrations/0001_schema.sql` — base tables, constraints, indexes and triggers.
2. `migrations/0002_rls.sql` — row-level security, grants and consent-aware functions.
3. `seed.sql` — reference data and initial plan rows. The seed's legacy USD plan values are transitional inputs; migration `0004` converts active plans to INR.
4. `migrations/0004_inr_manual_renewal.sql` — INR-only plan amounts; fresher lifetime purchase; employer 12-month term with manual renewal.
5. `migrations/0005_promo_banner.sql` — initial promotional banner configuration.
6. `migrations/0006_oauth_atomic_lifecycle.sql` — atomic authorization-code redemption and refresh-token rotation.
7. `migrations/0007_consent_request_scope.sql` — bind profile disclosure to the exact approved request and consent.
8. `migrations/0008_payu_atomic_webhook.sql` — atomic processing of verified PayU events.

There is no `0003` migration file in the current `main` tree; do not invent one or renumber an already-applied migration. Confirm the exact files in the release commit before applying anything. If a migration has already been applied in an environment, preserve its history and use a new forward-only migration for corrections.

## Critical validation status

The existing `tests/sql.test.ts` setup currently executes only `0001_schema.sql`, `0002_rls.sql`, and `seed.sql` against PGlite. It does **not** execute migrations `0004`–`0008`, and a PGlite test is not a substitute for a clean Supabase staging run. The full chain above must be validated in staging, including a fresh install and upgrade-path checks, before production use.

Do not apply this chain to production until:
- the complete sequence succeeds on a clean staging Supabase project;
- RLS, service-role function permissions and the consent lifecycle have been verified;
- the INR pricing and employer manual-renewal records match the application code;
- PayU sandbox callbacks have been tested for success, failure, duplicates and amount/currency mismatch;
- backup, rollback/forward-fix and operational sign-off are documented.

## Data and payment decisions

- Currency for new purchases: **INR only**.
- Fresher: one-time lifetime access.
- Employer: 12-month access, renewed manually through a new checkout.
- No USD price display, recurring mandate or automatic renewal.
- Keep historical USD snapshot columns only for legacy records; do not use them for new purchases.

The server uses the Supabase secret key and therefore bypasses RLS. Authorization is enforced in the service layer and database functions; RLS independently protects direct client access. See [docs/ARCHITECTURE.md](../docs/ARCHITECTURE.md) and [tests/sql.test.ts](../tests/sql.test.ts).
