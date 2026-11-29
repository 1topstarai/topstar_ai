import { randomUUID } from "node:crypto";

export type Row = Record<string, any>;
export type Filter = Record<string, any>;

/** Minimal table store. Services depend only on this; Supabase and in-memory implement it. */
export interface Store {
  insert(table: string, row: Row): Promise<Row>;
  select(table: string, filter?: Filter): Promise<Row[]>;
  update(table: string, filter: Filter, patch: Row): Promise<Row[]>;
  delete(table: string, filter: Filter): Promise<number>;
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
