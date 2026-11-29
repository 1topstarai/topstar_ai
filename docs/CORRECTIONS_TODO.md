# Corrections To-Do

Last updated: 2026-11-30

## 1. Remove the redundant sign-in link from the ChatGPT connection page

- [ ] Remove the **“Sign in / create account”** link from the header of the **Connect to ChatGPT** page.
- [ ] Check the page's authentication state and navigation:
  - Signed-in users should not be prompted to sign in or create an account again.
  - Signed-out users should still have a clear way to sign in or create an account, where appropriate.
- [ ] Keep the actual ChatGPT connection instructions and authorization flow intact.
- [ ] Verify the page in both signed-in and signed-out states.

### Acceptance criteria

- A signed-in user opening the Connect to ChatGPT page does not see a redundant sign-in/create-account prompt.
- The page does not unexpectedly sign the user out or interrupt the ChatGPT connection flow.
- A signed-out user can still reach the normal sign-in/create-account flow from an appropriate location.

## Notes

This item is based on the observed Connect to ChatGPT page at `https://www.topstar.ai` on 2026-11-29. The requested correction is to remove the redundant header link; do not remove the ChatGPT connection page or its setup instructions.

## 2. Replace legacy “EVERYTHING CAREERS” branding with “topstar.ai”

- [ ] Change the OAuth authorization/consent screen heading from **“Connect EVERYTHING CAREERS to ChatGPT”** to **“Connect topstar.ai to ChatGPT”**.
- [ ] Search the entire repository for remaining legacy brand variants, including `EVERYTHING CAREERS`, `Everything Careers`, and `EVERYTHING_CAREERS`, and replace user-facing/product branding with **topstar.ai** where appropriate.
- [ ] Review page titles, metadata, emails, error messages, documentation, app descriptions, and OAuth/MCP-facing labels for legacy branding.
- [ ] Preserve third-party names, historical references, and technical identifiers where changing them would be incorrect; update only actual product branding.
- [ ] Verify the OAuth consent screen and other affected user-facing pages after the change.

### Confirmed location

- `app/oauth/authorize/page.tsx` contains the exact heading: `Connect EVERYTHING CAREERS to ChatGPT`.
- The screenshot provided on 2026-11-29 shows this heading on the OAuth authorization/consent screen.

### Acceptance criteria

- Users see **topstar.ai** consistently as the product name, not **EVERYTHING CAREERS**.
- No unintended legacy branding remains in user-facing product surfaces.

## 3. Remove only the Admin endpoint from the Connect to ChatGPT page

- [ ] Keep the **Fresher** and **Employer** MCP endpoint rows and their URLs on the `/connect` page.
- [ ] Remove only the **Admin · restricted** endpoint row and its URL (`https://www.topstar.ai/api/mcp/admin`).
- [ ] Remove the **“Admin endpoint is restricted”** callout and its explanatory text: “The admin MCP endpoint requires separate administrator authorization. Do not share its access credentials or attempt to use it as a fresher or employer.”
- [ ] Verify the Fresher and Employer endpoints remain visible and correctly laid out after the Admin content is removed.

### Confirmed location

- `app/connect/page.tsx` renders all three endpoint rows and the Admin restriction callout.
- Screenshot provided on 2026-11-29 confirms the Admin row and callout appear on the Connect to ChatGPT page.

### Acceptance criteria

- The Connect to ChatGPT page continues to display the Fresher and Employer endpoint URLs.
- The Admin endpoint row and Admin restriction callout are no longer displayed on this page.

## 4. Fix sign-up role selection so the selected radio button is saved

- [ ] Trace the sign-up role-selection flow from the Fresher/Employer radio buttons through form state and the sign-up request to the server-side account creation/session logic.
- [ ] Ensure the selected role value is included in the sign-up request and validated server-side.
- [ ] Ensure a new Fresher sign-up creates the corresponding `user_roles` row with role `fresher`.
- [ ] Ensure a new Employer sign-up creates the corresponding `user_roles` row with role `employer`.
- [ ] Check that the radio buttons have the correct controlled/default selection behavior and that changing the selection updates the submitted value.
- [ ] Handle existing accounts safely: do not silently overwrite an existing role or grant additional privileges during ordinary sign-in.
- [ ] Add or update tests covering both role choices, missing/invalid role values, and successful persistence.
- [ ] Verify with fresh test accounts that the chosen role is present in `public.user_roles` immediately after sign-up.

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

- [ ] Add a clear **My Profile** or **Fresher Profile** page for signed-in Fresher users; the current app route structure has no profile or dashboard page.
- [ ] Add visible navigation so a signed-in Fresher can find and reopen their profile.
- [ ] Load the signed-in user's existing profile data from the correct database records.
- [ ] Provide a usable way to create, view, and edit Fresher profile details, including appropriate personal, education, skills, project, and career-interest fields supported by the existing schema.
- [ ] Save changes to the authenticated user's own records only; enforce authorization server-side and preserve row-level security.
- [ ] Provide clear empty states and validation when a profile has not yet been completed.
- [ ] Verify the profile page works for a newly registered Fresher and for a returning Fresher with saved data.
- [ ] Check that Employer and Admin navigation/access remains correctly separated.

### Confirmed issue

- The user signed in as a Fresher and reported that no Profile, My Profile, or Dashboard option appears anywhere.
- Review of the current `app/` route directory on 2026-11-30 found routes including the homepage, Explore, Resume, and Admin, but no `app/profile` or `app/dashboard` route.

### Acceptance criteria

- A signed-in Fresher can find a visible My Profile entry and open their profile page.
- A new Fresher sees a clear profile-completion flow rather than a missing page.
- Saved profile information remains available after signing out and back in.
- Users cannot view or modify another user's private profile data.
