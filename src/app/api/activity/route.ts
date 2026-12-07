import { NextRequest, NextResponse } from "next/server";
import { enforceMarketplaceRateLimit } from "@/lib/api-rate-limit";
import { getMarketplaceAdminClient } from "@/lib/supabase/admin";

export async function GET(request: NextRequest) {
  try {
    if (!await enforceMarketplaceRateLimit(request, "public-activity", 60)) {
      return NextResponse.json({ error: "Rate limit exceeded." }, { status: 429 });
    }
    const admin = getMarketplaceAdminClient();
    const { data: events, error } = await admin.from("marketplace_listing_events")
      .select("id,listing_id,event,created_at")
      .in("event", ["download", "bookmark"])
      .order("created_at", { ascending: false })
      .limit(30);
    if (error) throw error;
    const listingIds = [...new Set((events ?? []).map(event => event.listing_id))];
    if (!listingIds.length) return NextResponse.json({ data: [] }, { headers: { "Cache-Control": "no-store" } });
    const { data: listings, error: listingError } = await admin.from("marketplace_listings")
      .select("id,slug,title,kind")
      .eq("status", "published")
      .in("id", listingIds);
    if (listingError) throw listingError;
    const byId = new Map((listings ?? []).map(listing => [listing.id, listing]));
    const data = (events ?? []).flatMap(event => {
      const listing = byId.get(event.listing_id);
      return listing ? [{ id: event.id, event: event.event, created_at: event.created_at, listing }] : [];
    }).slice(0, 12);
    return NextResponse.json({ data }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("Marketplace activity feed failed", error instanceof Error ? error.message : "unknown error");
    return NextResponse.json({ error: "Activity feed is not available." }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
