import type { Metadata } from "next";
import { buildPageMetadata } from "@/lib/seo";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowUpRight, CalendarDays, ChevronRight, Star, Tag } from "lucide-react";
import { ListingActions, ReviewForm, CommentForm } from "@/components/listing-actions";
import { getMarketplaceServerClient } from "@/lib/supabase/server";
import { isListingBookmarked } from "@/lib/bookmarks";
import type { Listing } from "@/lib/types";
import {ListingViewTracker} from "@/components/listing-view-tracker";

async function getListing(slug:string){const client=await getMarketplaceServerClient();if(!client)return null;const {data}=await client.from("marketplace_listings_public").select("*").eq("slug",slug).maybeSingle();return data as (Listing&{description_md:string;repository_url:string|null;license:string|null;current_version:string|null;published_at:string|null})|null;}
export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const item = await getListing(slug);
  const path = "/listing/" + encodeURIComponent(slug);
  if (!item) {
    return buildPageMetadata({
      title: "Resource not found",
      description: "This public marketplace resource is unavailable.",
      path,
      imageKind: "resource",
      imageEyebrow: "COMMUNITY RELEASE",
      noIndex: true,
    });
  }
  const creator = item.creator_name ? " by " + item.creator_name : "";
  return buildPageMetadata({
    title: item.title,
    description: item.summary || "Explore this community-built " + item.kind + creator + " on Synthsynd World.",
    path,
    imageKind: "resource",
    imageEyebrow: item.kind.toUpperCase() + " / COMMUNITY RELEASE",
  });
}
export default async function ListingDetailPage({params}:{params:Promise<{slug:string}>}){
  const {slug}=await params;const item=await getListing(slug);if(!item)notFound();const client=await getMarketplaceServerClient();if(!client)notFound();
  const {data:{user},error:authError}=await client.auth.getUser();let initialBookmarked=false;let initialBookmarkError=Boolean(authError);
  if(user&&!authError){try{initialBookmarked=await isListingBookmarked(client,user.id,item.id);}catch{initialBookmarkError=true;}}
  const [reviewsResult,commentsResult,creatorResult,versionsResult]=await Promise.all([
    client!.from("marketplace_reviews").select("id,rating,body,created_at,marketplace_profiles(display_name,handle)").eq("listing_id",item.id).order("created_at",{ascending:false}).limit(12),
    client!.from("marketplace_comments").select("id,body,created_at,marketplace_profiles(display_name,handle)").eq("listing_id",item.id).is("parent_id",null).order("created_at",{ascending:false}).limit(20),
    client!.from("marketplace_profiles").select("display_name,handle,bio").eq("handle",item.creator_handle).maybeSingle(),
    client!.from("marketplace_listing_versions_public").select("version,changelog,created_at").eq("listing_id",item.id).order("created_at",{ascending:false}).limit(12),
  ]);
  const reviews=reviewsResult.data??[];const comments=commentsResult.data??[];const creator=creatorResult.data;const versions=versionsResult.data??[];
  const markdownToText=(text:string)=>text.replace(/```[\s\S]*?```/g,"Code example").replace(/[#*_`>\[\]()]/g,"");
  return <article className="detail-page page-shell"><ListingViewTracker listingId={item.id}/><div className="detail-breadcrumb"><Link href="/registry">Registry</Link><ChevronRight size={14}/><span>{item.kind}</span><ChevronRight size={14}/><span>{item.title}</span></div><div className="detail-layout"><div className="detail-main"><header className="detail-header">{item.icon_url&&<div className="listing-cover"><img src={item.icon_url} alt={`Cover image for ${item.title}`} /></div>}<div className="detail-kind"><span className={`kind-mark kind-${item.kind}`}>{item.kind[0].toUpperCase()}</span>{item.kind}<span className="free-tag">FREE TO DOWNLOAD</span></div><h1>{item.title}</h1><p className="detail-summary">{item.summary}</p><div className="detail-tags">{(item.tags??[]).map(tag=><span key={tag}><Tag size={12}/>{tag}</span>)}</div><ListingActions listingId={item.id} initialBookmarked={initialBookmarked} initialBookmarkError={initialBookmarkError}/></header>
      <div className="detail-facts"><div><span>CREATED BY</span><Link href={`/creators/${item.creator_handle}`}>{item.creator_name}<ArrowUpRight size={13}/></Link></div><div><span>RELEASE</span><b>{item.current_version||"Versioned release"}</b></div><div><span>UPDATED</span><b><CalendarDays size={13}/>{new Date(item.updated_at).toLocaleDateString("en",{year:"numeric",month:"short",day:"numeric"})}</b></div><div><span>RATING</span><b><Star size={13}/>{item.rating_average?.toFixed(1)??"New"} {item.rating_count?`(${item.rating_count})`:""}</b></div></div>
      <section className="detail-section"><span className="section-kicker">ABOUT THIS RELEASE</span><h2>What it does</h2>{item.description_md?<p className="detail-description">{markdownToText(item.description_md)}</p>:<p className="muted-copy">The creator has not added a longer description yet.</p>}{item.repository_url&&<a className="text-action" href={item.repository_url} target="_blank" rel="noreferrer">Source repository <ArrowUpRight size={14}/></a>}</section>
      <section className="detail-section"><span className="section-kicker">RELEASE HISTORY</span><h2>Versions</h2>{versions.length?<div className="version-list">{versions.map(v=><div key={v.version}><b>{v.version}</b><span>{v.changelog||"Release published"}</span><time>{new Date(v.created_at).toLocaleDateString()}</time></div>)}</div>:<p className="muted-copy">Version history will appear when releases are published.</p>}</section>
      <section className="detail-section community-section"><span className="section-kicker">COMMUNITY NOTES</span><h2>Reviews & discussion</h2><div className="community-columns"><div><h3>Reviews <span>{item.rating_count}</span></h3>{reviewsResult.error?<p className="muted-copy" role="status">Reviews are temporarily unavailable. Please try again later.</p>:reviews.length?reviews.map((review:any)=><div className="community-entry" key={review.id}><div><b>{review.marketplace_profiles?.display_name??"Community member"}</b><span><Star size={12}/>{review.rating}</span></div><p>{review.body||"Rated this release."}</p></div>):<p className="muted-copy">No reviews yet.</p>}<ReviewForm listingId={item.id}/></div><div><h3>Discussion <span>{comments.length}</span></h3>{comments.length?comments.map((comment:any)=><div className="community-entry" key={comment.id}><div><b>{comment.marketplace_profiles?.display_name??"Community member"}</b><time>{new Date(comment.created_at).toLocaleDateString()}</time></div><p>{comment.body}</p></div>):<p className="muted-copy">Start a constructive discussion.</p>}<CommentForm listingId={item.id}/></div></div></section>
      </div><aside className="detail-aside"><span className="section-kicker">THE CREATOR</span>{creator?<><h2>{creator.display_name}</h2><p>{creator.bio||"An independent creator contributing to the world."}</p><Link href={`/creators/${creator.handle}`} className="text-action">View profile <ArrowUpRight size={14}/></Link></>:<p className="muted-copy">Creator information unavailable.</p>}<div className="aside-divider"/><span className="section-kicker">DETAILS</span><dl><dt>Category</dt><dd>{item.category||"Uncategorized"}</dd><dt>License</dt><dd>{item.license||"Not specified"}</dd><dt>Published</dt><dd>{item.published_at?new Date(item.published_at).toLocaleDateString():"—"}</dd></dl><div className="aside-divider"/><Link className="report-link" href={`/report?listing=${item.id}`}>Report a concern <ArrowUpRight size={13}/></Link></aside></div></article>;
}
