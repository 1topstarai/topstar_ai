# Troubleshooting

| Symptom | Cause / fix |
|---|---|
| `Supabase is not configured` | Set `NEXT_PUBLIC_SUPABASE_URL` and `SUPABASE_SECRET_KEY` on the server. |
| `OAUTH_SIGNING_SECRET must be at least 32 characters` | Generate a longer secret (see VERCEL_DEPLOYMENT.md). |
| `TOKEN_ENCRYPTION_KEY must be 32 bytes` | Must decode (base64) to exactly 32 bytes. |
| ChatGPT cannot connect / loops on sign-in | Check `/.well-known/oauth-authorization-server`; confirm `NEXT_PUBLIC_APP_URL`/`OAUTH_ISSUER_URL` equal the exact public origin (no trailing path); confirm the redirect URI shown by ChatGPT is accepted; the user must be signed in (cookie `ec_session`, 1 hour). |
| MCP returns 401 | Token expired (15 min; ChatGPT refreshes), wrong audience (token for another endpoint), revoked, or user suspended. |
| Tool says "payment_required" | Fresher: payment not yet verified. Employer: subscription inactive/expired. Check `get_payment_status`. |
| "USD collection is not enabled" | By design until PayU confirms USD and you set `PAYU_USD_ENABLED=true`. |
| Webhook returns 400 | Hash mismatch: wrong key/salt, wrong environment (test vs live), or tampered body. 500 means PayU verification failed transiently; PayU retries. |
| Payment "pending" forever | The webhook is not reaching `/api/payu/webhook` (dashboard URL, firewall) or verification returns non-success. Look at `payment_events` and Vercel logs. |
| GitHub connect fails | Callback URL must be exactly `https://topstar.ai/api/github/callback`; the same user must be signed in in the browser. |
| RLS "permission denied" from a client | Intended: clients only get the granted columns/rows. Use MCP tools or the SECURITY DEFINER functions. |
| Migration 0002 errors on `revoke ... functions` | Run 0001 first; run both as the `postgres` role in the SQL editor. |
