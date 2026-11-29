# Architecture

```
ChatGPT --OAuth (PKCE)--> topstar.ai /oauth/*  --> Supabase Auth session (user signs in on the site)
   | Bearer (15 min, aud = endpoint)
   v
/api/mcp/{fresher|employer|admin}   (stateless Streamable HTTP, one McpServer per request)
   |  invokeTool(): strict Zod -> scope+role -> rate limit -> entitlement -> handler -> audit
   v
lib/* services --> Store interface --> SupabaseStore (secret key, server only) | MemoryStore (tests)
```

## Decisions
- **Three endpoints**: separate audiences and scopes isolate admin from user tools; a token for one endpoint is rejected by the others.
- **Stateless Streamable HTTP** (`enableJsonResponse`): Vercel functions are ephemeral; sessions would need shared storage. GET/DELETE return 405.
- **Own OAuth server**: ChatGPT requires OAuth 2.1 with discovery, PKCE and DCR or CIMD. The app is both authorization and resource server, so HS256 JWTs are sufficient and no JWKS endpoint is published (`OAUTH_JWKS_URL` is intentionally absent). ChatGPT's CIMD client id (`https://chatgpt.com/oauth/client.json`) and DCR are both accepted; for CIMD clients the redirect URI must match ChatGPT's two documented patterns.
- **Service layer plus RLS**: the server uses the Supabase secret key (bypasses RLS), so authorization lives in `lib/` and the tool pipeline. RLS (migration 0002) independently protects direct client access and provides SECURITY DEFINER functions replicating the consent rules.
- **UI**: one self-contained MCP Apps widget (`mcp/shared/widget.ts`, MIME `text/html;profile=mcp-app`, URI `ui://widget/everything-careers.html`), rendered per tool via `structuredContent.view`. Job cards use accessible Previous/Next buttons (no swipe). Dynamic text is inserted with `textContent` only. Tool `_meta` carries `ui.resourceUri`, `openai/outputTemplate` and `securitySchemes`.
- **Evidence levels**: claimed, inferred (GitHub), demonstrated (rubric-evaluated assignment >= 60), independently_assessed (quiz >= 70). Only the last two are shown to employers. Watching a lesson counts for nothing.
- **Score** `lps-1.0.0`: weights 40/30/20/10 from `platform_settings` (admin-configurable); missing sources are re-normalised, never penalised; confidence derives from evidence count and coverage.
- **Payments**: PayU hosted checkout via a self-posting form behind a single-use 30-minute checkout token (the link carries no account credential). USD is never converted; creation fails closed unless `PAYU_USD_ENABLED=true`.
- **i18n**: UI labels in English, Tamil, Hindi, Telugu, Kannada, Malayalam (`lib/i18n`). Language is stored on the candidate profile. Employer job text is never translated. The Tamil/Hindi/Telugu/Kannada/Malayalam strings were not reviewed by native speakers.

## Known limitations
- Rate limiting is per serverless instance.
- Rubric evaluation is keyword/length based unless an AI provider is configured (then a +/-15 bounded adjustment). Generated courses are labelled unreviewed, and rubrics `rubric_reviewed=false`, until an admin publishes them. Scores are not certifications.
- The widget renders most views as key/value cards; job cards, courses, lessons, scores, plans, payment, privacy, sharing requests and candidates have dedicated renderers. No swipe gestures. It has not been exercised inside a real ChatGPT client.
- No resume upload flow (the `resume` field is a storage path); Supabase Storage policies are not wired to a tool.
- `candidate_data_exports` exists but no tool fulfils export/deletion requests; retention jobs are limited to subscription expiry.
- No external job-feed connector is bundled; employer/admin creation, dedupe, approval and demo labelling are implemented.
- PayU recurring (`si_transaction`, mandate id capture) follows PayU's documented command shapes but is **unverified against a live merchant**. Renewal scheduling is not automated: add a job that calls `startRenewal` before each paid-through date, and note PayU may require a pre-debit notification step that is not automated here.
- Notifications are stored in `notifications` but not delivered by email/push.
- The admin website covers dashboard, users, jobs, payments, pricing and privacy. Course authoring, refunds, cancellations, score weights, settings and disputes are done through Admin MCP tools.
- Save-job and a few helper tools exist beyond the specified list (`save_job`, `open_everything_careers`).
