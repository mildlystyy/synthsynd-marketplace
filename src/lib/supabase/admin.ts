import "server-only";
import { createClient } from "@supabase/supabase-js";

export function getMarketplaceAdminClient() {
  const url = process.env.NEXT_PUBLIC_MARKETPLACE_SUPABASE_URL;
  const secret = process.env.MARKETPLACE_SUPABASE_SECRET_KEY;
  if (!url || !secret) throw new Error("Marketplace server configuration is incomplete.");
  if (new URL(url).hostname !== "laxwqmyueoimfiboakok.supabase.co") {
    throw new Error("Marketplace Supabase URL must target project laxwqmyueoimfiboakok.");
  }
  return createClient(url, secret, { auth: { persistSession: false, autoRefreshToken: false } });
}
