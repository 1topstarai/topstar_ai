# Testing

Run:

```bash
npm run typecheck
npm run lint
npm test
npm run build
npm run check:secrets
```

## Recorded local results

The last recorded local validation (2026-11-28, Windows, Node 24) reported:
- TypeScript: clean.
- ESLint (`next lint`): no warnings or errors.
- Vitest: 5 files, 94 tests, all passing.
- `next build`: succeeded (27 routes incl. not-found).
- `check:secrets`: scanned 46 client assets; no server secret names/values found.

The merged `main` branch also had a successful GitHub Actions CI run on commit `144457c000d3dea120c3fedeb1ae5cb2bfde9fa1`. The Vercel status check separately reported a build-rate-limit failure. CI success is not a production deployment or integration sign-off.

## SQL migration coverage

The current `tests/sql.test.ts` test setup executes:
- `database/migrations/0001_schema.sql`
- `database/migrations/0002_rls.sql`
- `database/seed.sql`

It does **not** currently execute migrations `0004_inr_manual_renewal.sql` through `0008_payu_atomic_webhook.sql`. Tests that cover payment and privacy service behavior do not prove that these later SQL migrations apply cleanly. Run the complete ordered sequence documented in [database/README.md](../database/README.md) against a clean staging Supabase project before production migration.

## What the tests cover

| File | Coverage |
|---|---|
| `privacy.test.ts` | Private by default, candidate visibility, consent field subsetting, employer isolation, revocation, access logging, expiry, blocks and whitelisted fields |
| `payments.test.ts` | Checkout token single-use and hashing, webhook verification/deduplication, amount and currency mismatch, entitlement gating, activation, renewal and refunds (using test doubles) |
| `auth-mcp.test.ts` | OAuth metadata, PKCE, audience binding, replay/refresh rotation, scope gating, expiry, revocation, suspension, MCP tool registration and rate limiting |
| `learning-github-employer.test.ts` | Scoring, learning paths, assignments, assessments, disputes, employer workflows and GitHub evidence handling |
| `sql.test.ts` | Base schema and RLS migrations 0001–0002, seed data, table presence, constraints and RLS behavior in PGlite |

## Not tested / not possible in this suite

- Full migrations 0004–0008 on Supabase.
- Live Supabase, PayU sandbox/live, GitHub OAuth, AI providers, Vercel runtime, or ChatGPT itself. Provider calls use in-process fakes such as `FakePayu`.
- Browser UI workflows (login, consent and admin pages) driven by an automated browser.
- Widget behavior inside a real ChatGPT client; accessibility audit; load/performance; multi-instance rate limiting.
- Production backup/restore and migration rollback/forward-fix rehearsal.

Mocks and local Postgres-compatible tests are useful development checks, not production evidence. Complete the provider and staging gates before release.
