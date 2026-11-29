# Consent model

| Level | Who can see what |
|---|---|
| 1 Private (default) | Only the candidate. Not returned by employer search, lookup or any employer tool. |
| 2 Discoverable anonymous | Pseudonymous ID (`EC-########`), preferred role, and only the fields the candidate switched on: general location, education category, availability, score, GitHub-derived evidence; plus demonstrated skills. Never name, email, phone, address, resume, documents, private repos, history. |
| 3 Employer-specific | After an explicit candidate approval, only the approved fields, for that employer, purpose and expiry. |

## Lifecycle
1. Employer (active subscription) calls `request_candidate_introduction` with fields (from a fixed whitelist), reason, purpose, optional job and expiry (1 to 90 days). A notification row is created.
2. The candidate sees employer, company, verification status, job, requested fields, reason, purpose and expiry (`get_employer_share_requests`, privacy dashboard).
3. Candidate may `configure` (narrow fields/expiry), `approve` (must choose >= 1 field, subset of requested; nothing preselected) or `reject` (optionally block the employer).
4. `candidate_share_consents` stores approved fields, purpose, policy version, approved/expiry/revoked timestamps and status.
5. `get_candidate_shared_profile` returns approved fields only and logs every attempt (allowed or denied) in `candidate_data_access_logs`.
6. `revoke_employer_consent` ends access immediately, writes `candidate_consent_revocations`, and tells the candidate that data already copied cannot be erased remotely.

Consent is keyed on (candidate, employer): another employer cannot reuse it. Expired and revoked consents grant nothing. Blocks override everything.

## Enforcement points
`lib/privacy/consent.ts` (application) · RLS policies and SECURITY DEFINER functions in `0002_rls.sql` (database). Both are covered by tests, including the denial log in SQL.

Policy version: `2026-11-v1` (stored on every request and consent).
