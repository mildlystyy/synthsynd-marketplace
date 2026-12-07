import { NextRequest, NextResponse } from "next/server";
import { getMarketplaceServerClient } from "@/lib/supabase/server";
import { getMarketplaceAdminClient } from "@/lib/supabase/admin";
import { validateCookieMutationRequest } from "@/lib/csrf-origin";
import { promotePendingListingMedia } from "@/lib/media-promotion";

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const actions = ["approve", "reject", "archive", "restore", "resolve_report", "dismiss_report"] as const;

export async function POST(request: NextRequest) {
  try {
    const session = await getMarketplaceServerClient();
    if (!session) return NextResponse.json({ error: "Marketplace is not configured." }, { status: 503 });
    const { data: { user } } = await session.auth.getUser();
    if (!user) return NextResponse.json({ error: "Sign in required." }, { status: 401 });
    const { data: staff, error: staffError } = await session.rpc("marketplace_is_staff");
    if (staffError || !staff) return NextResponse.json({ error: "Moderator access required." }, { status: 403 });

    const guard = validateCookieMutationRequest(request.headers.get("origin"), request.headers.get("content-type"), process.env.MARKETPLACE_APP_ORIGIN);
    if (!guard.ok) return NextResponse.json({ error: guard.error }, { status: guard.status });
    const body = await request.json();
    const action = String(body.action || "");
    const id = String(body.id || "");
    const note = typeof body.note === "string" ? body.note.slice(0, 2000) : "";
    if (!uuid.test(id) || !(actions as readonly string[]).includes(action)) {
      return NextResponse.json({ error: "Invalid moderation action." }, { status: 400 });
    }

    const admin = getMarketplaceAdminClient();
    const { data: allowed, error: limitError } = await admin.rpc("marketplace_consume_rate_limit", {
      p_bucket_key: `moderation:${user.id}`, p_max_hits: 60, p_window_seconds: 60,
    });
    if (limitError) throw limitError;
    if (!allowed) return NextResponse.json({ error: "Please wait before submitting more moderation actions." }, { status: 429 });

    let listingId: string | null = null;
    let ownerId: string | null = null;
    let targetReport: string | null = null;

    if (["approve", "reject", "archive", "restore"].includes(action)) {
      const { data: listing, error } = await admin.from("marketplace_listings")
        .select("id,owner_id,status").eq("id", id).maybeSingle();
      if (error) throw error;
      if (!listing) return NextResponse.json({ error: "Listing not found." }, { status: 404 });

      if (action === "approve" || action === "reject") {
        if (listing.status !== "pending") {
          return NextResponse.json({ error: "Only pending releases can be approved or rejected." }, { status: 409 });
        }
        if (action === "approve") {
          const { data: media, error: mediaError } = await admin.from("marketplace_listing_media")
            .select("id,listing_id,bucket_id,object_path,alt_text,sort_order")
            .eq("listing_id", id).order("sort_order", { ascending: true });
          if (mediaError) throw mediaError;

          // Promotion verifies owner-scoped paths, copies private bytes and
          // verifies the public object before any status change occurs.
          const promotion = await promotePendingListingMedia(admin, { id: listing.id, owner_id: listing.owner_id }, media ?? []);
          const { data: published, error: updateError } = await admin.rpc("marketplace_publish_pending_listing", {
            p_listing_id: id,
            p_media: promotion.media,
            p_icon_path: promotion.iconPath,
          });
          if (updateError || !published) {
            const { data: currentListing, error: statusError } = await admin.from("marketplace_listings")
              .select("status").eq("id", id).maybeSingle();
            if (!statusError && currentListing?.status !== "published" && promotion.newlyPromotedPaths.length) {
              const { error: orphanError } = await admin.storage.from("agent-media").remove(promotion.newlyPromotedPaths);
              if (orphanError) console.error("Unpublished cover promotion cleanup failed", orphanError.message);
            }
            if (updateError) throw updateError;
            return NextResponse.json({ error: "The listing changed during approval. Review it again before retrying." }, { status: 409 });
          }
          if (promotion.stagingPaths.length) {
            const { error: cleanupError } = await admin.storage.from("agent-media-staging").remove(promotion.stagingPaths);
            if (cleanupError) console.error("Private staged cover cleanup failed", cleanupError.message);
          }
        } else {
          // Rejected media stays in private staging so the creator can revise
          // and resubmit it. No public media is deleted here.
          const { error: updateError } = await admin.from("marketplace_listings").update({ status: "rejected", rejection_reason: note || "Please revise this release and resubmit." })
            .eq("id", id).eq("status", "pending");
          if (updateError) throw updateError;
        }
        listingId = id;
        ownerId = listing.owner_id;
      } else {
        const { error: updateError } = await admin.from("marketplace_listings")
          .update({ status: action === "archive" ? "archived" : "published" }).eq("id", id);
        if (updateError) throw updateError;
        listingId = id;
        ownerId = listing.owner_id;
      }
    } else {
      const { data: report, error } = await admin.from("marketplace_reports")
        .select("id,listing_id,reporter_id").eq("id", id).maybeSingle();
      if (error) throw error;
      if (!report) return NextResponse.json({ error: "Report not found." }, { status: 404 });
      const { error: updateError } = await admin.from("marketplace_reports")
        .update({ status: action === "resolve_report" ? "resolved" : "dismissed" }).eq("id", id);
      if (updateError) throw updateError;
      listingId = report.listing_id;
      targetReport = id;
      ownerId = report.reporter_id;
    }

    const { error: actionError } = await admin.from("marketplace_moderation_actions")
      .insert({ moderator_id: user.id, listing_id: listingId, report_id: targetReport, action, note });
    if (actionError) throw actionError;
    if (ownerId && ["approve", "reject"].includes(action)) {
      await admin.from("marketplace_notifications").insert({
        user_id: ownerId,
        actor_id: user.id,
        listing_id: listingId,
        kind: action === "approve" ? "approved" : "rejected",
        message: action === "approve" ? "Your resource is now published in the registry." : `Your release needs changes before publication. ${note}`.slice(0, 500),
      });
    }
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Moderation action failed", error instanceof Error ? error.message : "unknown error");
    return NextResponse.json({ error: "Moderation action could not be completed." }, { status: 500 });
  }
}
