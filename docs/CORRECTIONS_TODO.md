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
