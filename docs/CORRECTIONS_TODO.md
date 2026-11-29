# Corrections To-Do

Last updated: 2026-11-29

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
