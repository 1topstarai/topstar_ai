import { createClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { getStore } from "../store";
import { config } from "../config";

export const SESSION_COOKIE = "ec_session";

function admin() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) throw new Error("Supabase is not configured");
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

/** Validates a Supabase Auth access token with Supabase (not just by decoding it). */
export async function userFromAccessToken(token: string) {
  const { data, error } = await admin().auth.getUser(token);
  if (error || !data.user) return null;
  return { id: data.user.id, email: data.user.email ?? null, name: (data.user.user_metadata?.full_name as string | undefined) ?? null };
}

/** First sign-in: create profile and a role. Only fresher/employer are self-selectable; admin never is. */
export async function ensureAccount(u: { id: string; email: string | null; name: string | null }, role?: "fresher" | "employer") {
  const s = await getStore();
  const [p] = await s.select("profiles", { id: u.id });
  if (!p) await s.insert("profiles", { id: u.id, email: u.email, full_name: u.name, suspended: false });
  const roles = await s.select("user_roles", { user_id: u.id });
  // A role may be selected only while the account has no role. Never add or
  // change privileges on an existing account during a later sign-in.
  if (roles.length === 0 && role && (role === "fresher" || role === "employer"))
    await s.insert("user_roles", { user_id: u.id, role });
  return (p ?? (await s.select("profiles", { id: u.id }))[0]) as { suspended?: boolean };
}

export async function currentUser() {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const u = await userFromAccessToken(token);
  if (!u) return null;
  const s = await getStore();
  const [p] = await s.select("profiles", { id: u.id });
  if (!p || p.suspended) return null;
  const roles = (await s.select("user_roles", { user_id: u.id })).map((r) => r.role as string);
  const isAdmin = roles.includes("admin") || (!!u.email && config.adminEmails.includes(u.email.toLowerCase()));
  return { ...u, roles, isAdmin };
}
