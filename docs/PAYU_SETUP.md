# PayU setup

Official docs: https://docs.payu.in/docs/introduction · https://docs.payu.in/docs/subscriptions-integration · https://docs.payu.in/docs/introduction-recurring-payments-integration · https://docs.payu.in/v2

## Account requirements (confirm with PayU before going live)
Do **not** assume a PayU India account can do this. Ask PayU in writing whether your merchant account supports:
1. International cards and **USD** pricing (multi-currency / international payments activation).
2. **USD 10 one-time** payments.
3. **USD 299 monthly recurring** (standing instruction / subscription mandates) for international cards.
4. Settlement currency and conversion (INR settlement is typical; the platform still charges USD).
5. The exact hash/parameter variant enabled for your key (some accounts use API v2).

The app **fails closed**: `create_fresher_payment` / `create_employer_subscription` return "USD collection is not enabled" until `PAYU_USD_ENABLED=true`. Prices are never silently converted to INR.

## Configuration
```
PAYU_ENVIRONMENT=test      # test -> https://test.payu.in ; live -> https://secure.payu.in
PAYU_MERCHANT_KEY=...      # from PayU dashboard (test key first)
PAYU_MERCHANT_SALT=...
PAYU_USD_ENABLED=true      # only after PayU confirms USD support
```
Dashboard: set success/failure URLs to `https://topstar.ai/payment/return` (cosmetic only) and the **webhook** to `https://topstar.ai/api/payu/webhook`.

## How the flow works in code
1. MCP tool creates a `payments` row (pending, price snapshot) and returns `https://topstar.ai/payment/checkout?p=<id>&t=<single-use token>`.
2. The user presses "Continue to PayU"; `/api/payment/checkout` consumes the token and returns a self-posting form (hash = sha512 of key|txnid|amount|productinfo|firstname|email|udf1..5||||||salt).
3. PayU calls the webhook. The app verifies the response hash (reverse order), deduplicates on `(provider, mihpayid:txnid:status)`, calls PayU `verify_payment` independently, checks amount and `USD`, then activates the entitlement. A redirect to `/payment/return` never changes state.
4. Employer plans add `si=1`, `api_version=7` and `si_details` (monthly). The first successful payment's `mihpayid` is stored as `mandate_id`.
5. Refunds call `cancel_refund_transaction`; recurring debits call `si_transaction`.

## Unverified here
No PayU credentials were available, so the PayU network calls were exercised only against an in-process fake. Hash formats follow PayU's published scheme; confirm them in test mode (use PayU's published test cards) before enabling live mode. Renewal scheduling and PayU's pre-debit notification requirement are not automated.
