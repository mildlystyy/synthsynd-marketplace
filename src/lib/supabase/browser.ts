"use client";

import { createBrowserClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";

let client: SupabaseClient | undefined;

function config() {
  const url = process.env.NEXT_PUBLIC_MARKETPLACE_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_MARKETPLACE_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) return null;
  if (new URL(url).hostname !== "laxwqmyueoimfiboakok.supabase.co") {
    throw new Error("Marketplace Supabase URL must target project laxwqmyueoimfiboakok.");
  }
  return { url, key };
}

export function getMarketplaceBrowserClient() {
  const values = config();
  if (!values) return null;
  client ??= createBrowserClient(values.url, values.key);
  return client;
}
