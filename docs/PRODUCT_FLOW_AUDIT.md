# Product-flow and missing-pages audit

Audit date: 2026-11-30  
Repository: `1topstarai/topstar_ai`  
Reviewed refs: `main` at `cc74821b820589c2b71ab378a80f97f1605dbe17` and `fix/corrections-payment-profile`  
Method: static review of the recursive Git tree, Next.js page/API routes, landing/auth/pricing/Connect/payment/explore pages, MCP tool modules, architecture, testing and setup documentation.

## Executive summary

The repository contains a working foundation and many backend/MCP capabilities, but it does **not** contain a complete browser-based career platform for either user role. The current web app is primarily a marketing, account, payment hand-off, OAuth-consent and admin shell. Most Fresher and Employer workflows are exposed as ChatGPT/MCP tools rather than as discoverable website pages.

The user-reported “missing pages” concern is supported by the original code inventory. Subsequent commits on the corrections PR branch add a role-aware dashboard entry, initial Fresher and Employer dashboard summary pages, and a checkout-start API. These are first implementation steps, not complete role workspaces or verified payment journeys.

This is a **static code/documentation audit**, not a live browser, real-account, production database, PayU transaction, or ChatGPT-client test. Do not treat any external integration as verified from this audit.

## 1. Route inventory

### Public/user-facing pages found on `main`

- `/` — marketing landing page.
- `/auth/login` — combined sign-in/sign-up form.
- `/explore` — iframe wrapper around the separately hosted jobs site `1topstarai.github.io/topstar-ai-jobs/`.
- `/connect` — ChatGPT connection instructions and Fresher/Employer MCP endpoint URLs.
- `/pricing` — Fresher and Employer plan cards.
- `/privacy` — privacy information.
- `/oauth/authorize` — OAuth consent page.
- `/payment/checkout` — tokenized PayU hand-off page.
- `/payment/return` — displays latest verified payment status for a signed-in user.
- `/resume/qr` — printable QR renderer.
- `/resume/scanner` — offline QR scanner.

### Additional page on the corrections PR branch

- `/profile` — Fresher profile editor (personal/education details, skills and projects).
- `/dashboard` — role-aware redirect to the relevant dashboard.
- `/dashboard/fresher` — initial summary of profile completion, skills, projects, applications, saved jobs, learning paths and access status.
- `/dashboard/employer` — initial summary of company/subscription status, job listings and application counts.
- These pages are only on the PR branch and are not live until merged and deployed; they are dashboard foundations, not complete browser workflows.

### Admin pages found

- `/admin`
- `/admin/users`
- `/admin/employers`
- `/admin/jobs`
- `/admin/payments`
- `/admin/pricing`
- `/admin/privacy`
- `/admin/promo-banner`
- `/admin/scoring`
- `/admin/courses`
- `/admin/assessments`

### Important API routes found

- Auth session and logout.
- OAuth register, authorize/approve, token, revoke and discovery metadata.
- MCP endpoint router for Fresher, Employer and Admin.
- PayU checkout and webhook.
- GitHub OAuth callback.
- Resume current/document/DOCX APIs.
- Scheduled expiry job.
- The corrections PR adds a profile API and an authenticated plan-checkout start API (`/api/payment/start`).

## 2. Confirmed user-flow gaps

### P0 — Checkout continuation has an initial implementation; end-to-end verification remains open

Evidence:
- Pricing buttons link to `/auth/login?role=fresher` and `/auth/login?role=employer`.
- The sign-up page persists the role but, after successful session creation, redirects to `next ?? "/connect"`.
- No selected plan/checkout intent is preserved or resumed by this page.
- Checkout page requires a pre-created payment ID and single-use token (`p` and `t`). The public pricing buttons do not create those values.
- The checkout creation functions are part of the payment service/onboarding tool flow; no public browser route was found that creates the checkout and resumes it after sign-up.

Impact addressed in code: the browser now attempts to resume the chosen plan after authentication. The full email-confirmation, existing-account, expired-link, provider-failure and PayU production journeys still require automated and browser verification.

Required fix:
- Preserve a validated plan intent through sign-up, email confirmation and sign-in.
- After authentication, create the payment server-side for the authenticated user and redirect to the secure single-use checkout URL.
- Preserve the plan for existing users too; reject invalid, expired, mismatched or already-consumed intents.
- Verify with PayU production configuration without making an unintended real charge. Do not claim live payment success until the provider flow is independently verified.

### P0 — Fresher dashboard foundation added; full career workspace remains incomplete

Evidence:
- On `main`, no `/profile` or `/dashboard` page exists.
- The corrections PR adds `/profile`, `/dashboard` and `/dashboard/fresher` with summary metrics and links to existing profile, Explore and Connect routes.
- The dashboard reads account-scoped profile, skills, projects, applications, saved jobs, learning-path and entitlement records.
- Fresher capabilities such as job search details, course/lesson pages, assignments, quizzes, GitHub evidence management, privacy/consent and payment history remain mainly MCP tools or missing browser workflows.

Required pages/workflows:
- Fresher dashboard with profile completion, access/plan status and next steps.
- Jobs search/results/details, save/unsave and application tracking.
- Learning path, course/module/lesson, assignment submission and quiz/assessment pages.
- Resume builder/editor and resume history/download page; upload/storage flow if advertised.
- Skills/evidence and portfolio/project management.
- Account settings, privacy/visibility and consent history.
- Payment history/status and help.

### P0 — Employer dashboard foundation added; full hiring workspace remains incomplete

Evidence:
- On `main`, no Employer-specific website pages or route group exist.
- The corrections PR adds `/dashboard/employer`, showing the signed-in employer's company/subscription status, own job listings, job review states and application counts.
- Employer profile/company profile, job creation/editing, applicant review, candidate discovery/shortlisting and consent-based sharing still rely on MCP tools rather than a complete browser workflow.
- `/admin/employers` remains an administrator page, not an Employer dashboard.

Required pages/workflows:
- Employer onboarding and company profile/verification status.
- Employer dashboard with subscription/access status.
- Create/edit/close job and view moderation status.
- Job list and applicant pipeline.
- Candidate discovery, pseudonymous candidate details, consent request and consent status.
- Shortlists and hiring activity.
- Employer billing/payment history and manual renewal.

### P1 — Sign-in/account recovery is incomplete in the website

Evidence:
- `/auth/login` has email/password sign-in and sign-up.
- The reviewed page does not expose a forgot-password flow, password reset page, resend-confirmation action or clear recovery route.
- Email confirmation can leave the user needing to return and sign in on the same device to finish role persistence.
- No account settings page was found.

Required pages/workflows:
- Forgot password and reset password.
- Resend confirmation / confirmation result page.
- Clear pending-confirmation state and safe resume of role + checkout intent.
- Sign-out and account settings.
- Test expired links, wrong-device confirmation, duplicate account and already-confirmed account.

### P1 — Explore/jobs experience depends on an external iframe

Evidence:
- `/explore` embeds `https://1topstarai.github.io/topstar-ai-jobs/` in an iframe.
- The Next.js repository does not contain the job search/detail pages themselves.
- The repository documentation says no external job-feed connector is bundled.

Risks / required checks:
- Confirm the separate site is maintained, deployed, mobile-friendly and compatible with the production domain.
- Confirm authentication, saved jobs and applications connect to the same account/data as the MCP tools.
- Confirm iframe navigation, cookies, accessibility, error/empty states and availability.
- Provide a first-party fallback if the embedded site is unavailable.
- Clearly distinguish verified/live jobs from demo or external listings.

### P1 — Payment status and failure recovery are thin

Evidence:
- `/payment/return` only shows the latest payment status after sign-in and directs users back to ChatGPT for further status checks.
- No dedicated payment history page or clear success, pending, failure, cancellation, retry or support workflow was found.
- The checkout page is only a hand-off form.

Required pages/workflows:
- Payment result page that identifies the specific order safely.
- Pending confirmation polling/refresh guidance without activating access from the browser redirect.
- Failed/cancelled payment retry that creates a new secure checkout token.
- Payment history, invoice/receipt access if supported, refund/support instructions and entitlement status.
- Employer renewal reminder and manual renewal journey.

### P1 — Privacy/account-data controls are incomplete

Evidence:
- Architecture documentation explicitly says `candidate_data_exports` exists but no tool fulfils export/deletion requests.
- No user-facing privacy settings/dashboard, data export request or account deletion page was found.
- Privacy/consent services exist in the backend, but the website does not expose the full user workflow.

Required pages/workflows:
- Profile visibility controls and consent request history.
- View/revoke active employer access/consents.
- Request/download personal data export.
- Account deletion request and status, with retention/legal handling.
- Explain what data is private, shared, retained and deleted.

### P1 — Notifications are not delivered

Evidence:
- Architecture documentation says notifications are stored but not delivered by email/push.
- No notification inbox/preferences page or delivery-status page was found.

Required work:
- In-app notification inbox and read/unread state.
- Email delivery for critical events only after provider configuration and verified templates.
- Preferences, unsubscribe handling and delivery-failure visibility.
- Do not advertise notifications as delivered until the provider integration is working.

### P1 — ChatGPT connection flow needs real-client verification and a clearer bridge

Evidence:
- `/connect` provides setup instructions and endpoint URLs.
- OAuth and MCP routes exist, but setup documentation explicitly says the OAuth handshake/widget were not verified inside a real ChatGPT client.
- Most product functionality is only visible inside the MCP widget, not as website pages.
- The current Connect page does not provide a complete signed-in account home or clear way to manage the connection.

Required checks:
- Test Fresher, Employer and Admin endpoint isolation in ChatGPT developer mode.
- Verify OAuth discovery, consent, approval, token refresh/revocation and reconnect.
- Verify tool/widget loading, external checkout link opening, errors and account switching.
- Provide a website connection status/help page without exposing secrets.

### P2 — Resume journey is incomplete

Evidence:
- Resume QR renderer/scanner pages exist.
- Resume current/document/DOCX APIs exist.
- Architecture docs explicitly state there is no resume upload flow wired to Supabase Storage.
- No browser resume editor/builder, file library or upload page was found.

Required pages/workflows:
- Resume builder and edit/save experience.
- Download/export page with access and entitlement checks.
- Secure upload/storage if upload is a supported feature.
- QR export/scanner help and safe sharing controls.
- Clear empty state when no resume exists.

### P2 — Branding/terminology and navigation consistency

Evidence:
- Sign-up radio button says “Job seeker” while other product surfaces use “Fresher”.
- Landing-page nav does not expose a full Fresher/Employer workspace; the current page set is sparse relative to the platform's advertised career and hiring capabilities.
- Documentation contains legacy technical widget identifiers and payment/setup notes that should be reviewed for consistency with the current INR manual-renewal model and production configuration.

Required fix:
- Use “Fresher” consistently in visible product language; keep internal role key `fresher`.
- Provide role-aware navigation and breadcrumbs.
- Review all visible CTAs against the actual route inventory and remove or redirect dead ends.
- Reconcile setup docs with current approved INR pricing and current PayU configuration; never publish credentials.

## 3. Role journey matrix

| Journey | Current repository evidence | Audit result |
|---|---|---|
| Visitor → landing → explore | Landing page and Explore iframe exist | Partial; external dependency needs validation |
| Visitor → pricing → signup → checkout | Pricing and auth exist; auth redirects to Connect; public checkout intent is not resumed | Broken / P0 |
| Fresher → profile | No page on main; profile page/API on corrections PR | Partial; PR not deployed and no dashboard |
| Fresher → jobs → saved jobs/applications | MCP tools exist; only Explore iframe in web app | No first-party web journey |
| Fresher → learning/assessments | MCP tools/backend exist; admin course/assessment pages only | No Fresher web journey |
| Fresher → resume | APIs and QR tools/pages exist | Partial; no builder/upload/library |
| Employer → onboarding/company | MCP tools exist | No Employer web journey |
| Employer → post/manage jobs/applicants | MCP tools exist | No Employer web journey |
| Employer → subscription/renewal | payment service/MCP tools exist | No browser billing journey |
| User → password recovery/settings | No relevant pages found in route inventory | Missing |
| User → privacy/export/delete | Backend consent foundations; docs say export/delete not implemented | Incomplete |
| User → notifications | Notifications stored; docs say not delivered | Incomplete |
| Admin → manage platform | Admin route group and admin MCP tools exist | Website exists; must still run role/security tests |
| User → connect ChatGPT | Connect + OAuth/MCP routes exist | Code exists; real ChatGPT client not verified |

## 4. Priority implementation plan

1. **P0:** Repair pricing → account → checkout continuation for Fresher and Employer.
2. **P0:** Build role-aware dashboard/navigation and complete Fresher and Employer browser workspaces, beginning with the pages needed to complete the advertised paid journeys.
3. **P1:** Add password recovery, email-confirmation recovery, account settings and safe return-to-flow handling.
4. **P1:** Add payment status/history/failure/retry/renewal screens.
5. **P1:** Add privacy controls, consent history, data export/deletion workflow.
6. **P1:** Verify and harden the external Explore integration and first-party fallback.
7. **P1:** Add notification inbox and only then enable actual email/push delivery.
8. **P1:** Run real ChatGPT client verification for all three MCP audiences.
9. **P2:** Complete resume builder/upload/library and QR journey.
10. **P2:** Standardize Fresher terminology, navigation, empty/error/loading states, accessibility and responsive layouts.

## 5. Release and verification gates

- Run `npm run typecheck`, `npm run lint`, `npm test`, `npm run build`, and `npm run check:secrets` on the final PR head.
- Test all browser journeys on desktop and mobile with fresh and returning accounts for both roles.
- Test role isolation and direct URL/API access for Fresher, Employer and Admin.
- Apply the full ordered database migration chain to a clean staging Supabase project; current tests cover only migrations 0001–0002 and seed.
- Verify PayU with the merchant-supported flow and production configuration without triggering an unintended charge; never trust the browser return URL to activate access.
- Test OAuth and the MCP widget inside an actual ChatGPT client.
- Verify external Explore site availability and account/data integration.
- Do not mark features complete based only on route existence or unit tests. Do not deploy or activate unverified payment behavior.

## 6. Explicit limitations of this audit

This review could inspect the repository source and docs, but could not:
- sign into the live website as each role;
- inspect private production Supabase rows or execute production queries;
- exercise live PayU checkout/webhooks or issue a charge/refund;
- verify the external GitHub Pages job site at runtime;
- connect to a real ChatGPT client;
- run the project locally or execute CI from this GitHub-only review.

These checks remain open and must not be reported as passed.


## 7. Follow-up implementation update — 2026-11-30

The corrections PR subsequently added:
- A plan-aware pricing-to-auth-to-checkout continuation, including a new authenticated server route to create a PayU checkout from server-side plan pricing.
- A role-aware dashboard route and initial Fresher and Employer dashboard summaries.
- Dashboard navigation from the Connect and Fresher profile pages.
- The visible sign-up role label changed from “Job seeker” to “Fresher”.
- PayU environment selection now maps both `production` and `live` values to PayU's production endpoints; automated coverage was added. The previous mapping would have selected test endpoints for the owner's `production` value.
- Updated comparison capability marks and a visible list of provider source links on the Connect page.

These additions are not considered release-complete. The checkout path needs automated and browser verification; the dashboards are summary foundations rather than full workspaces; terminology needs a whole-product search; and comparison claims need a final human review. No successful CI run, browser journey, live PayU transaction or production deployment is recorded for this update.
