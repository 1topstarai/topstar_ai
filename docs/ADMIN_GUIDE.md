# Administrator guide

## Creating the first admin
Sign up at https://topstar.ai, then add the email to `ADMIN_EMAILS` (comma-separated) or insert `user_roles(user_id, 'admin')`. Admin status is re-checked from the database on every request; removing it takes effect immediately. Admins connect the **Admin** MCP app (`/api/mcp/admin`) separately; only admins can obtain the `careers.admin` scope.

## Website (/admin)
Dashboard (KPIs, revenue by month), Users (list, suspend/restore with confirmation), Jobs (approve/reject/close), Payments (payments, subscriptions, webhook history), Pricing (confirmed updates), Privacy (metrics, pseudonymous access log). Non-admins get a 404. Every server action re-verifies the role and writes an audit entry.

## Admin MCP tools (41)
Users/employers/jobs/courses/assignments/payments/subscriptions/pricing/revenue/analytics/languages/categories/skills/audit logs/settings/consent audit/privacy metrics/score weights/dispute review/GitHub/payment settings. High-risk tools (suspend user or employer, delete job, refund, cancel subscription, update pricing, platform settings, score weights, GitHub and payment settings) require `confirm: true`. Every admin call is audited.

## Operating notes
- Pricing changes create a new plan row; existing subscriptions keep their sold price.
- Publish a generated course (`admin_publish_course`) only after reviewing its lessons and rubrics; this marks rubrics human-reviewed.
- Demo jobs (`source: demo`) are always labelled and should not be used in production.
- Refunds: full refund revokes fresher access / ends the employer period.
- Grace period: `admin_update_platform_settings` key `subscription_grace_days` (0 to 30, default 7). Note the SQL helper `employer_has_active_subscription` hardcodes 7 days; change it if you change the setting.
