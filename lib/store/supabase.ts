import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { UniqueViolation, type Filter, type Row, type Store } from "./index";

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
}
