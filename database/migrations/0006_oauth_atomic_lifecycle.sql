-- Atomic OAuth authorization-code redemption and refresh-token rotation.
-- All state transitions and replacement-token inserts commit or roll back together.

create or replace function redeem_oauth_authorization_code(
  p_session_id uuid,
  p_client_id text,
  p_redirect_uri text,
  p_resource text,
  p_jti text,
  p_refresh_hash text,
  p_refresh_expires_at timestamptz
) returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_session oauth_authorization_sessions%rowtype;
  v_token oauth_tokens%rowtype;
begin
  select * into v_session
    from oauth_authorization_sessions
    where id = p_session_id
    for update;

  if not found then
    return jsonb_build_object('ok', false, 'reason', 'invalid_grant');
  end if;

  if v_session.used then
    update oauth_tokens set revoked = true
      where family_id = v_session.id and revoked = false;
    return jsonb_build_object('ok', false, 'reason', 'replay');
  end if;

  if v_session.expires_at <= now()
     or v_session.client_id <> p_client_id
     or v_session.redirect_uri <> p_redirect_uri
     or v_session.resource <> p_resource then
    return jsonb_build_object('ok', false, 'reason', 'invalid_grant');
  end if;

  update oauth_authorization_sessions set used = true where id = v_session.id;

  insert into oauth_tokens (
    jti, user_id, client_id, family_id, refresh_hash, scopes, resource,
    revoked, refresh_used, refresh_expires_at
  ) values (
    p_jti, v_session.user_id, v_session.client_id, v_session.id,
    p_refresh_hash, v_session.scopes, v_session.resource,
    false, false, p_refresh_expires_at
  ) returning * into v_token;

  return jsonb_build_object('ok', true, 'token', to_jsonb(v_token));
end;
$$;

create or replace function rotate_oauth_refresh_token(
  p_refresh_hash text,
  p_client_id text,
  p_jti text,
  p_new_refresh_hash text,
  p_refresh_expires_at timestamptz
) returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_old oauth_tokens%rowtype;
  v_new oauth_tokens%rowtype;
begin
  select * into v_old
    from oauth_tokens
    where refresh_hash = p_refresh_hash
    for update;

  if not found or v_old.client_id <> p_client_id then
    return jsonb_build_object('ok', false, 'reason', 'invalid_grant');
  end if;

  if v_old.refresh_used then
    update oauth_tokens set revoked = true
      where family_id = v_old.family_id and revoked = false;
    return jsonb_build_object('ok', false, 'reason', 'replay');
  end if;

  if v_old.revoked or v_old.refresh_expires_at <= now() then
    return jsonb_build_object('ok', false, 'reason', 'invalid_grant');
  end if;

  update oauth_tokens
    set refresh_used = true, revoked = true
    where id = v_old.id;

  insert into oauth_tokens (
    jti, user_id, client_id, family_id, refresh_hash, scopes, resource,
    revoked, refresh_used, refresh_expires_at
  ) values (
    p_jti, v_old.user_id, v_old.client_id, v_old.family_id,
    p_new_refresh_hash, v_old.scopes, v_old.resource,
    false, false, p_refresh_expires_at
  ) returning * into v_new;

  return jsonb_build_object('ok', true, 'token', to_jsonb(v_new));
end;
$$;

revoke all on function redeem_oauth_authorization_code(uuid, text, text, text, text, text, timestamptz) from public, anon, authenticated;
revoke all on function rotate_oauth_refresh_token(text, text, text, text, timestamptz) from public, anon, authenticated;
grant execute on function redeem_oauth_authorization_code(uuid, text, text, text, text, text, timestamptz) to service_role;
grant execute on function rotate_oauth_refresh_token(text, text, text, text, timestamptz) to service_role;
