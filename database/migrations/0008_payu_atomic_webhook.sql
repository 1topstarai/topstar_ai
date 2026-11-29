-- Atomically deduplicate a verified PayU callback and apply its payment effects.
-- Called only by the server-side Supabase service-role client after hash + PayU verification.

create or replace function apply_verified_payu_event(
  p_payment_id uuid,
  p_event_id text,
  p_provider_txn_id text,
  p_provider_payment_id text,
  p_status text,
  p_payload jsonb
) returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  pay payments;
  sub employer_subscriptions;
  paid_until timestamptz;
begin
  if p_status not in ('success','failure') then
    raise exception 'unsupported verified payment status';
  end if;
  if coalesce(length(p_event_id),0) < 1 or length(p_event_id) > 200 then
    raise exception 'invalid provider event id';
  end if;

  select * into pay
    from payments
    where id = p_payment_id and provider = 'payu' and provider_txn_id = p_provider_txn_id
    for update;

  if pay.id is null then raise exception 'payment not found'; end if;

  -- The payment-row lock serializes distinct PayU event IDs for the same transaction.
  -- Only a pending payment may transition, so entitlement effects can happen once.
  if pay.status <> 'pending' then
    return jsonb_build_object('duplicate', true);
  end if;

  begin
    insert into payment_events(provider, provider_event_id, txnid, status, payload)
      values ('payu', p_event_id, p_provider_txn_id, p_status, coalesce(p_payload, '{}'::jsonb));
  exception when unique_violation then
    return jsonb_build_object('duplicate', true);
  end;

  if p_status = 'success' then
    update payments
      set status = 'succeeded', provider_payment_id = p_provider_payment_id, paid_at = now()
      where id = pay.id;

    if pay.kind = 'fresher' then
      insert into account_entitlements(user_id, kind, status, payment_id)
        values (pay.user_id, 'fresher_lifetime', 'active', pay.id)
        on conflict (user_id, kind) do update
          set status = 'active', payment_id = excluded.payment_id, updated_at = now();
      insert into user_roles(user_id, role) values (pay.user_id, 'fresher')
        on conflict (user_id, role) do nothing;
    elsif pay.kind = 'employer' then
      select * into sub from employer_subscriptions where id = pay.subscription_id for update;
      if sub.id is null then raise exception 'employer subscription missing'; end if;
      paid_until := case when sub.paid_through is not null and sub.paid_through > now()
        then sub.paid_through + interval '1 year' else now() + interval '1 year' end;
      update employer_subscriptions
        set status = 'active', paid_through = paid_until, failed_attempts = 0,
            last_payment_id = pay.id
        where id = sub.id;
    else
      raise exception 'unsupported payment kind';
    end if;

    insert into audit_logs(actor_id, action, target, meta)
      values (null, 'payment.succeeded', pay.id::text, jsonb_build_object('kind', pay.kind));
    return jsonb_build_object('activated', true, 'kind', pay.kind);
  end if;

  update payments set status = 'failed' where id = pay.id;
  if pay.kind = 'employer' and pay.subscription_id is not null then
    select * into sub from employer_subscriptions where id = pay.subscription_id for update;
    if sub.id is not null then
      if sub.paid_through is not null then
        update employer_subscriptions
          set status = 'past_due', failed_attempts = failed_attempts + 1
          where id = sub.id;
      else
        update employer_subscriptions set status = 'expired' where id = sub.id;
      end if;
    end if;
  end if;
  insert into audit_logs(actor_id, action, target, meta)
    values (null, 'payment.failed', pay.id::text, jsonb_build_object('kind', pay.kind));
  return jsonb_build_object('failed', true);
end;
$$;

revoke all on function apply_verified_payu_event(uuid, text, text, text, text, jsonb) from public, anon, authenticated;
grant execute on function apply_verified_payu_event(uuid, text, text, text, text, jsonb) to service_role;
