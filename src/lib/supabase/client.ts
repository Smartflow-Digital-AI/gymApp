"use client";

import { createBrowserClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";

let _client: SupabaseClient | null = null;

/**
 * Reads the two required env vars. Returns null when either is missing, so the
 * app can render a setup screen instead of throwing — a missing .env.local is a
 * normal first-run state, not an exception.
 *
 * Note these are inlined at build time, so they are only picked up when the dev
 * server starts. Adding .env.local to a running server does nothing until you
 * restart it.
 */
export function supabaseConfig(): { url: string; key: string } | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return null;
  // A copied-but-unedited .env.example is the other common first-run state.
  if (url.includes("xxxxxxxx") || key.startsWith("eyJhbGciOiJIUzI1NiIsInR5cCI6...")) return null;
  return { url, key };
}

export function isSupabaseConfigured(): boolean {
  return supabaseConfig() !== null;
}

/**
 * Browser Supabase client. Session is persisted to localStorage and
 * auto-refreshed, so the login survives reinstalls of the PWA shell and
 * the user never sees the password screen twice.
 *
 * Only call this once isSupabaseConfigured() is true — the app shell gates on
 * that before rendering anything that touches Supabase.
 */
export function supabase(): SupabaseClient {
  if (_client) return _client;
  const config = supabaseConfig();
  if (!config) {
    throw new Error(
      "Supabase is not configured. Copy .env.example to .env.local, fill in " +
        "NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY, then restart the dev server.",
    );
  }
  _client = createBrowserClient(config.url, config.key, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
      storageKey: "gym-tracker-auth",
    },
  });
  return _client;
}

export const PHOTO_BUCKET = process.env.NEXT_PUBLIC_SUPABASE_PHOTO_BUCKET || "progress-photos";
