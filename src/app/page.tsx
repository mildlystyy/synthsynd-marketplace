import { buildPageMetadata } from "@/lib/seo";
import Link from "next/link";
import { ArrowDownRight, ArrowRight, ArrowUpRight, Boxes, Braces, Command, Compass, Layers3, Search, Sparkles, Wrench } from "lucide-react";
import { ListingCard } from "@/components/listing-card";
import { MarketplaceActivityFeed } from "@/components/marketplace-activity-feed";
import { getLatestListings } from "@/lib/data";
import { kinds } from "@/lib/types";

const icons = [Compass, Braces, Wrench, Boxes, Layers3, Sparkles, Command, ArrowDownRight];

export const metadata = buildPageMetadata({ title: "The open AI systems marketplace", description: "Discover community-built agents, prompts, tools, skills and bundles. Understand how each one works, then make it part of your own practice.", path: "/", imageKind: "home", imageEyebrow: "AN OPEN INDEX FOR PRACTICAL INTELLIGENCE" });
export default async function HomePage() {
  const latest = await getLatestListings(4);
  const client = (await import("@/lib/supabase/server")).getMarketplaceServerClient;
  const supabase = await client();
  const { data: categories } = supabase
    ? await supabase.from("marketplace_categories").select("slug,name,description").order("sort_order").limit(8)
    : { data: null };
  const { data: featuredRows, error: featuredError } = supabase
    ? await supabase.from("marketplace_listings_public").select("id,slug,title,summary,kind,category,creator_name,creator_handle,creator_avatar_url,icon_url,rating_average,rating_count,download_count,updated_at,tags,featured_at").eq("is_featured", true).order("featured_at", { ascending: false }).limit(3)
    : { data: null, error: null };
  const featured = featuredError ? [] : featuredRows ?? [];
  return <>
    <section className="home-hero">
      <div className="hero-copy"><div className="eyebrow"><span className="eyebrow-line" /> An open index for practical intelligence</div>
        <h1>Useful systems<br /><em>start somewhere.</em></h1>
        <p className="hero-subtitle">Discover community-built agents, tools, prompts and workflows. Understand how each one works, then make it part of your own practice.</p>
        <form action="/registry" className="hero-search"><Search size={19} /><input name="q" placeholder="Search by capability, task or name" aria-label="Search agents and tools" /><button type="submit">Search the registry <ArrowUpRight size={17} /></button></form>
        <div className="search-notes"><span>Browse a format</span>{kinds.map((kind) => <Link href={`/registry?kind=${kind.id}`} key={kind.id}>{kind.label}</Link>)}</div>
      </div>
      <aside className="hero-aside"><span className="aside-index">SYNTHSYND WORLD / FIELD NOTES 01</span><div className="hero-aside-rule"/><p>Openly shared work.<br/><em>Made useful by people.</em></p><span className="aside-caption">A community catalog for the systems we build, test and pass forward.</span><Link href="/about">How the marketplace works <ArrowUpRight size={14} /></Link></aside>
      <div className="hero-baseline"><span>DISCOVER · PUBLISH · IMPROVE</span><span>EVERY RELEASE IS FREE <ArrowDownRight size={13} /></span></div>
    </section>

    <section className="section section-explore"><div className="section-heading"><div><span className="section-kicker">A place for practical intelligence</span><h2>Explore the registry</h2></div><p>Different forms. Shared ambition.<br />Start with what you need to make.</p></div>
      <div className="format-grid">{kinds.map((kind, i) => { const Icon = [Command, Braces, Wrench, Sparkles, Layers3][i]; return <Link href={`/registry?kind=${kind.id}`} className="format-item" key={kind.id}><span className="format-number">0{i + 1}</span><Icon size={20} strokeWidth={1.55} /><strong>{kind.label}</strong><span>Browse {kind.label.toLowerCase()} <ArrowUpRight size={14} /></span></Link>; })}</div>
    </section>

    <section className="section category-section"><div className="category-intro"><span className="section-kicker">Find your field of work</span><h2>Start with<br />the work itself.</h2><p>Explore the catalog by the kind of problem you’re trying to solve.</p><Link href="/categories" className="text-action">All categories <ArrowRight size={16} /></Link></div><div className="category-list">{categories?.length ? categories.map((category, i) => { const Icon = icons[i % icons.length]; return <Link href={`/registry?category=${encodeURIComponent(category.name)}`} key={category.slug}><span className="category-icon"><Icon size={17} /></span><span>{category.name}</span><span className="category-arrow"><ArrowUpRight size={16} /></span></Link>; }) : <div className="category-unavailable">Categories will appear when the marketplace database is configured.</div>}</div></section>

    <section className="section new-releases"><div className="section-heading"><div><span className="section-kicker">Fresh from the community</span><h2>Recently published</h2></div><Link href="/registry?sort=recent" className="text-action">Browse all resources <ArrowRight size={16} /></Link></div>
      {latest.length > 0 ? <div className="listing-grid">{latest.map((item, index) => <ListingCard item={item} key={item.id} index={index} />)}</div> : <div className="empty-registry"><span className="empty-mark"><Command size={21} /></span><div><h3>The registry is ready for its first release.</h3><p>Newly published resources will appear here after the marketplace database is configured and creators share their work.</p></div><Link href="/publish" className="text-action">Be the first to publish <ArrowUpRight size={16} /></Link></div>}
    </section>

    {featured.length > 0 && <section className="section featured-world"><div className="featured-world-heading"><div><span className="section-kicker">SELECTED BY THE EDITORIAL TEAM</span><h2>Worth a closer look.</h2><p>A small selection of approved public releases, curated for clarity and practical value.</p></div><Link href="/registry?sort=trending" className="text-action">Explore every release <ArrowRight size={15} /></Link></div><div className="featured-world-list">{featured.map((item,index)=><Link href={`/listing/${item.slug}`} className="featured-world-item" key={item.id}><span className="featured-world-index">0{index+1}</span><span className="featured-world-meta">{item.kind}{item.category?` / ${item.category}`:""}</span><span className="featured-world-copy"><b>{item.title}</b><small>{item.summary}</small></span><span className="featured-world-maker">{item.creator_name}<small>@{item.creator_handle}</small></span><span className="featured-world-signal">{item.rating_count?`${item.rating_average} · ${item.rating_count} ratings`:"Not rated yet"}<small>{item.download_count} free downloads</small></span><ArrowUpRight size={16}/></Link>)}</div></section>}

    <MarketplaceActivityFeed />

    <section className="maker-band"><div><span className="section-kicker">For the people who make</span><h2>Your work can<br /><em>travel further.</em></h2></div><div className="maker-band-side"><p>Publish a thoughtful release with clear documentation and a versioned package. Discovery, publishing and downloads are free for everyone.</p><Link href="/publish" className="button-light">Open the creator studio <ArrowUpRight size={16} /></Link><Link href="/developers" className="under-link">Developer resources <ArrowRight size={14} /></Link></div><span className="band-coordinate">OPEN CATALOG / COMMUNITY BUILT</span></section>
  </>;
}
