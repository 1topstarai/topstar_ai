# EVERYTHING CAREERS

Privacy-first career platform for freshers and employers, delivered as a **ChatGPT App** (remote MCP server + MCP Apps UI) with a Next.js site for sign-up, OAuth consent, PayU checkout hand-off, privacy dashboard and admin. Production site: **https://topstar.ai**.

> Status: code complete and verified locally (typecheck, lint, 94 automated tests, production build, bundle-secret scan, SQL migrations executed on a real Postgres engine). **Nothing here has been deployed, connected to a live Supabase project, charged through PayU, or published in ChatGPT.** See "What needs credentials" below.

## Quick start
```bash
npm install
cp .env.example .env.local      # fill in values (see docs/)
npm run typecheck && npm run lint && npm test
npm run build && npm run check:secrets
npm run dev
```
Apply `database/migrations/0001_schema.sql`, `0002_rls.sql`, then `database/seed.sql` to your Supabase project (docs/SUPABASE_SETUP.md).

## Endpoints (production)
| Purpose | URL |
|---|---|
| Fresher MCP | https://topstar.ai/api/mcp/fresher |
| Employer MCP | https://topstar.ai/api/mcp/employer |
| Admin MCP | https://topstar.ai/api/mcp/admin |
| OAuth server metadata | https://topstar.ai/.well-known/oauth-authorization-server |
| Resource metadata | https://topstar.ai/.well-known/oauth-protected-resource/api/mcp/{fresher,employer,admin} |
| OAuth authorize / token / register / revoke | https://topstar.ai/oauth/{authorize,token,register,revoke} |
| PayU webhook | https://topstar.ai/api/payu/webhook |
| GitHub OAuth callback | https://topstar.ai/api/github/callback |
| Admin site | https://topstar.ai/admin |

## Layout
`app/` Next.js routes · `lib/` domain services (consent, payments, scoring, learning, github, auth) · `mcp/` tool definitions, server, widget · `database/` migrations + seed · `tests/` · `docs/`.

## What needs credentials (not verifiable here)
Supabase project, PayU merchant account (USD/international and recurring/SI enabled), GitHub OAuth app, AI provider key (optional; a deterministic template/rubric fallback is used without it), Vercel project, ChatGPT developer mode / app submission. Details in `docs/`.

See `docs/ARCHITECTURE.md` for design and known limitations, and `docs/TESTING.md` for exactly what was and was not tested.
