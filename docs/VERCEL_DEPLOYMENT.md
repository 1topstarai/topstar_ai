# Vercel deployment

1. Import the repository in Vercel (framework: Next.js). Node 20+.
2. Set the production domain to `topstar.ai` (Project > Domains) and point DNS as Vercel instructs.
3. Add every variable from `.env.example` (Production and Preview). Generate secrets:
   - `OAUTH_SIGNING_SECRET`: `node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"`
   - `TOKEN_ENCRYPTION_KEY`: 32 random bytes, base64
   - `CRON_SECRET`: random string (Vercel Cron sends it as a Bearer token)
   - `NEXT_PUBLIC_APP_URL` and `OAUTH_ISSUER_URL`: `https://topstar.ai`
4. `vercel.json` already sets a daily cron (`/api/cron/expire`) and a 60 s limit for the MCP function.
5. After deploy: `curl https://topstar.ai/.well-known/oauth-authorization-server` and `curl -i -X POST https://topstar.ai/api/mcp/fresher` (expect 401 with `WWW-Authenticate: Bearer resource_metadata=...`).
6. Run `npm run build && npm run check:secrets` in CI.

Why these routes: the MCP endpoints are separate per audience (`/api/mcp/{fresher,employer,admin}`); the protected-resource metadata lives at `/.well-known/oauth-protected-resource/api/mcp/<ns>` (RFC 9728 path-suffix form) so each endpoint advertises its own resource identifier.

Serverless notes: no local storage or long-running processes are used. Rate limiting is per instance. Schedule a renewal job (see PAYU_SETUP) if you use recurring billing.
