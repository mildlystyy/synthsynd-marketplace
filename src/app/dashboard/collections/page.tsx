import { buildPageMetadata } from "@/lib/seo";
import { redirect } from "next/navigation";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { getMarketplaceServerClient } from "@/lib/supabase/server";
import { CollectionCreator } from "@/components/collection-creator";
import { CollectionManager } from "@/components/collection-manager";
import { DashboardNav } from "@/components/user-workspace";

export const metadata = buildPageMetadata({ title: "Your collections", description: "Create and manage public or private collections in your creator workspace.", path: "/dashboard/collections", imageKind: "workspace", imageEyebrow: "CREATOR STUDIO / COLLECTIONS", noIndex: true });

export default async function MyCollections() {
  const client = await getMarketplaceServerClient();
  if (!client) return <div className="page-shell registry-empty"><h2>Marketplace connection required.</h2></div>;
  const { data: { user } } = await client.auth.getUser();
  if (!user) redirect("/sign-in?next=/dashboard/collections");

  const [collectionsResult, listingsResult] = await Promise.all([
    client.from("marketplace_collections").select("id,owner_id,slug,title,description,visibility,created_at")
      .eq("owner_id", user.id).order("created_at", { ascending: false }),
    client.from("marketplace_listings_public").select("id,title,slug")
      .order("published_at", { ascending: false }).limit(1000),
  ]);
  const collections = collectionsResult.data ?? [];
  const collectionIds = collections.map(collection => collection.id);
  const itemsResult = collectionIds.length
    ? await client.from("marketplace_collection_items").select("collection_id,listing_id,sort_order")
      .in("collection_id", collectionIds).order("sort_order", { ascending: true })
    : { data: [], error: null };
  const itemsByCollection = new Map<string, string[]>();
  for (const item of itemsResult.data ?? []) {
    const current = itemsByCollection.get(item.collection_id) ?? [];
    current.push(item.listing_id);
    itemsByCollection.set(item.collection_id, current);
  }
  const queryError = collectionsResult.error;

  return <div className="dashboard-page page-shell">
    <div className="page-topline"><span>CREATOR STUDIO / COLLECTIONS</span><span>{queryError ? "COLLECTION DATA UNAVAILABLE" : `${collections.length} CURATED PATHS`}</span></div>
    <header className="subdashboard-heading"><span className="section-kicker">Bring useful resources together</span><h1>Curate a path<br/><em>through the world.</em></h1></header>
    <DashboardNav active="collections"/>
    {queryError && <div className="collection-query-error" role="alert"><b>Your collections could not be loaded.</b><span>Check the marketplace connection and try again. No collection data was changed.</span></div>}
    {!queryError && <div className="collection-manage-layout">
      <section className="collection-owned-list">
        <span className="section-kicker">YOUR COLLECTIONS</span>
        {collections.length ? collections.map(collection => {
          const listingIds = itemsByCollection.get(collection.id) ?? [];
          return <article className="managed-collection-entry" key={collection.id}>
            <header>
              <div><span className="section-kicker">{collection.visibility.toUpperCase()} · {itemsResult.error ? "—" : listingIds.length} {listingIds.length === 1 ? "RESOURCE" : "RESOURCES"}</span><h2>{collection.title}</h2><p>{collection.description || "No description yet."}</p></div>
              {collection.visibility === "public" && <Link href={`/collections/${collection.slug}`} className="collection-public-link" aria-label={`Open public collection ${collection.title}`}><ArrowUpRight size={16}/></Link>}
            </header>
            <CollectionManager collection={collection} initialListingIds={listingIds} listings={listingsResult.data ?? []} itemsLoadError={Boolean(itemsResult.error)} listingsUnavailable={Boolean(listingsResult.error)} />
          </article>;
        }) : <p className="muted-copy">No collections yet. Create a focused, useful group of resources.</p>}
        {itemsResult.error && collections.length > 0 && <p className="collection-query-error" role="alert">Collection resources could not be loaded. Editing and adding resources are paused; retry the page before changing items.</p>}
        {listingsResult.error && <p className="collection-query-error" role="alert">Published resources could not be loaded. You can still edit details, remove visible resources or delete a collection.</p>}
      </section>
      <aside className="collection-create"><span className="section-kicker">NEW COLLECTION</span><h2>Set a direction.</h2><CollectionCreator listings={listingsResult.data ?? []}/>{listingsResult.error && <p className="collection-query-error" role="status">The published-resource picker is unavailable. You can still create an empty collection.</p>}</aside>
    </div>}
  </div>;
}
