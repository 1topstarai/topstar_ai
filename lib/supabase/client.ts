"use client";
import { createClient } from "@supabase/supabase-js";

/** Browser client: publishable key only. Never import the secret key here. */
export const browserSupabase = () =>
  createClient(process.env.NEXT_PUBLIC_SUPABASE_URL ?? "", process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "");
