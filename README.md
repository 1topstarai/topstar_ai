# topstar.ai

Privacy-first career platform for freshers and employers, delivered as a **ChatGPT App** (remote MCP server + MCP Apps UI) with a Next.js site for sign-up, OAuth consent, PayU checkout hand-off, privacy dashboard and admin.

> **Repository status:** automated validation and local database tests have been developed, but repository documentation and feature branches are still being reconciled. A successful local build or GitHub CI run does not prove that the application is deployed, connected to live Supabase/PayU services, or published in ChatGPT. External integrations require separate staging validation.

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

## Batch execution

Repository updates are delivered sequentially as separate pull requests from fresh branches. Every batch must pass strict automated checks and review. Production deployment requires explicit approval.

See [docs/BATCH_EXECUTION_PLAN.md](docs/BATCH_EXECUTION_PLAN.md) for the eight-batch roadmap, acceptance criteria, existing draft PR inventory, and known migration/payment integration conflicts.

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

## Fresher profile and privacy

Freshers create a structured profile. Candidate visibility and employer disclosure are intended to be controlled by explicit privacy settings and request-specific consent. Protected fields must not be exposed merely because a candidate has registered, paid, or created a profile. Review the security and privacy batch acceptance criteria before enabling the corresponding production flows.

## Layout

`app/` Next.js routes · `lib/` domain services (consent, payments, scoring, learning, GitHub, auth) · `mcp/` tool definitions, server, widget · `database/` migrations + seed · `tests/` · `docs/`.

## External services and release requirements

Deployment requires separately configured and validated services, including Supabase, PayU merchant credentials, GitHub OAuth, the hosting project, and ChatGPT app configuration. Optional AI provider credentials enable external AI functionality. Keep provider credentials server-side and out of source control.

Before applying database changes, review the complete ordered migration chain and validate it on staging. Existing feature branches contain conflicting migration numbers and differing payment assumptions; see the conflict register in [docs/BATCH_EXECUTION_PLAN.md](docs/BATCH_EXECUTION_PLAN.md). Do not apply migrations from an individual draft branch directly to production.

See [docs/TESTING.md](docs/TESTING.md) for existing test coverage and its external-integration limitations, and [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for system design and known limitations.
