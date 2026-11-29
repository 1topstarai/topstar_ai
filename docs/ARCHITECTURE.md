# Architecture

```
ChatGPT --OAuth (PKCE)--> topstar.ai /oauth/* --> Supabase Auth session
   | Bearer (15 min, aud = endpoint)
   v
/api/mcp/{fresher|employer|admin} (stateless Streamable HTTP, one McpServer per request)
   | invokeTool(): strict Zod -> scope+role -> rate limit -> entitlement -> handler -> audit
   v
lib/* services --> Store interface --> SupabaseStore (secret key, server only) | MemoryStore (tests)
```

## Decisions
- **Three endpoints**: separate audiences and scopes isolate admin from user tools; a token for one endpoint is rejected by the others.
- **Stateless Streamable HTTP** (`enableJsonResponse`): Vercel functions are ephemeral; sessions would need shared storage. GET/DELETE return 405.
- **Own OAuth server**: OAuth discovery, PKCE and DCR/CIMD are implemented. The app is both authorization and resource server, so HS256 JWTs are used and no JWKS endpoint is published (`OAUTH_JWKS_URL` is intentionally absent).
- **Service layer plus RLS**: the server uses the Supabase secret key (bypasses RLS), so authorization lives in `lib/` and the tool pipeline. RLS independently protects direct client access; security-definer functions enforce database-side consent rules.
- **UI**: one self-contained MCP Apps widget (`mcp/shared/widget.ts`, MIME `text/html;profile=mcp-app`, URI `ui://widget/everything-careers.html`), rendered per tool via `structuredContent.view`. Dynamic text is inserted with `textContent`.
- **Evidence levels**: claimed, inferred (GitHub), demonstrated (rubric-evaluated assignment >= 60), independently_assessed (quiz >= 70). Only the last two are shown to employers.
- **Score** `lps-1.0.0`: weights 40/30/20/10 from `platform_settings`; missing sources are re-normalised, never penalised.
- **Payments**: INR only. Fresher access is a one-time lifetime purchase. Employer access is a 12-month purchase renewed manually through a new checkout. PayU hosted checkout uses a single-use 30-minute checkout token. No USD pricing, recurring mandates or automatic employer renewal is in scope.
- **i18n**: UI labels in English, Tamil, Hindi, Telugu, Kannada and Malayalam (`lib/i18n`). Employer job text is not translated. Localized strings have not been reviewed by native speakers.

## Known limitations and release gates
- Rate limiting is per serverless instance.
- Rubric evaluation is keyword/length based unless an AI provider is configured. Generated courses and rubrics remain unreviewed until an admin publishes them. Scores are not certifications.
- The widget has not been exercised inside a real ChatGPT client.
- No resume upload flow is wired to Supabase Storage.
- `candidate_data_exports` exists but no tool fulfils export/deletion requests; retention jobs are limited to subscription expiry.
- No external job-feed connector is bundled.
- PayU remains in test mode pending real merchant sandbox end-to-end validation. Automated renewals and mandate flows are intentionally out of scope.
- Notifications are stored but not delivered by email/push.
- The admin website covers dashboard, users, jobs, payments, pricing and privacy. Some administration functions are available only through Admin MCP tools.
- Production deployment, production migrations and live payment activation are separate release actions and require explicit approval.
