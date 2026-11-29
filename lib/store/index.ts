import { randomUUID } from "node:crypto";

export type Row = Record<string, any>;
export type Filter = Record<string, any>;

export type VerifiedPayuEvent = { paymentId: string; eventId: string; providerTxnId: string; providerPaymentId: string; status: "success" | "failure"; payload: Row };
export type OAuthCodeRedemption = {
  sessionId: string; clientId: string; redirectUri: string; resource: string;
  jti: string; refreshHash: string; refreshExpiresAt: string;
};
export type OAuthRefreshRotation = {
  refreshHash: string; clientId: string; jti: string;
  newRefreshHash: string; refreshExpiresAt: string;
};
export type OAuthTransitionResult = { ok: boolean; reason?: string; token?: Row };

/** Minimal table store. Services depend only on this; Supabase and in-memory implement it. */
export interface Store {
  insert(table: string, row: Row): Promise<Row>;
  select(table: string, filter?: Filter): Promise<Row[]>;
  update(table: string, filter: Filter, patch: Row): Promise<Row[]>;
  delete(table: string, filter: Filter): Promise<number>;
  applyVerifiedPayuEvent(event: VerifiedPayuEvent): Promise<Row>;
  redeemOAuthAuthorizationCode(input: OAuthCodeRedemption): Promise<OAuthTransitionResult>;
  rotateOAuthRefreshToken(input: OAuthRefreshRotation): Promise<OAuthTransitionResult>;
}

export class UniqueViolation extends Error {
  constructor(public table: string, public columns: string[]) {
    super(`unique violation on ${table}(${columns.join(",")})`);
  }
}

/** Unique constraints mirrored from SQL migrations (used by MemoryStore). */
const UNIQUES: Record<string, string[][]> = {
  payment_events: [["provider", "provider_event_id"]],
  payments: [["provider", "provider_txn_id"]],
  candidate_visibility_settings: [["candidate_id"], ["pseudonym"]],
  account_entitlements: [["user_id", "kind"]],
  user_roles: [["user_id", "role"]],
  skills: [["slug"]],
  jobs: [["dedupe_hash"]],
  oauth_authorization_sessions: [["code_hash"]],
  oauth_tokens: [["jti"], ["refresh_hash"]],
};

export class MemoryStore implements Store {
  tables = new Map<string, Row[]>();
  private t(n: string) { if (!this.tables.has(n)) this.tables.set(n, []); return this.tables.get(n)!; }

  async insert(table: string, row: Row) {
    const r: Row = { id: randomUUID(), created_at: new Date().toISOString(), ...row };
    for (const cols of UNIQUES[table] ?? []) {
      if (cols.every((c) => r[c] != null) && this.t(table).some((x) => cols.every((c) => x[c] === r[c])))
        throw new UniqueViolation(table, cols);
    }
    this.t(table).push(r);
    return { ...r };
  }
  async select(table: string, filter: Filter = {}) {
    return this.t(table).filter((r) => matches(r, filter)).map((r) => ({ ...r }));
  }
  async update(table: string, filter: Filter, patch: Row) {
    const out: Row[] = [];
    for (const r of this.t(table)) if (matches(r, filter)) { Object.assign(r, patch, { updated_at: new Date().toISOString() }); out.push({ ...r }); }
    return out;
  }
  async delete(table: string, filter: Filter) {
    const rows = this.t(table); const keep = rows.filter((r) => !matches(r, filter));
    this.tables.set(table, keep); return rows.length - keep.length;
  }

  async redeemOAuthAuthorizationCode(input: OAuthCodeRedemption): Promise<OAuthTransitionResult> {
    const session = this.t("oauth_authorization_sessions").find((r) => r.id === input.sessionId);
    if (!session) return { ok: false, reason: "invalid_grant" };
    if (session.used) {
      for (const token of this.t("oauth_tokens")) if (token.family_id === session.id) token.revoked = true;
      return { ok: false, reason: "replay" };
    }
    if (new Date(session.expires_at) <= new Date() || session.client_id !== input.clientId ||
        session.redirect_uri !== input.redirectUri || session.resource !== input.resource)
      return { ok: false, reason: "invalid_grant" };
    session.used = true;
    const token = await this.insert("oauth_tokens", {
      jti: input.jti, user_id: session.user_id, client_id: session.client_id,
      family_id: session.id, refresh_hash: input.refreshHash, scopes: session.scopes,
      resource: session.resource, revoked: false, refresh_used: false,
      refresh_expires_at: input.refreshExpiresAt,
    });
    return { ok: true, token };
  }

  async rotateOAuthRefreshToken(input: OAuthRefreshRotation): Promise<OAuthTransitionResult> {
    const old = this.t("oauth_tokens").find((r) => r.refresh_hash === input.refreshHash);
    if (!old || old.client_id !== input.clientId) return { ok: false, reason: "invalid_grant" };
    if (old.refresh_used) {
      for (const token of this.t("oauth_tokens")) if (token.family_id === old.family_id) token.revoked = true;
      return { ok: false, reason: "replay" };
    }
    if (old.revoked || new Date(old.refresh_expires_at) <= new Date())
      return { ok: false, reason: "invalid_grant" };
    old.refresh_used = true;
    old.revoked = true;
    const token = await this.insert("oauth_tokens", {
      jti: input.jti, user_id: old.user_id, client_id: old.client_id,
      family_id: old.family_id, refresh_hash: input.newRefreshHash,
      scopes: old.scopes, resource: old.resource, revoked: false,
      refresh_used: false, refresh_expires_at: input.refreshExpiresAt,
    });
    return { ok: true, token };
  }

  async applyVerifiedPayuEvent(event: VerifiedPayuEvent) {
    const rows = this.t("payments");
    const pay = rows.find((r) => r.id === event.paymentId && r.provider === "payu" && r.provider_txn_id === event.providerTxnId);
    if (!pay) throw new Error("Payment not found for verified PayU event");
    if (this.t("payment_events").some((e) => e.provider === "payu" && e.provider_event_id === event.eventId) || pay.status !== "pending")
      return { duplicate: true };

    if (event.status === "success" && pay.kind === "employer" && !this.t("employer_subscriptions").some((r) => r.id === pay.subscription_id))
      throw new Error("Employer subscription missing for verified payment");

    const now = new Date().toISOString();
    const put = (table: string, row: Row) => {
      const value: Row = { id: randomUUID(), created_at: now, ...row };
      for (const cols of UNIQUES[table] ?? []) {
        if (cols.every((c) => value[c] != null) && this.t(table).some((x) => cols.every((c) => x[c] === value[c])))
          throw new UniqueViolation(table, cols);
      }
      this.t(table).push(value);
      return value;
    };
    const patch = (table: string, filter: Filter, values: Row) => {
      for (const row of this.t(table)) if (matches(row, filter)) Object.assign(row, values, { updated_at: now });
    };

    put("payment_events", { provider: "payu", provider_event_id: event.eventId, txnid: event.providerTxnId, status: event.status, payload: event.payload });
    if (event.status === "success") {
      Object.assign(pay, { status: "succeeded", provider_payment_id: event.providerPaymentId, paid_at: now, updated_at: now });
      if (pay.kind === "fresher") {
        const ent = this.t("account_entitlements").find((r) => r.user_id === pay.user_id && r.kind === "fresher_lifetime");
        if (ent) Object.assign(ent, { status: "active", payment_id: pay.id, updated_at: now });
        else put("account_entitlements", { user_id: pay.user_id, kind: "fresher_lifetime", status: "active", payment_id: pay.id });
        if (!this.t("user_roles").some((r) => r.user_id === pay.user_id && r.role === "fresher"))
          put("user_roles", { user_id: pay.user_id, role: "fresher" });
      } else if (pay.kind === "employer") {
        const sub = this.t("employer_subscriptions").find((r) => r.id === pay.subscription_id);
        if (!sub) throw new Error("Employer subscription missing for verified payment");
        const base = sub.paid_through && new Date(sub.paid_through) > new Date(now) ? new Date(sub.paid_through) : new Date(now);
        base.setFullYear(base.getFullYear() + 1);
        patch("employer_subscriptions", { id: sub.id }, { status: "active", paid_through: base.toISOString(), failed_attempts: 0, last_payment_id: pay.id, mandate_id: null });
      }
    } else {
      Object.assign(pay, { status: "failed", updated_at: now });
      if (pay.kind === "employer" && pay.subscription_id) {
        const sub = this.t("employer_subscriptions").find((r) => r.id === pay.subscription_id);
        if (sub?.paid_through) patch("employer_subscriptions", { id: sub.id }, { status: "past_due", failed_attempts: (sub.failed_attempts ?? 0) + 1 });
        else if (sub) patch("employer_subscriptions", { id: sub.id }, { status: "expired" });
      }
    }
    put("audit_logs", { actor_id: null, action: event.status === "success" ? "payment.succeeded" : "payment.failed", target: pay.id, meta: { kind: pay.kind } });
    return event.status === "success" ? { activated: true, kind: pay.kind } : { failed: true };
  }
}

function matches(r: Row, f: Filter) {
  return Object.entries(f).every(([k, v]) => (Array.isArray(v) ? v.includes(r[k]) : r[k] === v));
}

let current: Store | null = null;
export function setStore(s: Store | null) { current = s; }
export async function getStore(): Promise<Store> {
  if (current) return current;
  const { SupabaseStore } = await import("./supabase");
  current = new SupabaseStore();
  return current;
}
