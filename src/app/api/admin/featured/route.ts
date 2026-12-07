import { NextRequest, NextResponse } from "next/server";
import { enforceMarketplaceRateLimit } from "@/lib/api-rate-limit";
import { getMarketplaceServerClient } from "@/lib/supabase/server";
import { validateCookieMutationRequest } from "@/lib/csrf-origin";

const validId = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function POST(request: NextRequest) {
  try {
    const client = await getMarketplaceServerClient();
    if (!client) return NextResponse.json({ error: "Marketplace is not configured." }, { status: 503 });
    const { data: { user } } = await client.auth.getUser();
    if (!user) return NextResponse.json({ error: "Sign in required." }, { status: 401 });
    const { data: isAdmin, error: roleError } = await client.rpc("marketplace_is_admin");
    if (roleError) return NextResponse.json({ error: "Admin authorization could not be verified." }, { status: 503 });
    if (!isAdmin) return NextResponse.json({ error: "Marketplace admin access required." }, { status: 403 });

    const guard = validateCookieMutationRequest(request.headers.get("origin"), request.headers.get("content-type"), process.env.MARKETPLACE_APP_ORIGIN);
    if (!guard.ok) return NextResponse.json({ error: guard.error }, { status: guard.status });

    let body: unknown;
    try { body = await request.json(); }
    catch { return NextResponse.json({ error: "Request body must be valid JSON." }, { status: 400 }); }
    if (!body || typeof body !== "object") return NextResponse.json({ error: "Invalid request." }, { status: 400 });
    const { listingId, isFeatured } = body as { listingId?: unknown; isFeatured?: unknown };
    if (typeof listingId !== "string" || !validId.test(listingId) || typeof isFeatured !== "boolean") {
      return NextResponse.json({ error: "Listing and featured state are required." }, { status: 400 });
    }
    if (!await enforceMarketplaceRateLimit(request, "admin-featured", 20)) {
      return NextResponse.json({ error: "Rate limit exceeded." }, { status: 429 });
    }
    const { data, error } = await client.rpc("marketplace_set_listing_featured", { p_listing_id: listingId, p_is_featured: isFeatured });
    if (error) throw error;
    if (!data) return NextResponse.json({ error: "Only published listings can be featured." }, { status: 404 });
    return NextResponse.json({ ok: true, isFeatured });
  } catch (error) {
    console.error("Featured resource update failed", error instanceof Error ? error.message : "unknown error");
    return NextResponse.json({ error: "Featured resource could not be updated." }, { status: 500 });
  }
}
