import { buildPageMetadata } from "@/lib/seo";
import Link from "next/link";
import { ArrowUpRight, Award, Download, Flame, Star } from "lucide-react";
import { getMarketplaceServerClient } from "@/lib/supabase/server";

export const metadata = buildPageMetadata({ title: "Community rankings", description: "Explore marketplace rankings based on published work and recorded community activity.", path: "/leaderboard", imageKind: "leaderboard", imageEyebrow: "COMMUNITY RANKINGS", noIndex: false });
type Mode = "resources" | "creators";
type Sort = "trending" | "popular" | "rated" | "recent";

export default async function LeaderboardPage({ searchParams }: { searchParams: Promise<{ mode?: string; sort?: string }> }) {
  const params = await searchParams;
  const mode: Mode = params.mode === "creators" ? "creators" : "resources";
  const allowedSorts: Sort[] = ["trending", "popular", "rated", "recent"];
  const sort: Sort = allowedSorts.includes(params.sort as Sort) ? params.sort as Sort : "trending";
  const client = await getMarketplaceServerClient();
  const result = !client ? null : mode === "creators"
    ? await client.from("marketplace_creator_leaderboard_public").select("handle,display_name,avatar_url,published_count,download_count,rating_count,rating_average,trend_score,first_published_at").order(sort === "popular" ? "download_count" : sort === "rated" ? "rating_average" : sort === "recent" ? "first_published_at" : "trend_score", { ascending: sort === "recent", nullsFirst: false }).limit(50)
    : await (() => {
      let query = client.from("marketplace_listings_public").select("id,slug,title,kind,category,creator_name,creator_handle,rating_average,rating_count,download_count,published_at,trend_score");
      query = sort === "popular" ? query.order("download_count", { ascending: false })
        : sort === "rated" ? query.order("rating_average", { ascending: false, nullsFirst: false })
        : sort === "recent" ? query.order("published_at", { ascending: false })
        : query.order("trend_score", { ascending: false });
      return query.limit(50);
    })();
  const records = result?.data ?? [];
  const error = result?.error;
  const unavailable = !client || Boolean(error);
  const href = (nextMode: Mode, nextSort: Sort = sort) => `/leaderboard?mode=${nextMode}&sort=${nextSort}`;
  const sortLabel: Record<Sort, string> = { trending: "30-day momentum", popular: "Downloads", rated: "Ratings", recent: mode === "creators" ? "First release" : "Latest releases" };

  return <main className="page-shell leaderboard-page">
    <div className="page-topline"><span>COMMUNITY SIGNAL / OPEN RANKINGS</span><span>RANKED FROM REAL PUBLISHED ACTIVITY</span></div>
    <header className="leaderboard-intro">
      <div><span className="section-kicker">A living index of useful work</span><h1>What the world<br /><em>is building.</em></h1></div>
      <p>Explore resources and creators through public releases, downloads, ratings and recent marketplace activity. The 30-day momentum score weights each recorded view as 1, bookmark as 2 and download as 4. Rankings come from real data; new communities begin with an honest blank slate.</p>
    </header>
    <nav className="leaderboard-mode" aria-label="Ranking type">
      <Link className={mode === "resources" ? "active" : ""} href={href("resources")}><Award size={16} /> Resources</Link>
      <Link className={mode === "creators" ? "active" : ""} href={href("creators")}><Star size={15} /> Creators</Link>
      <div className="leaderboard-sort" aria-label="Rank by">
        {allowedSorts.map(option => <Link key={option} className={sort === option ? "active" : ""} href={href(mode, option)}>{option === "trending" ? <Flame size={13} /> : option === "popular" ? <Download size={13} /> : null}{sortLabel[option]}</Link>)}
      </div>
    </nav>
    {unavailable ? <section className="leaderboard-empty"><span className="section-kicker">RANKINGS UNAVAILABLE</span><h2>The community index could not be loaded.</h2><p>Check the marketplace connection and apply the approved local migration through your Supabase workflow. No placeholder results are shown.</p></section>
      : records.length === 0 ? <section className="leaderboard-empty"><span className="section-kicker">NO RANKED RELEASES YET</span><h2>The first chapter is still being written.</h2><p>Published resources and creator rankings appear here as real releases and activity arrive.</p><Link href="/registry" className="text-action">Explore the registry <ArrowUpRight size={14} /></Link></section>
      : mode === "creators" ? <section className="leaderboard-rows" aria-label="Top creators">{records.map((entry, index) => {
        const creator = entry as { handle: string; display_name: string; avatar_url: string | null; published_count: number; download_count: number; rating_count: number; rating_average: number | null; trend_score: number; first_published_at: string };
        const metric = sort === "popular" ? `${creator.download_count} downloads` : sort === "rated" ? `${creator.rating_average ?? "—"} · ${creator.rating_count} ratings` : sort === "recent" ? `First release · ${new Date(creator.first_published_at).toLocaleDateString()}` : `${creator.trend_score} signal`;
        return <Link href={`/creators/${creator.handle}`} className="leaderboard-row creator-rank-row" key={creator.handle}><span className="rank-number">{String(index + 1).padStart(2, "0")}</span><span className="rank-avatar">{creator.avatar_url ? <img src={creator.avatar_url} alt="" /> : creator.display_name.slice(0, 1).toUpperCase()}</span><span className="rank-title"><b>{creator.display_name}</b><small>@{creator.handle} · {creator.published_count} published</small></span><span className="rank-metric">{metric}</span><ArrowUpRight size={15} /></Link>;
      })}</section>
      : <section className="leaderboard-rows" aria-label="Top resources">{records.map((entry, index) => {
        const resource = entry as { id: string; slug: string; title: string; kind: string; category: string | null; creator_name: string; creator_handle: string; rating_average: number | null; rating_count: number; download_count: number; trend_score: number };
        const metric = sort === "popular" ? `${resource.download_count} downloads` : sort === "rated" ? `${resource.rating_average ?? "—"} · ${resource.rating_count} ratings` : `${resource.trend_score} signal`;
        return <Link href={`/listing/${resource.slug}`} className="leaderboard-row resource-rank-row" key={resource.id}><span className="rank-number">{String(index + 1).padStart(2, "0")}</span><span className="rank-title"><small>{resource.kind}{resource.category ? ` / ${resource.category}` : ""}</small><b>{resource.title}</b></span><span className="rank-by">by <span>{resource.creator_name}</span></span><span className="rank-metric">{metric}</span><ArrowUpRight size={15} /></Link>;
      })}</section>}
  </main>;
}
