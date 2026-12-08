import { buildPageMetadata } from "@/lib/seo";
import { notFound, redirect } from "next/navigation";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { getMarketplaceServerClient } from "@/lib/supabase/server";
import { ListingEditor } from "@/components/listing-editor";

export const metadata = buildPageMetadata({ title: "Manage a release", description: "Edit and maintain a resource in your private creator workspace.", path: "/dashboard/agents", imageKind: "workspace", imageEyebrow: "CREATOR STUDIO / RELEASE MANAGEMENT", noIndex: true });

export default async function ManageListingPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const client = await getMarketplaceServerClient();
  if (!client) return <div className="page-shell registry-empty"><h2>Marketplace connection required.</h2></div>;
  const { data: { user } } = await client.auth.getUser();
  if (!user) redirect(`/sign-in?next=/dashboard/agents/${id}`);
  const { data } = await client.from("marketplace_listings")
    .select("id,title,summary,description_md,status,current_version,repository_url,license")
    .eq("id", id).eq("owner_id", user.id).maybeSingle();
  if (!data) notFound();
  const { data: media, error: mediaError } = await client.from("marketplace_listing_media")
    .select("id,bucket_id").eq("listing_id", id).eq("bucket_id", "agent-media-staging");

  return <div className="page-shell listing-manage-page">
    <Link href="/dashboard/agents" className="back-link"><ArrowLeft size={14} /> Your releases</Link>
    <div className="page-topline"><span>CREATOR STUDIO / EDIT RELEASE</span><span>{data.current_version ? `CURRENT VERSION ${data.current_version}` : "DRAFT RESOURCE"}</span></div>
    <header className="subdashboard-heading"><span className="section-kicker">Maintain your resource</span><h1>{data.title}</h1></header>
    {mediaError && <p className="form-message" role="status">Cover cleanup is temporarily unavailable. Your staged media remains private.</p>}
    <ListingEditor item={{ ...data, hasStagedCover: !mediaError && Boolean(media?.length) }} />
  </div>;
}
