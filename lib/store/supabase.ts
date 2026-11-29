import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { UniqueViolation, type Filter, type Row, type Store, type VerifiedPayuEvent, type OAuthCodeRedemption, type OAuthRefreshRotation, type OAuthTransitionResult } from "./index";

/** Server-only. Uses the secret (service-role) key; authorization is enforced in the service layer. */
export class SupabaseStore implements Store {
  private db: SupabaseClient;
  constructor() {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.SUPABASE_SECRET_KEY;
    if (!url || !key) throw new Error("Supabase is not configured (NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SECRET_KEY)");
    this.db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  }
  private apply(q: any, f: Filter) {
    for (const [k, v] of Object.entries(f)) q = Array.isArray(v) ? q.in(k, v) : v === null ? q.is(k, null) : q.eq(k, v);
    return q;
  }
  async insert(table: string, row: Row) {
    const { data, error } = await this.db.from(table).insert(row).select().single();
    if (error) { if (error.code === "23505") throw new UniqueViolation(table, []); throw new Error(error.message); }
    return data as Row;
  }
  async select(table: string, filter: Filter = {}) {
    const { data, error } = await this.apply(this.db.from(table).select("*"), filter);
    if (error) throw new Error(error.message);
    return (data ?? []) as Row[];
  }
  async update(table: string, filter: Filter, patch: Row) {
    const { data, error } = await this.apply(this.db.from(table).update(patch), filter).select();
    if (error) throw new Error(error.message);
    return (data ?? []) as Row[];
  }
  async delete(table: string, filter: Filter) {
    const { data, error } = await this.apply(this.db.from(table).delete(), filter).select();
    if (error) throw new Error(error.message);
    return (data ?? []).length;
  }
  async redeemOAuthAuthorizationCode(input: OAuthCodeRedemption): Promise<OAuthTransitionResult> {
    const { data, error } = await this.db.rpc("redeem_oauth_authorization_code", {
      p_session_id: input.sessionId,
      p_client_id: input.clientId,
      p_redirect_uri: input.redirectUri,
      p_resource: input.resource,
      p_jti: input.jti,
      p_refresh_hash: input.refreshHash,
      p_refresh_expires_at: input.refreshExpiresAt,
    });
    if (error) throw new Error(error.message);
    return data as OAuthTransitionResult;
  }
  async rotateOAuthRefreshToken(input: OAuthRefreshRotation): Promise<OAuthTransitionResult> {
    const { data, error } = await this.db.rpc("rotate_oauth_refresh_token", {
      p_refresh_hash: input.refreshHash,
      p_client_id: input.clientId,
      p_jti: input.jti,
      p_new_refresh_hash: input.newRefreshHash,
      p_refresh_expires_at: input.refreshExpiresAt,
    });
    if (error) throw new Error(error.message);
    return data as OAuthTransitionResult;
  }
  async applyVerifiedPayuEvent(event: VerifiedPayuEvent) {
    const { data, error } = await this.db.rpc("apply_verified_payu_event", {
      p_payment_id: event.paymentId,
      p_event_id: event.eventId,
      p_provider_txn_id: event.providerTxnId,
      p_provider_payment_id: event.providerPaymentId,
      p_status: event.status,
      p_payload: event.payload,
    });
    if (error) throw new Error(error.message);
    return data as Row;
  }
}
