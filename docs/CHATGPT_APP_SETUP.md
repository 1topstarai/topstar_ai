# ChatGPT App setup

References: https://developers.openai.com/apps-sdk · https://developers.openai.com/apps-sdk/build/mcp-server · https://developers.openai.com/apps-sdk/build/auth

This project does **not** claim to be published. The platform does not let a payment page auto-configure a user's ChatGPT connection; connection is done by adding the app, which triggers the OAuth flow below.

## Developer-mode connection (for testing)
1. Deploy to https://topstar.ai and complete SUPABASE/VERCEL setup.
2. ChatGPT > Settings > Apps/Connectors > enable Developer mode > Create app.
3. MCP server URL: `https://topstar.ai/api/mcp/fresher` (create a second app for `/employer`; `/admin` only for administrators).
4. Authentication: OAuth. ChatGPT discovers `/.well-known/oauth-protected-resource/api/mcp/fresher`, then `/.well-known/oauth-authorization-server`, and registers via CIMD or dynamic client registration (`/oauth/register`). Add the redirect URI shown on the app's management page if you use a predefined client; ChatGPT's documented redirects are `https://chatgpt.com/connector_platform_oauth_redirect` and `https://chatgpt.com/connector/oauth/{callback_id}`.
5. ChatGPT opens `/oauth/authorize` on topstar.ai; the user signs in (Supabase Auth) and approves. ChatGPT receives a 15-minute access token (audience = that endpoint) plus a rotating refresh token.

## What was implemented to match the docs
- Streamable HTTP transport, stateless. 401 with `WWW-Authenticate: Bearer resource_metadata="..."` for missing/invalid tokens; tool-level auth errors carry `_meta["mcp/www_authenticate"]`.
- Auth server metadata: `code_challenge_methods_supported: ["S256"]`, `authorization_response_iss_parameter_supported: true` (every authorization response, including errors, carries `iss`), `client_id_metadata_document_supported: true`, `registration_endpoint`.
- Tools declare `_meta.securitySchemes` (`oauth2` with scope), `ui.resourceUri` and `openai/outputTemplate`, read-only/destructive annotations; the UI resource is `text/html;profile=mcp-app`.

## Not verified
The widget and OAuth handshake were tested against the MCP SDK client and in-process HTTP calls, **not inside ChatGPT**. Field names follow the docs as read on 2026-11-28; the docs also describe `window.openai` helpers (`callTool`, `sendFollowUpMessage`) that the widget feature-detects. Test in developer mode and adjust before submitting for review. If `window.openai.openExternal` is unavailable the widget falls back to an MCP Apps link request; confirm the checkout link opens.
