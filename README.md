# topstar.ai

Privacy-first career platform for freshers and employers, delivered as a **ChatGPT App** (remote MCP server + MCP Apps UI) with a Next.js site for sign-up, OAuth consent, PayU checkout hand-off, privacy dashboard and admin.

> **Release status:** PRs #5–#9 are merged to `main` and the GitHub Actions main-branch CI run passed. This does not establish that the application is deployed, connected to live Supabase/PayU services, or published in ChatGPT. The Vercel status check has reported an account build-rate-limit failure. External integrations require separate staging validation.

## Development

```bash
npm ci
cp .env.example .env.local      # fill in values (see docs/)
npm run typecheck
npm run lint
npm test
npm run build
npm run check:secrets
npm run dev
```

The same validation commands run in GitHub Actions for pull requests targeting `main` and pushes to `main`. CI does not require production credentials and does not perform a deployment.

## Application endpoints

The application is designed to expose these routes when deployed at its configured canonical origin:

| Purpose | Path |
|---|---|
| Fresher MCP | `/api/mcp/fresher` |
| Employer MCP | `/api/mcp/employer` |
| Admin MCP | `/api/mcp/admin` |
| OAuth server metadata | `/.well-known/oauth-authorization-server` |
| PayU webhook | `/api/payu/webhook` |
| GitHub OAuth callback | `/api/github/callback` |
| Admin site | `/admin` |

Do not treat these paths as proof of a live deployment. Verify the target environment and deployment status independently.

## Pricing and payments

**The approved pricing model is INR only.** Fresher access is a one-time lifetime purchase. Employer access is purchased for 12 months and renewed manually by starting a new checkout. USD pricing, recurring mandates and automatic employer renewals are out of scope. PayU remains in test mode until merchant sandbox end-to-end verification is complete; do not enable live collection based only on local tests or GitHub CI.

## Fresher profile and privacy

Freshers create a structured profile. Candidate visibility and employer disclosure are intended to be controlled by explicit privacy settings and request-specific consent. Protected fields must not be exposed merely because a candidate has registered, paid, or created a profile. Review the security and privacy acceptance criteria before enabling the corresponding production flows.

## Layout

`app/` Next.js routes · `lib/` domain services (consent, payments, scoring, learning, GitHub, auth) · `mcp/` tool definitions, server, widget · `database/` migrations + seed · `tests/` · `docs/`.

## External services and release requirements

Deployment requires separately configured and validated services, including Supabase, PayU merchant credentials, GitHub OAuth, the hosting project, and ChatGPT app configuration. Optional AI provider credentials enable external AI functionality. Keep provider credentials server-side and out of source control.

Apply database changes only after reviewing the ordered migration list in [database/README.md](database/README.md), validating the full chain on a clean staging database, and confirming that the deployed application is compatible. The current SQL test suite executes migrations `0001` and `0002` plus the seed; it does not yet prove that migrations `0004`–`0008` apply cleanly to a real Supabase project.

See [docs/TESTING.md](docs/TESTING.md) for test coverage and external-integration limitations, and [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for system design and known limitations. Production deployment, production migrations, and live payment activation each require separate explicit approval.
