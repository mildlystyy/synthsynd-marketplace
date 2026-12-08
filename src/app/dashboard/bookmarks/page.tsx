import { buildPageMetadata } from "@/lib/seo";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowUpRight, Bookmark } from "lucide-react";
import { getMarketplaceServerClient } from "@/lib/supabase/server";
import { ListingCard } from "@/components/listing-card";
import { DashboardNav, RemoveBookmark } from "@/components/user-workspace";
import type { Listing } from "@/lib/types";

export const metadata = buildPageMetadata({ title: "Saved resources", description: "Return to resources you have saved to your private Synthsynd World account.", path: "/dashboard/bookmarks", imageKind: "workspace", imageEyebrow: "YOUR SAVED WORK", noIndex: true });

export default async function BookmarksPage() {
  const client = await getMarketplaceServerClient();
  if (!client) return <div className="page-shell registry-empty"><h2>Marketplace connection required.</h2></div>;
  const { data: { user } } = await client.auth.getUser();
  if (!user) redirect("/sign-in?next=/dashboard/bookmarks");

  const { data: rows, error: bookmarksError } = await client
    .from("marketplace_bookmarks")
    .select("listing_id,created_at")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false });
  const ids = (rows ?? []).map(row => row.listing_id);
  const { data, error: listingsError } = !bookmarksError && ids.length
    ? await client.from("marketplace_listings_public")
      .select("id,slug,title,summary,kind,category,creator_name,creator_handle,creator_avatar_url,icon_url,rating_average,rating_count,download_count,updated_at,tags")
      .in("id", ids)
    : { data: [], error: null };
  const itemsById = new Map(((data ?? []) as Listing[]).map(item => [item.id, item]));
  const items = ids.flatMap(id => {
    const item = itemsById.get(id);
    return item ? [item] : [];
  });
  const loadError = bookmarksError || listingsError;

  return <div className="dashboard-page page-shell">
    <div className="page-topline"><span>CREATOR STUDIO / SAVED RESOURCES</span><span>{loadError ? "SAVED RESOURCES UNAVAILABLE" : `${items.length} SAVED`}</span></div>
    <header className="subdashboard-heading"><span className="section-kicker">A personal trail through the registry</span><h1>Saved for<br/><em>another day.</em></h1></header>
    <DashboardNav active="bookmarks"/>
    {loadError
      ? <div className="registry-empty" role="alert"><span className="section-kicker">SAVED RESOURCES COULD NOT BE LOADED</span><h2>Your bookmarks are still safe.</h2><p>Check the marketplace connection and try again. This page will not treat a query failure as an empty saved list.</p><Link href="/dashboard/bookmarks" className="text-action">Try again <ArrowUpRight size={15}/></Link></div>
      : items.length
        ? <div className="bookmark-list">{items.map((item, index) => <div key={item.id} className="bookmark-entry"><ListingCard item={item} index={index}/><RemoveBookmark listingId={item.id}/></div>)}</div>
        : <div className="registry-empty"><span className="empty-mark"><Bookmark size={20}/></span><h2>Your saved resources will collect here.</h2><p>Use Save on a listing detail page to keep useful resources close at hand.</p><Link href="/registry" className="text-action">Explore the registry <ArrowUpRight size={15}/></Link></div>}
  </div>;
}
