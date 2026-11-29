# Topstar.ai batch execution plan

This plan governs the sequential repository update. The existing PRs #5–#9 are being consolidated in order after reconciliation against the current main branch and strict automated validation. Future batches use fresh branches. Production deployment always requires explicit approval.

## Execution rules

1. Work on one batch at a time. Do not start the next batch until the current batch's acceptance criteria are met.
2. Create a fresh branch from the then-current `main` for every batch and open a new pull request. Existing draft PRs are reference material only; do not merge them wholesale.
3. Keep changes scoped to the active batch. Do not silently import commits from existing feature branches.
4. Run `npm ci`, `npm run typecheck`, `npm run lint`, `npm test`, `npm run build`, and `npm run check:secrets` before requesting review.
5. A successful GitHub Actions run is required before merge. External integrations must be validated in staging with their real providers; mocks and local Postgres tests are not production evidence.
6. No production deployment, live payment activation, or production database migration without explicit approval.

## Batches

| Batch | Scope | Acceptance gate |
|---|---|---|
| 1. Repository baseline and cleanup | Establish CI, accurate project/release documentation, branch/PR inventory, migration conflict register, and shared execution rules | CI workflow present; docs reflect current repository evidence; baseline checks green |
| 2. Authentication and security | OAuth/PKCE/JWT, role authorization, token lifecycle, request limits, distributed rate limiting, secrets handling | Security-focused tests pass; threat review complete; staging auth checks pass |
| 3. Database and privacy | Ordered Supabase migrations, RLS, candidate visibility, request-scoped consent, audit/access logs, retention and IDOR coverage | Migration chain applies cleanly on staging Supabase; RLS and consent tests pass |
| 4. Payments and subscriptions | Select one payment/pricing model, PayU checkout and webhook verification, entitlements, renewal/cancellation/refunds | Provider sandbox E2E passes; duplicate/concurrent callback tests pass; no live collection enabled |
| 5. Core career platform | Fresher/employer onboarding, profiles, job discovery, applications, posting and matching | Core workflow integration tests pass; authorization boundaries verified |
| 6. Learning and evidence | Courses, assessments, learning paths, scoring, GitHub evidence and dispute handling | Evidence provenance and scoring tests pass; private repository access reviewed |
| 7. User experience and ChatGPT App | Explore, MCP Apps UI, pricing presentation, promotion UI, responsive behavior, accessibility and localization | Build and UI regression checks pass; ChatGPT client compatibility reviewed |
| 8. Production readiness and release | Staging sign-off, Vercel/ChatGPT integration, monitoring, rollback plan, operational docs and release checklist | Release checklist signed; production deployment separately approved |

## Existing draft PR inventory (reference only)

| PR | Current branch | Subject | Planned handling |
|---|---|---|---|
| #5 | `feat/inr-manual-renewal-pricing` | INR pricing and annual manual renewals | Re-evaluate in Batch 4; do not merge as-is |
| #6 | `feat/admin-promo-banner` | Admin promotion banner and pricing UI | Re-evaluate in Batch 7 after pricing model decision |
| #7 | `security/batch1-hardening` | OAuth, checkout and privacy hardening | Re-evaluate in Batches 2–3; not a Batch 1 PR |
| #8 | `feat/embed-experience` | Embedded Explore experience | Re-evaluate in Batch 7 |

## Known integration conflicts to resolve before implementation

### Migration numbering

The open branches independently introduce overlapping migration numbers:
- PR #5 adds `0004_inr_manual_renewal.sql`.
- PR #6 adds `0004_promo_banner.sql`.
- PR #7 adds `0004_consent_request_scope.sql` and `0005_payu_atomic_webhook.sql`.

These cannot be combined unchanged. Before Batch 3/4/7 integration, assign one globally ordered migration sequence after reviewing dependencies, update all migration references and tests, and verify a clean install from an empty staging database. Never renumber an already-applied production migration; use additive forward migrations where needed.

### Payment model

**Decision: INR only.** Fresher access is a one-time lifetime purchase; employer access is a 12-month purchase renewed only when the employer starts a new checkout. USD pricing, recurring mandates and automatic employer renewals are out of scope. PayU sandbox validation must confirm INR amounts, currency, webhook verification and refunds before any live collection.

### Documentation drift

The default README and Supabase setup instructions refer to only migrations 0001–0003 and contain older USD/recurring assumptions. Update them only after the canonical migration and payment decisions are established; branch-specific documentation must not be treated as production deployment evidence.

## Batch 1 deliverables

- Add this execution plan and conflict register.
- Add GitHub Actions CI for the repository's existing validation scripts.
- Keep the default branch unchanged until the Batch 1 PR passes CI and review.
- Record that no live Supabase, PayU, Vercel or ChatGPT integration is certified by local CI.
