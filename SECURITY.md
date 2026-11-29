# Security

(Also at docs/SECURITY.md.)

## Principles
1. Privacy and security outrank convenience.
2. Authorization is enforced in the service layer **and** in Postgres RLS.
3. Payment state changes only from verified server-to-server events.
4. No shared or permanent bearer tokens.

## Controls
- **Auth**: Supabase Auth for sign-in; OAuth 2.1 authorization-code + PKCE (S256 only) issued by this app for ChatGPT. Codes are 256-bit random, hashed at rest, 5-minute TTL, single-use, bound to user, client, redirect URI, resource and PKCE challenge; replay revokes the issued token family. Access tokens are HS256 JWTs, 15-minute TTL, audience-bound to one MCP endpoint, with the `jti` checked against a revocation table on every request. Refresh tokens rotate; reuse revokes the family.
- **Roles/scopes** (`careers.fresher|employer|admin`): scope AND role are checked on every call; roles are re-read from the database each request, so a stale token cannot keep admin. The admin scope is only grantable to users holding the admin role or listed in `ADMIN_EMAILS`. Suspension takes effect on the next request.
- **Entitlements** are read from the database on every call (fresher lifetime; employer active or within grace).
- **Consent**: see docs/CONSENT_MODEL.md. Enforced in `lib/privacy/consent.ts` and in SQL functions (`employer_shared_profile`, `employer_discoverable_candidates`).
- **Secrets**: only `NEXT_PUBLIC_SUPABASE_URL` and the publishable key reach the browser (`npm run check:secrets` scans the build output). GitHub tokens are AES-256-GCM encrypted at rest and never returned by any tool.
- **Webhooks**: reverse-hash verification (constant-time compare), then dedupe on unique `(provider, provider_event_id)`, then independent PayU `verify_payment`, then amount/currency match, then apply.
- **Transport/headers**: HSTS, nosniff, frame deny, strict referrer policy; same-origin checks on form POSTs; signed CSRF token on the consent form.
- **Rate limiting**: per-user sliding window in the MCP pipeline (per serverless instance; add a shared store for a global limit).
- **Audit**: every write tool, every admin tool, every protected-data access attempt (including denials).

## Threat model
| Threat | Mitigation | Residual risk |
|---|---|---|
| Employer data harvesting | Private by default; search returns pseudonymous opt-in fields only; active subscription required; every access logged and visible to the candidate; candidate can block an employer; rate limit | An employer can still page through *discoverable* anonymous profiles; bounded by rate limit and visible in the candidate's access history |
| Candidate ID enumeration | Random 8-digit pseudonyms not derived from internal IDs; identical "not found" for missing, private and blocked; input regex | Discoverable profiles can be guessed, but they expose nothing identifying |
| Unauthorized resume access | `resume` only via an active, unexpired, employer-specific consent listing it; RLS gives employers no row access to candidate tables | none known |
| Unauthorized contact disclosure | email/phone are separate consentable fields; applications are pseudonymous | none known |
| GitHub token theft | AES-256-GCM at rest, never serialized, revoked at GitHub on disconnect; default scope is empty (public data); private repos need separate `repo` authorization and their names are masked | `TOKEN_ENCRYPTION_KEY` plus DB read access would expose tokens: rotate the key and revoke grants |
| Webhook spoofing | Hash verification plus server-side `verify_payment`; a forged success whose verification fails does not activate | none known |
| Replay attacks | Unique event ids; single-use OAuth codes and checkout tokens; refresh-token rotation | none known |
| Payment fraud | Entitlement only after verified amount and `USD` currency match; success redirect grants nothing; full refund revokes fresher access | PayU-side fraud screening is out of scope |
| Privilege escalation | Self-service roles limited to fresher/employer; admin scope gated; RLS blocks role, suspension and verification writes by clients; high-risk admin tools require `confirm: true`; admin server actions re-verify the role | none known |
| MCP tool misuse | Strict Zod schemas (unknown keys rejected), separate servers and audiences, read/write annotations, no tool executes instructions found in data (job text is returned as data) | A model can still be misled into calling a legitimate tool; consent decisions require the candidate's own explicit field selection |
| OAuth account linking | Exact redirect-URI match, PKCE, `iss` on responses, consent screen shows the signed-in account, GitHub callback requires the browser session to match the user who started the flow | none known |

Known functional limitations are listed in docs/ARCHITECTURE.md.
