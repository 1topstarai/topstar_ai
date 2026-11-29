# GitHub OAuth setup

Reference: https://docs.github.com/en/apps/oauth-apps/building-oauth-apps

1. GitHub > Settings > Developer settings > OAuth Apps > New.
2. Homepage URL `https://topstar.ai`; Authorization callback URL `https://topstar.ai/api/github/callback`.
3. Set `GITHUB_CLIENT_ID` and `GITHUB_CLIENT_SECRET` (server only).

## Behaviour
- Default authorization requests **no scope** (public data only). `connect_github` with `include_private=true` requests `repo` as a separate, explicit authorization. A GitHub **App** (finer-grained repository permissions) would be a better fit for private access; this build implements OAuth Apps only, so `GITHUB_APP_ID`/`GITHUB_PRIVATE_KEY` are not used.
- `state` is a signed, 10-minute, single-use value bound to the user. The callback also requires the signed-in browser session to be the same user.
- Tokens are AES-256-GCM encrypted (`TOKEN_ENCRYPTION_KEY`, 32 random bytes, base64: `node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"`) and are never returned by any tool.
- Evidence is derived only from repositories the candidate selected: languages, README, tests directory, CI folder, manifest, structure. Stars, commits and followers are never read. Resulting skills are `inferred`, never `demonstrated`. Evidence is hidden from employers until the candidate opts a repository in; private-repository names are masked.
- Disconnect revokes the grant at GitHub (best effort), deletes the token, repositories, selections and (by default) derived evidence.
- Candidate disputes of findings: the `dispute_note` column exists on evidence; the score-dispute tool covers scores. A dedicated evidence-dispute tool is not implemented.
