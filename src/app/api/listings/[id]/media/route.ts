import { NextRequest, NextResponse } from "next/server";
import { getMarketplaceServerClient } from "@/lib/supabase/server";
import { validateCookieMutationRequest } from "@/lib/csrf-origin";

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/** Removes only the authenticated owner's staged covers for an editable listing. */
export async function DELETE(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const guard = validateCookieMutationRequest(request.headers.get("origin"), request.headers.get("content-type"), process.env.MARKETPLACE_APP_ORIGIN);
  if (!guard.ok) return NextResponse.json({ error: guard.error }, { status: guard.status });

  const client = await getMarketplaceServerClient();
  if (!client) return NextResponse.json({ error: "Marketplace is not configured." }, { status: 503 });
  const { data: { user } } = await client.auth.getUser();
  if (!user) return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  const { id } = await params;
  if (!uuid.test(id)) return NextResponse.json({ error: "Invalid listing." }, { status: 400 });

  const { data: listing, error: listingError } = await client.from("marketplace_listings")
    .select("id,owner_id,status").eq("id", id).eq("owner_id", user.id).maybeSingle();
  if (listingError) return NextResponse.json({ error: "Listing could not be verified." }, { status: 503 });
  if (!listing) return NextResponse.json({ error: "Listing not found." }, { status: 404 });
  if (!(listing.status === "draft" || listing.status === "rejected")) {
    return NextResponse.json({ error: "Only draft or rejected listing media can be removed." }, { status: 409 });
  }

  const { data: rows, error: mediaError } = await client.from("marketplace_listing_media")
    .select("id,object_path").eq("listing_id", id).eq("bucket_id", "agent-media-staging");
  if (mediaError) return NextResponse.json({ error: "Staged media could not be loaded." }, { status: 503 });
  const paths = (rows ?? []).map((row) => row.object_path);
  if (!paths.length) return NextResponse.json({ ok: true, removed: 0 });

  const { error: storageError } = await client.storage.from("agent-media-staging").remove(paths);
  if (storageError) return NextResponse.json({ error: "Private staged media could not be removed. Listing data was kept." }, { status: 503 });
  const { error: deleteError } = await client.from("marketplace_listing_media")
    .delete().in("id", (rows ?? []).map((row) => row.id)).eq("listing_id", id).eq("bucket_id", "agent-media-staging");
  if (deleteError) return NextResponse.json({ error: "The cover file was removed, but its metadata cleanup failed. Retry this action." }, { status: 503 });
  return NextResponse.json({ ok: true, removed: paths.length });
}
