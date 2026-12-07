import { getMarketplaceServerClient } from "@/lib/supabase/server";
import type { Listing } from "@/lib/types";

export async function getLatestListings(limit = 4): Promise<Listing[]> {
  const supabase = await getMarketplaceServerClient();
  if (!supabase) return [];
  const { data, error } = await supabase.from("marketplace_listings_public")
    .select("id,slug,title,summary,kind,category,creator_name,creator_handle,creator_avatar_url,icon_url,rating_average,rating_count,download_count,updated_at,tags")
    .order("published_at", { ascending: false }).limit(limit);
  if (error) return [];
  return (data ?? []) as Listing[];
}
