# Testing

Run: `npm run typecheck && npm run lint && npm test && npm run build && npm run check:secrets`.

## Last results (2026-11-28, local, Windows, Node 24)
- TypeScript: clean. ESLint (`next lint`): no warnings or errors.
- Vitest: **5 files, 94 tests, all passing**.
- `next build`: succeeded (27 routes incl. not-found). `check:secrets`: scanned 46 client assets, no server secret names/values found.

## What the tests cover
| File | Coverage |
|---|---|
| `privacy.test.ts` (17) | private by default, no preselection, employers cannot search/fetch private candidates, no enumeration oracle, anonymous view leaks nothing, score hide/show, private repo evidence, consent field subsetting, employer A vs B, revocation, access logging, expiry, blocks, whitelisted fields |
| `payments.test.ts` (22) | default USD prices, pending grants nothing, fail-closed USD, checkout token single-use and hashing, recurring params, webhook hash/dedupe/independent verification/amount and currency mismatch, entitlement gating, activation, renewal, failed renewal, grace, expiry, cancellation, price snapshots, refunds |
| `auth-mcp.test.ts` (20) | OAuth metadata, PKCE, audience binding, single-use codes and replay revocation, redirect/client validation, CIMD, scope gating, refresh rotation and reuse, expiry, revocation, suspension, registration of all required tools for each server over the MCP client protocol, HTTP 401 challenge, stateless HTTP `tools/list`, cross-namespace denial, admin confirm and audit, pseudonymous consent audit, strict schemas, rate limiting |
| `learning-github-employer.test.ts` (24) | scoring weights/reweighting/no-evidence, learning path, lessons give no skill, assignment to score with evidence, quiz assessment, bounded AI adjustment, disputes, pseudonymous applications, job dedupe/demo/expiry, employer posting and approval, subscription enforcement, GitHub connect/state/private scope/encryption/evidence/disconnect/revocation |
| `sql.test.ts` (11) | migrations 0001, 0002 and seed run on PGlite; every table has RLS; all required tables exist; constraints; RLS for candidates, employers, anon; SQL consent function including denial logging and revocation; protected columns; webhook/refund/audit tables closed to users |

## Not tested / not possible here
- Live Supabase, PayU (sandbox or live), GitHub OAuth, AI providers, Vercel runtime, and ChatGPT itself. These are exercised only against in-process fakes (`FakePayu`, fake GitHub fetch, fake AI provider). **PayU USD one-time and recurring flows are unverified against a real merchant.**
- Browser UI (login, consent, admin pages) was compiled and type-checked but not driven by an automated browser or manually clicked through.
- Widget behaviour in ChatGPT; accessibility audit; load/performance; multi-instance rate limiting.
- The tests mutate the Supabase `auth` schema only via a stub in PGlite.

Bugs found by the tests during development and fixed: refresh-token reuse did not revoke the family; `payments` and `employer_subscriptions` were granted table-wide (exposing `checkout_token_hash`); the SQL consent function rolled back its own denial-log row.
