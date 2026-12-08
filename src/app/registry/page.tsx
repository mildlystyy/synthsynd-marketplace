import type { Metadata } from "next";
import { buildPageMetadata } from "@/lib/seo";
import Link from "next/link";
import { ArrowRight, Search } from "lucide-react";
import { ListingCard } from "@/components/listing-card";
import { getMarketplaceServerClient } from "@/lib/supabase/server";
import type { Listing, ListingKind } from "@/lib/types";
import {SaveSearch} from "@/components/save-search";


export async function generateMetadata({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}): Promise<Metadata> {
  const params = await searchParams;
  const query = typeof params.q === "string" ? params.q.replace(/\s+/g, " ").trim().slice(0, 72) : "";
  const rawKind = typeof params.kind === "string" ? params.kind : "";
  const kind = ["agent", "prompt", "tool", "skill", "bundle"].includes(rawKind) ? rawKind : "";
  const category = typeof params.category === "string" ? params.category.trim().slice(0, 60) : "";
  const rawSort = typeof params.sort === "string" ? params.sort : "recent";
  const sort = ["recent", "popular", "rated", "trending"].includes(rawSort) ? rawSort : "recent";
  const filtered = Boolean(query || kind || category || sort !== "recent");
  const title = query
    ? "Search results for “" + query + "”"
    : [kind, category].filter(Boolean).join(" · ") || "Marketplace registry";
  const description = query
    ? "Search the Synthsynd World registry for “" + query + "” across community-built agents, prompts, tools, skills and bundles."
    : category
      ? "Explore " + (kind ? kind + " " : "") + "resources in " + category + " from the Synthsynd World community."
      : kind
        ? "Browse community-built " + kind + " resources in the Synthsynd World marketplace."
        : "Search independent agents, tools, skills, prompts and bundles created to solve real problems.";
  return buildPageMetadata({
    title,
    description,
    path: "/registry",
    imageKind: "registry",
    imageEyebrow: query ? "REGISTRY / SEARCH RESULTS" : "THE OPEN REGISTRY",
    noIndex: filtered,
  });
}
const kindOptions: ListingKind[] = ["agent", "prompt", "tool", "skill", "bundle"];

export default async function RegistryPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams;
  const q = typeof params.q === "string" ? params.q.trim().slice(0, 100) : "";
  const kind = typeof params.kind === "string" && kindOptions.includes(params.kind as ListingKind) ? params.kind : "";
  const category = typeof params.category === "string" ? params.category.slice(0, 80) : "";
  const sortOptions = ["recent", "popular", "rated", "trending"] as const;
  const sort = typeof params.sort === "string" && sortOptions.includes(params.sort as (typeof sortOptions)[number]) ? params.sort : "recent";
  const supabase = await getMarketplaceServerClient();
  let results: Listing[] = [];
  let configured = Boolean(supabase);
  let queryFailed = false;
  const { data: categories } = supabase
    ? await supabase.from("marketplace_categories").select("name").order("sort_order")
    : { data: null };
  if (supabase) {
    let query = supabase.from("marketplace_listings_public").select("id,slug,title,summary,kind,category,creator_name,creator_handle,creator_avatar_url,icon_url,rating_average,rating_count,download_count,updated_at,tags");
    if (q) {
      const term = q.replace(/[^\p{L}\p{N} _-]/gu, " ").replace(/\s+/g, " ").trim();
      if (term) {
        const tagTerms = [...new Set(term.split(" ").filter(Boolean))].slice(0, 5);
        const filters = [`title.ilike.%${term}%`, `summary.ilike.%${term}%`, ...tagTerms.map((tag) => `tags.cs.{${tag}}`)];
        query = query.or(filters.join(","));
      }
    }
    if (kind) query = query.eq("kind", kind);
    if (category) query = query.eq("category", category);
    if (sort === "popular") query = query.order("download_count", { ascending: false });
    else if (sort === "rated") query = query.order("rating_average", { ascending: false, nullsFirst: false });
    else if (sort === "trending") query = query.order("trend_score", { ascending: false });
    else query = query.order("published_at", { ascending: false });
    const { data, error } = await query.limit(60);
    configured = !error;
    queryFailed = Boolean(error);
    results = (data ?? []) as Listing[];
  }
  const registryHref = (nextKind: string) => {
    const search = new URLSearchParams();
    if (nextKind) search.set("kind", nextKind);
    if (q) search.set("q", q);
    if (category) search.set("category", category);
    if (sort !== "recent") search.set("sort", sort);
    const queryString = search.toString();
    return queryString ? `/registry?${queryString}` : "/registry";
  };
  return <div className="page-shell">
    <div className="page-topline"><span>THE OPEN REGISTRY / 001</span><span>FREE TO EXPLORE · FREE TO SHARE</span></div>
    <section className="registry-hero"><div><span className="section-kicker">Find a system for the work</span><h1>Marketplace<br /><em>registry.</em></h1><p>Search independent agents, tools, skills, prompts and bundles created to solve real problems.</p></div><form action="/registry" className="registry-search"><Search size={19}/><input name="q" defaultValue={q} placeholder="Search by name, capability or intent"/>{kind&&<input type="hidden" name="kind" value={kind}/ >}{category&&<input type="hidden" name="category" value={category}/ >}{sort!=="recent"&&<input type="hidden" name="sort" value={sort}/ >}<button>Search <ArrowRight size={15}/></button></form></section>
    <div className="registry-toolbar"><div className="registry-filters"><Link className={!kind ? "active" : ""} href={registryHref("")}>Everything</Link>{kindOptions.map((option)=><Link className={kind===option?"active":""} key={option} href={registryHref(option)}>{option[0].toUpperCase()+option.slice(1)}s</Link>)}</div><form action="/registry" className="sort-control">{q&&<input type="hidden" name="q" value={q}/ >}{kind&&<input type="hidden" name="kind" value={kind}/ >}<label htmlFor="category">Category</label><select id="category" name="category" defaultValue={category}><option value="">All fields</option>{(categories??[]).map((item)=><option key={item.name} value={item.name}>{item.name}</option>)}</select><label htmlFor="sort">Sort</label><select id="sort" name="sort" defaultValue={sort}><option value="recent">Recently added</option><option value="trending">Trending · 30 days</option><option value="popular">Most downloaded</option><option value="rated">Top rated</option></select><button aria-label="Apply filters">Apply</button></form></div><SaveSearch filters={{q,kind,category,sort}}/>
    {results.length ? <><p className="result-count">{results.length} {results.length===1?"resource":"resources"}{q?` matching “${q}”`:" in the registry"}</p><div className="listing-grid registry-grid">{results.map((item,i)=><ListingCard item={item} index={i} key={item.id}/>)}</div></>:<div className="registry-empty"><span className="section-kicker">{queryFailed?"REGISTRY REQUEST UNAVAILABLE":configured?"NO MATCHING RELEASES":"DATABASE NOT CONFIGURED"}</span><h2>{queryFailed?"The catalog could not be loaded.":configured?"Nothing here yet.":"The index is prepared."}</h2><p>{queryFailed?"Please refresh in a moment. Your filters are preserved.":configured?"Try another search or browse the full registry. The catalog grows as creators publish their work.":"Connect this independent app to the dedicated marketplace project and apply its migration manually. Published resources will then appear here."}</p><div><Link href="/publish" className="button-light">Publish a resource <ArrowRight size={15}/></Link><Link href="/registry" className="text-action">Clear filters <ArrowRight size={15}/></Link></div></div>}
  </div>;
}
