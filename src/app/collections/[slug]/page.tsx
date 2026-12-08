import type { Metadata } from "next";
import { buildPageMetadata } from "@/lib/seo";import Link from "next/link";import {notFound} from "next/navigation";import {ArrowUpRight} from "lucide-react";import {ListingCard} from "@/components/listing-card";import {getMarketplaceServerClient} from "@/lib/supabase/server";import type {Listing} from "@/lib/types";
async function load(slug:string){const client=await getMarketplaceServerClient();if(!client)return null;const {data:collection}=await client.from("marketplace_collections").select("id,slug,title,description,owner_id,marketplace_profiles(display_name,handle)").eq("slug",slug).eq("visibility","public").maybeSingle();if(!collection)return null;const {data:entries}=await client.from("marketplace_collection_items").select("listing_id").eq("collection_id",collection.id).order("sort_order");const ids=(entries??[]).map(x=>x.listing_id);const {data:items}=ids.length?await client.from("marketplace_listings_public").select("id,slug,title,summary,kind,category,creator_name,creator_handle,creator_avatar_url,icon_url,rating_average,rating_count,download_count,updated_at,tags").in("id",ids):{data:[]};return {collection,items:(items??[]) as Listing[]};}
export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const result = await load(slug);
  const path = "/collections/" + encodeURIComponent(slug);
  if (!result) {
    return buildPageMetadata({
      title: "Public collection",
      description: "This public collection is unavailable.",
      path,
      imageKind: "collection",
      noIndex: true,
    });
  }
  return buildPageMetadata({
    title: result.collection.title,
    description: result.collection.description || "Explore this community-curated path through public AI marketplace resources.",
    path,
    imageKind: "collection",
    imageEyebrow: "COMMUNITY COLLECTION",
  });
}
export default async function CollectionPage({params}:{params:Promise<{slug:string}>}){const {slug}=await params;const result=await load(slug);if(!result)notFound();const creator=result.collection.marketplace_profiles?.[0];return <div className="page-shell"><div className="page-topline"><span>COLLECTION / {result.collection.slug}</span><span>CURATED BY THE COMMUNITY</span></div><header className="directory-heading"><span className="section-kicker">A community collection</span><h1>{result.collection.title}</h1><p>{result.collection.description||"A considered path through useful resources."}</p><p>Curated by <Link href={`/creators/${creator?.handle||""}`}>{creator?.display_name||"a creator"} <ArrowUpRight size={12}/></Link></p></header>{result.items.length?<div className="listing-grid">{result.items.map((item,i)=><ListingCard item={item} index={i} key={item.id}/>)}</div>:<p className="muted-copy">This collection does not have any published items yet.</p>}</div>;}
