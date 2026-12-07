import Link from "next/link";
import { ArrowUpRight, Download, Star } from "lucide-react";
import type { Listing } from "@/lib/types";

export function ListingCard({ item, index = 0 }: { item: Listing; index?: number }) {
  return <article className="listing-card" style={{ animationDelay: `${Math.min(index, 8) * 55}ms` }}>
    <div className="listing-card-top">{item.icon_url ? <img className="listing-card-icon" src={item.icon_url} alt="" /> : <span className={`kind-mark kind-${item.kind}`}>{item.kind.slice(0, 1).toUpperCase()}</span>}<span className="kind-label">{item.kind}</span>{item.category && <span className="listing-card-category">{item.category}</span>}<Link className="card-open" href={`/listing/${item.slug}`} aria-label={`Open ${item.title}`}><ArrowUpRight size={17} /></Link></div>
    <h3><Link href={`/listing/${item.slug}`}>{item.title}</Link></h3>
    <p className="listing-summary">{item.summary}</p>
    <div className="listing-tags">{item.tags.slice(0, 3).map((tag) => <span key={tag}>{tag}</span>)}</div>
    <div className="listing-card-bottom"><Link href={`/creators/${item.creator_handle}`} className="creator-link">by {item.creator_name}</Link><div className="listing-metrics">{item.rating_average !== null && <span><Star size={13} /> {item.rating_average.toFixed(1)}</span>}<span><Download size={13} /> {item.download_count}</span></div></div>
  </article>;
}
