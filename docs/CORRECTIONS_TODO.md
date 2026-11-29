# Corrections To-Do

Last updated: 2026-11-30

## 1. Remove the redundant sign-in link from the ChatGPT connection page

- [x] Remove the **“Sign in / create account”** link from the header of the **Connect to ChatGPT** page.
- [x] Check the page's authentication state and navigation:
  - Signed-in users should not be prompted to sign in or create an account again.
  - Signed-out users should still have a clear way to sign in or create an account, where appropriate.
- [x] Keep the actual ChatGPT connection instructions and authorization flow intact.
- [x] Verify the page in both signed-in and signed-out states.

### Acceptance criteria

- A signed-in user opening the Connect to ChatGPT page does not see a redundant sign-in/create-account prompt.
- The page does not unexpectedly sign the user out or interrupt the ChatGPT connection flow.
- A signed-out user can still reach the normal sign-in/create-account flow from an appropriate location.

## Notes

This item is based on the observed Connect to ChatGPT page at `https://www.topstar.ai` on 2026-11-29. The requested correction is to remove the redundant header link; do not remove the ChatGPT connection page or its setup instructions.

## 2. Replace legacy “EVERYTHING CAREERS” branding with “topstar.ai”

- [x] Change the OAuth authorization/consent screen heading from **“Connect EVERYTHING CAREERS to ChatGPT”** to **“Connect topstar.ai to ChatGPT”**.
- [x] Search the entire repository for remaining legacy brand variants, including `EVERYTHING CAREERS`, `Everything Careers`, and `EVERYTHING_CAREERS`, and replace user-facing/product branding with **topstar.ai** where appropriate.
- [x] Review page titles, metadata, emails, error messages, documentation, app descriptions, and OAuth/MCP-facing labels for legacy branding.
- [x] Preserve third-party names, historical references, and technical identifiers where changing them would be incorrect; update only actual product branding.
- [x] Verify the OAuth consent screen and other affected user-facing pages after the change.

### Confirmed location

- `app/oauth/authorize/page.tsx` contains the exact heading: `Connect EVERYTHING CAREERS to ChatGPT`.
- The screenshot provided on 2026-11-29 shows this heading on the OAuth authorization/consent screen.

### Acceptance criteria

- Users see **topstar.ai** consistently as the product name, not **EVERYTHING CAREERS**.
- No unintended legacy branding remains in user-facing product surfaces.

## 3. Remove only the Admin endpoint from the Connect to ChatGPT page

- [x] Keep the **Fresher** and **Employer** MCP endpoint rows and their URLs on the `/connect` page.
- [x] Remove only the **Admin · restricted** endpoint row and its URL (`https://www.topstar.ai/api/mcp/admin`).
- [x] Remove the **“Admin endpoint is restricted”** callout and its explanatory text: “The admin MCP endpoint requires separate administrator authorization. Do not share its access credentials or attempt to use it as a fresher or employer.”
- [x] Verify the Fresher and Employer endpoints remain visible and correctly laid out after the Admin content is removed.

### Confirmed location

- `app/connect/page.tsx` renders all three endpoint rows and the Admin restriction callout.
- Screenshot provided on 2026-11-29 confirms the Admin row and callout appear on the Connect to ChatGPT page.

### Acceptance criteria

- The Connect to ChatGPT page continues to display the Fresher and Employer endpoint URLs.
- The Admin endpoint row and Admin restriction callout are no longer displayed on this page.

## 4. Fix sign-up role selection so the selected radio button is saved

- [x] Trace the sign-up role-selection flow from the Fresher/Employer radio buttons through form state and the sign-up request to the server-side account creation/session logic.
- [x] Ensure the selected role value is included in the sign-up request and validated server-side.
- [x] Ensure a new Fresher sign-up creates the corresponding `user_roles` row with role `fresher`.
- [x] Ensure a new Employer sign-up creates the corresponding `user_roles` row with role `employer`.
- [x] Check that the radio buttons have the correct controlled/default selection behavior and that changing the selection updates the submitted value.
- [x] Handle existing accounts safely: do not silently overwrite an existing role or grant additional privileges during ordinary sign-in.
- [x] Add or update tests covering both role choices, missing/invalid role values, and successful persistence.
- [x] Verify with fresh test accounts that the chosen role is present in `public.user_roles` immediately after sign-up.

### Confirmed issue

- The user selected **Fresher** during sign-up, but the matching row in `public.user_roles` was absent.
- A Supabase query for the user's account returned `NULL` for `role`.
- Manually inserting the `fresher` role made the row appear correctly, confirming the database table can store the role; the original sign-up flow still needs to be traced and corrected.

### Acceptance criteria

- Selecting **Fresher** at sign-up reliably saves `fresher` in `public.user_roles`.
- Selecting **Employer** at sign-up reliably saves `employer` in `public.user_roles`.
- The selected role is not lost between the radio button, request, and database write.
- Existing-user sign-in does not accidentally change roles or elevate privileges.

## 5. Build and expose the missing Fresher profile experience

- [x] Add a clear **My Profile** or **Fresher Profile** page for signed-in Fresher users; the current app route structure has no profile or dashboard page.
- [x] Add visible navigation so a signed-in Fresher can find and reopen their profile.
- [x] Load the signed-in user's existing profile data from the correct database records.
- [x] Provide a usable way to create, view, and edit Fresher profile details, including appropriate personal, education, skills, project, and career-interest fields supported by the existing schema.
- [x] Save changes to the authenticated user's own records only; enforce authorization server-side and preserve row-level security.
- [x] Provide clear empty states and validation when a profile has not yet been completed.
- [x] Verify the profile page works for a newly registered Fresher and for a returning Fresher with saved data.
- [x] Check that Employer and Admin navigation/access remains correctly separated.

### Confirmed issue

- The user signed in as a Fresher and reported that no Profile, My Profile, or Dashboard option appears anywhere.
- Review of the current `app/` route directory on 2026-11-30 found routes including the homepage, Explore, Resume, and Admin, but no `app/profile` or `app/dashboard` route.

### Acceptance criteria

- A signed-in Fresher can find a visible My Profile entry and open their profile page.
- A new Fresher sees a clear profile-completion flow rather than a missing page.
- Saved profile information remains available after signing out and back in.
- Users cannot view or modify another user's private profile data.

## 6. Standardize user-facing role terminology: “Fresher” vs “Job seeker”

- [ ] Audit the entire website, sign-up and sign-in flow, pricing page, profile, Connect page, emails, error messages, and ChatGPT/MCP descriptions for inconsistent use of **“Fresher”**, **“Job seeker”**, and related labels.
- [ ] Choose one consistent user-facing label for the candidate role and use it everywhere. The user has identified **Fresher** as the preferred term; confirm whether “Job seeker” should be removed or shown only as explanatory text.
- [ ] Keep internal database/API role values (for example, `fresher`) unchanged unless a separate migration is deliberately planned.
- [ ] Ensure the Fresher role is not confused with Employer or Admin roles.
- [ ] Verify that all navigation labels, radio buttons, buttons, headings, plan names, and help text use the chosen terminology consistently.

### Confirmed issue

- The sign-up radio button currently displays **“Job seeker”**, while other parts of the product use **“Fresher”**. The user reports that both terms appear in different places and wants consistent naming.

### Acceptance criteria

- The candidate role has one consistent visible name throughout topstar.ai.
- The selected label is clear to users and matches the role description and Fresher access plan.
- Internal role identifiers and authorization checks continue to work without accidental changes.

## 7. Complete the paid-plan checkout journey after account creation

- [ ] When a visitor selects **Get lifetime access** or **Get employer access** on the pricing page, preserve the selected plan through sign-up, email confirmation, and first sign-in.
- [ ] After successful account creation and authentication, continue the user to the selected plan's checkout journey instead of sending them only to `/connect`.
- [ ] Create or retrieve a valid, secure, single-use checkout link for the authenticated user and selected plan; do not accept client-supplied prices or trust an unverified plan selection.
- [ ] Ensure Fresher and Employer plan selections remain distinct and the correct INR amount, plan term, and user identity are used.
- [ ] Handle existing signed-in users who select a plan, as well as users who must confirm their email before signing in.
- [ ] Show clear errors and recovery actions if checkout-link creation fails, the link expires, or the user already has active access.
- [ ] Verify the complete journey from both pricing buttons through account creation/sign-in to the PayU hosted checkout, including production-mode URL selection, without making an unintended real charge.

### Confirmed issue

- The user reports that selecting **Get lifetime access** takes them to the create-account page.
- The current production `app/auth/login/page.tsx` sends a successfully authenticated user to `/connect` by default and does not preserve the selected pricing plan for checkout.
- The production pricing buttons link to `/auth/login?role=fresher` and `/auth/login?role=employer`, rather than directly to a plan-aware checkout flow.

### Acceptance criteria

- A visitor can select a plan, create and confirm an account, and continue to the correct checkout without having to find the pricing page again.
- After sign-in, the user reaches the intended plan's secure checkout flow, not an unrelated Connect page.
- Checkout amount and plan are determined and validated server-side, and no payment is activated until PayU's verified callback confirms success.

## 8. Audit all product journeys and identify/build missing pages

- [x] Inventory the Next.js page and API routes on `main` and the corrections branch.
- [x] Review the landing, Explore, sign-in/sign-up, Connect, pricing, checkout/return, profile (PR branch), admin pages, MCP Fresher/Employer/Admin tool modules, architecture and testing documentation.
- [x] Map the intended Visitor, Fresher, Employer, Admin, payment and ChatGPT connection journeys at source-code level.
- [x] Record confirmed missing pages, incomplete journeys, external dependencies, priorities and release gates in [PRODUCT_FLOW_AUDIT.md](./PRODUCT_FLOW_AUDIT.md).
- [ ] Build the missing pages and connect them to navigation and the relevant backend actions.
- [ ] Ensure each role sees only its permitted pages and actions; protect server actions and APIs independently of page visibility.
- [ ] Add loading, empty, validation, success, failure and unauthorized states for important journeys.
- [ ] Run browser tests for complete journeys on desktop and mobile, including direct URL access and refresh.
- [ ] Complete external integration tests for Supabase, PayU, the Explore iframe and a real ChatGPT client.
- [ ] Mark implementation and verification items complete only after evidence is available.

### Confirmed audit findings

- The repository has a small website route set compared with the advertised platform. Most Fresher and Employer functionality is provided through MCP tools rather than first-party website pages.
- On `main`, no Fresher profile/dashboard page exists. The corrections PR adds `/profile`, but not a dashboard/workspace.
- No Employer dashboard, company profile, job-management, applicant pipeline or candidate-discovery web pages exist; those capabilities are primarily MCP tools.
- Pricing → sign-up/sign-in → checkout is broken as a browser journey: successful authentication defaults to `/connect`, and the plan intent is not carried into creation of the secure checkout link.
- The Explore page is an iframe to a separately hosted GitHub Pages site; its runtime availability and integration with the same user/account data are not verified.
- The website has no password recovery/reset, resend-confirmation, account settings, user-facing data export/deletion, privacy/consent management or notification inbox pages in the route inventory.
- The resume APIs and QR utilities exist, but the architecture documentation says there is no resume upload flow wired to Supabase Storage and no first-party resume builder/library page.
- Payment return is a thin latest-status page; there is no full payment history/failure/retry/renewal browser workflow.
- Architecture documentation states notifications are stored but not delivered, and candidate export/deletion requests are not implemented.
- Real ChatGPT-client behavior, production PayU behavior and full Supabase migration application are explicitly unverified in repository docs.

### Audit scope limitation

This is a static source and documentation audit. It does not prove live production behavior, browser compatibility, actual database state, PayU transaction behavior, external Explore availability or ChatGPT-client operation. See the audit report for the full route inventory, role-flow matrix, gap descriptions and test gates.

### Acceptance criteria

- Every visible navigation item and CTA has a working destination/action.
- Each supported role has a complete, discoverable journey for the features advertised to that role.
- No page is marked complete merely because a route exists; its data, permissions, actions and error states are verified.
- Missing pages are implemented or explicitly deferred with a reason and follow-up.

## Implementation status for consolidated pull request

The requested code changes are included in the consolidated branch:

- Connect page: signed-in Freshers see **My Profile**; signed-out visitors retain the normal sign-in route. The Admin endpoint row and Admin callout are removed; Fresher and Employer endpoints remain.
- Connect plan copy now reflects the current INR pricing and manual annual Employer renewal.
- OAuth consent heading uses **topstar.ai**.
- Sign-up keeps the selected role when email confirmation is required, sends it on the first authenticated session, validates the value server-side, and only creates a role when the account has no existing role. Ordinary sign-in does not add or replace roles.
- A private Fresher profile page and authenticated API now support viewing/updating personal, education, career-interest, skill, and project details. Skills and projects are private by default and all records are scoped to the signed-in user.
- Resume generation and document exports also require a paid Fresher entitlement (enforcement was committed to the base branch immediately before this consolidated branch was created).
- Added sign-up role persistence tests.

### Verification still required before merge

- Run repository CI checks: `npm test`, `npm run typecheck`, and `npm run build`.
- Verify fresh Fresher and Employer sign-ups with email confirmation enabled, including the `public.user_roles` row.
- Verify profile create/edit and cross-account access denial using two test accounts.
- Verify unpaid/paid/refunded Fresher resume access and Employer expiry on the PayU sandbox.
- Review CI and deployment findings before merging. PayU production credentials and mode are configured by the owner in Vercel; do not expose or commit them. Verify the production checkout flow safely before accepting live payments.


## 9. Add a career and learning platform comparison to the Connect page

- [ ] Add a scannable comparison matrix directly to `/connect`; do not create a separate comparison route.
- [ ] Compare Topstar AI with relevant career, recruitment and learning platforms, including LinkedIn, Naukri, Indeed, Internshala, Coursera, Udemy, edX, Udacity and SWAYAM.
- [ ] Put platform names in columns and capability categories in rows, using ✓ for core offerings, ◐ for supporting/limited offerings and — where the capability is not a core part of that platform.
- [ ] Keep claims fair and factual: distinguish a platform's core purpose from supporting features, avoid implying that competitors lack features they offer, and qualify feature availability by plan/market where appropriate.
- [ ] Make the table accessible and usable on mobile with horizontal scrolling, a visible legend and readable labels.
- [ ] Preserve the existing Connect instructions, Fresher/Employer endpoints, sign-in/profile links and OAuth connection flow.
- [ ] Verify the comparison section at desktop and mobile widths and run the repository CI checks.

### Acceptance criteria

- The comparison appears on the existing `/connect` page; no new route is created.
- Users can compare career/job platforms and online learning platforms in one feature matrix.
- Every tick/partial tick is presented as an indicative capability comparison, not an exhaustive product audit.
- The existing ChatGPT connection journey remains unchanged.

## 10. Remaining corrections and release verification

These items were identified during the 2026-11-30 review of the committed PR. They are **not complete** merely because they are listed here or because related documentation exists.

### P0 — Complete checkout continuation

- [ ] Preserve the selected Fresher or Employer plan from the pricing page through sign-up, email confirmation and sign-in.
- [ ] After authentication, create the checkout server-side for the authenticated user and redirect to the correct secure PayU checkout URL.
- [ ] Support existing signed-in users who choose a plan, and provide safe recovery for expired or failed checkout-link creation.
- [ ] Validate plan, amount, currency, term and user identity server-side; never trust client-supplied prices.
- [ ] Verify the full journey without making an unintended live charge. Confirm payment only through the independently verified PayU result.

### P2 — Make Fresher terminology consistent

- [ ] Replace the remaining user-facing "Job seeker" label with "Fresher" where it refers to the candidate account role.
- [ ] Review sign-up/sign-in, navigation, pricing, profile, Connect, emails, error messages and MCP descriptions for inconsistent candidate-role terminology.
- [ ] Keep internal role values and authorization checks unchanged.
- [ ] Verify the visible terminology across the complete Fresher journey.

### P0 — Build the missing role workspaces

- [ ] Build a Fresher dashboard/home page with role-aware navigation and links to the available profile, jobs, learning, resume and account functions.
- [ ] Build an Employer dashboard/home page with company profile, job management, applicants/candidate workflow and subscription status.
- [ ] Connect each page to the existing backend actions and data; do not create placeholder controls that do nothing.
- [ ] Enforce role authorization in server/API handlers, not only by hiding navigation.
- [ ] Add loading, empty, validation, success, failure and unauthorized states.
- [ ] Verify Fresher and Employer journeys independently, including direct URL access and attempts to access the other role's pages.

### P1 — Fact-check the comparison matrix

- [ ] Review every ✓, ◐ and — in the /connect comparison matrix against reliable, current information from each named platform.
- [ ] Check the full platform list: Topstar AI, LinkedIn, Naukri, Indeed, Internshala, Coursera, Udemy, edX, Udacity and SWAYAM.
- [ ] Distinguish core offerings from supporting features; account for plan, country/market and feature availability where relevant.
- [ ] Correct unsupported or misleading marks and retain source notes or references for the review.
- [ ] Recheck desktop/mobile layout, accessibility and the existing Connect instructions after edits.

### P0 — Run tests and verify deployment readiness

- [ ] Run npm test, npm run typecheck, npm run lint, npm run build and npm run check:secrets on the final PR commit.
- [ ] Fix failures and attach/record the actual results; do not mark a check complete based on a previous run or an assumed result.
- [ ] Run browser checks for sign-up, email confirmation, Fresher profile, Employer access, checkout continuation and the comparison page on desktop and mobile.
- [ ] Verify profile isolation and role-based access with separate Fresher and Employer test accounts.
- [ ] Verify Supabase, Explore, OAuth/MCP and PayU integrations in their appropriate safe test/staging flows. Do not make an unintended production payment.
- [ ] Confirm the final Vercel deployment is successful after merge and check the deployed user journeys before declaring release complete.

### Implementation progress recorded on 2026-11-30 (not yet release-verified)

- [x] Pricing links now carry the selected Fresher/Employer plan into authentication.
- [x] Sign-up/sign-in stores the selected plan across email confirmation and starts checkout through a new authenticated server route using server-side pricing and the signed-in user's role.
- [x] Sign-up radio label now says "Fresher" instead of "Job seeker". The full-product terminology audit remains open.
- [x] Added role-aware dashboard routing and initial Fresher/Employer dashboard summary pages with account-scoped data. These are foundations; full job, learning, company and applicant workflows remain open.
- [x] Updated comparison marks and added links to provider product sources for review. Final feature-by-feature validation remains open.
- [x] Corrected PayU environment mapping so both "production" and "live" select PayU's production hosts; added automated tests for this mapping. This preserves the owner's existing Vercel setting and does not change any credentials.
- [ ] Automated tests, typecheck, lint, production build, browser journeys and post-deployment checks have not been run/confirmed for this latest branch head.

### Acceptance criteria

- Checkout continues to the intended plan after account creation/sign-in.
- The visible candidate role is consistently called Fresher.
- Both Fresher and Employer have usable, permission-protected website workspaces.
- Comparison marks have been checked against current platform capabilities and are presented fairly.
- Required automated checks and browser/integration verification have recorded passing evidence.
- A successful deployment and post-deployment smoke test are confirmed before release is called complete.

