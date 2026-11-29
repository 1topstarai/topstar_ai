-- INR pricing and manual employer renewals.
-- Historical USD amounts are retained in legacy columns; new writes use amount/currency.
begin;

alter table public.pricing_plans
  add column if not exists amount numeric(10,2),
  add column if not exists currency text;

alter table public.pricing_plans
  alter column amount_usd drop not null;

alter table public.pricing_plans
  drop constraint if exists pricing_plans_interval_check;
alter table public.pricing_plans
  drop constraint if exists pricing_plans_check;

update public.pricing_plans
set interval = case when kind = 'employer' then 'annual' else 'one_time' end
where active = true;

alter table public.pricing_plans
  add constraint pricing_plans_interval_check
    check (interval in ('one_time', 'annual')),
  add constraint pricing_plans_kind_interval_check
    check (
      (kind = 'fresher' and interval = 'one_time') or
      (kind = 'employer' and interval = 'annual')
    );

-- Preserve the old USD amount as an audit/history value; publish new INR amounts.
update public.pricing_plans
set amount = case when kind = 'fresher' then 999.00 else 9999.00 end,
    currency = 'INR'
where active = true;

alter table public.pricing_plans
  alter column amount set not null,
  alter column currency set default 'INR',
  alter column currency set not null,
  add constraint pricing_plans_currency_check check (currency = 'INR'),
  add constraint pricing_plans_amount_check check (amount > 0);

alter table public.employer_subscriptions
  add column if not exists price_amount numeric(10,2),
  add column if not exists currency text;

alter table public.employer_subscriptions
  alter column price_usd drop not null;

update public.employer_subscriptions
set interval = 'annual'
where interval = 'monthly';

alter table public.employer_subscriptions
  alter column interval set default 'annual';

-- Existing subscriptions retain their original USD snapshot; new subscriptions
-- will set price_amount and currency explicitly.
alter table public.payments
  add column if not exists amount numeric(10,2);

alter table public.payments
  alter column amount_usd drop not null;

alter table public.payments
  drop constraint if exists payments_currency_check;

alter table public.payments
  alter column currency set default 'INR';

alter table public.payments
  add constraint payments_amount_check
    check ((amount is not null and amount > 0) or (amount_usd is not null and amount_usd > 0)),
  add constraint payments_currency_check check (currency in ('INR', 'USD'));

alter table public.payment_refunds
  add column if not exists amount numeric(10,2);

alter table public.payment_refunds
  alter column amount_usd drop not null;

alter table public.payment_refunds
  add constraint payment_refunds_amount_check
    check ((amount is not null and amount > 0) or (amount_usd is not null and amount_usd > 0));

-- Do not retain recurring mandate identifiers for new annual subscriptions.
-- The legacy column remains for historical records and is never populated by new code.

commit;
