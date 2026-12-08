import { buildPageMetadata } from "@/lib/seo";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft, ShieldCheck } from "lucide-react";
import { isMarketplaceStaffPreviewAllowed } from "@/lib/admin-preview-access";
import { getMarketplaceServerClient } from "@/lib/supabase/server";

export const metadata = buildPageMetadata({ title: "Private resource preview", description: "A private staff-only preview for an unpublished marketplace submission.", path: "/admin/preview", imageKind: "private-preview", imageEyebrow: "PENDING REVIEW", noIndex: true });

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export default async function AdminPendingPreviewPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const client = await getMarketplaceServerClient();
  if (!client) {
    return <div className="page-shell"><div className="registry-empty"><span className="section-kicker">MODERATION PREVIEW</span><h2>Dedicated marketplace connection required.</h2></div></div>;
  }

  const { data: { user } } = await client.auth.getUser();
  if (!user) redirect(`/sign-in?next=${encodeURIComponent(`/admin/preview/${id}`)}`);

  const { data: isStaff, error: staffError } = await client.rpc("marketplace_is_staff");
  if (!isMarketplaceStaffPreviewAllowed(true, !staffError, Boolean(isStaff))) notFound();
  if (!uuidPattern.test(id)) notFound();

  const { data: listing, error: listingError } = await client
    .from("marketplace_listings")
    .select("id,title,summary,description_md,kind,status,created_at,current_version,license,owner_id,category_id")
    .eq("id", id)
    .eq("status", "pending")
    .maybeSingle();
  if (listingError || !listing) notFound();

  const [creatorResult, categoryResult] = await Promise.all([
    client.from("marketplace_profiles").select("display_name,handle").eq("id", listing.owner_id).maybeSingle(),
    listing.category_id
      ? client.from("marketplace_categories").select("name").eq("id", listing.category_id).maybeSingle()
      : Promise.resolve({ data: null, error: null }),
  ]);

  return (
    <main className="page-shell admin-page admin-preview-page">
      <div className="page-topline">
        <span>COMMUNITY OPERATIONS / PRIVATE PREVIEW</span>
        <span><ShieldCheck size={13} /> STAFF-VERIFIED SESSION</span>
      </div>
      <Link href="/admin" className="text-action"><ArrowLeft size={14} /> Back to moderation</Link>
      <section className="admin-section" aria-labelledby="preview-title">
        <span className="section-kicker">PENDING REVIEW — PRIVATE PREVIEW</span>
        <h1 id="preview-title">{listing.title}</h1>
        <p>{listing.summary}</p>
        <p className="muted-copy">This unpublished resource is visible only to authenticated marketplace staff. It has not been approved or published.</p>
        <div className="detail-facts">
          <div><span>TYPE</span><b>{listing.kind}</b></div>
          <div><span>CREATOR</span><b>{creatorResult.data?.display_name || creatorResult.data?.handle || "Creator"}</b></div>
          <div><span>CATEGORY</span><b>{categoryResult.data?.name || "Uncategorized"}</b></div>
          <div><span>SUBMITTED</span><b>{new Date(listing.created_at).toLocaleDateString()}</b></div>
          <div><span>VERSION</span><b>{listing.current_version || "Not specified"}</b></div>
          <div><span>LICENSE</span><b>{listing.license || "Not specified"}</b></div>
        </div>
      </section>
      <section className="detail-section">
        <span className="section-kicker">SUBMISSION CONTENT</span>
        <h2>About this resource</h2>
        {listing.description_md
          ? <p style={{ whiteSpace: "pre-wrap" }}>{listing.description_md}</p>
          : <p className="muted-copy">No extended description was provided.</p>}
      </section>
    </main>
  );
}
