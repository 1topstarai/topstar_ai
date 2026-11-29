# Topstar.ai execution and release plan

## Current repository status

PRs #5, #6, #7, #8 and #9 have been merged sequentially to `main`. The final merged commit is `144457c000d3dea120c3fedeb1ae5cb2bfde9fa1`; the recorded main-branch GitHub Actions run passed. The Vercel status check reported an account build-rate-limit failure, so a successful production deployment has not been established.

Production database migrations have not been applied. PayU remains in test mode. No live payments or production deployment have been performed.

## Release rules

1. Keep INR-only pricing: fresher lifetime one-time purchase; employer 12-month purchase with manual renewal through a new checkout.
2. Do not introduce USD pricing, recurring mandates or automatic employer renewals.
3. Validate the full migration chain in a clean staging Supabase project before production.
4. Validate PayU sandbox callbacks with the merchant account, including duplicate events and amount/currency mismatch.
5. Keep all secrets in the relevant provider dashboards; never commit them or paste them into chat.
6. Production deployment, production migrations and live payment activation each require explicit approval.
7. GitHub Actions CI is code validation only; it does not deploy or certify external integrations.

## Canonical database sequence

See [database/README.md](../database/README.md) for the ordered sequence: migrations 0001, 0002, seed data, then migrations 0004 through 0008. The current SQL test harness executes only 0001, 0002 and seed data; it does not validate the later migrations. There is no 0003 migration file in the current main tree.

## Remaining release work

| Order | Work | Exit condition |
|---|---|---|
| 1 | Resolve Vercel build-rate-limit failure | A new deployment can be built by the configured hosting project |
| 2 | Reconcile and validate database migrations | Full sequence succeeds on clean staging Supabase; RLS, grants and consent checks verified |
| 3 | Configure staging integrations | Supabase, GitHub OAuth and PayU sandbox work end-to-end with staging-only credentials |
| 4 | Run staging acceptance tests | Fresher, employer, admin, privacy, OAuth, INR checkout and webhook flows pass |
| 5 | Prepare production change plan | Backup/restore evidence, migration plan, rollback or forward-fix plan, monitoring and owner sign-off exist |
| 6 | Obtain explicit production approval | User approves the exact deployment, migration and payment activation scope |
| 7 | Release in controlled stages | Deploy, smoke-test and monitor; enable live PayU only after separate merchant approval |

## Existing merged PRs

| PR | Scope |
|---|---|
| #5 | INR pricing and manual annual renewal |
| #6 | Admin promotional banner |
| #7 | OAuth, checkout and privacy hardening |
| #8 | Embedded Explore experience |
| #9 | Repository baseline and execution documentation |

