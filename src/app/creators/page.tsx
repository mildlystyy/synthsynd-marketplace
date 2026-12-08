import { buildPageMetadata } from "@/lib/seo";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft, ArrowRight, ArrowUpRight, Search, UsersRound } from "lucide-react";
import { getMarketplaceServerClient } from "@/lib/supabase/server";

export const metadata = buildPageMetadata({ title: "Creator directory", description: "Meet the people behind Synthsynd World releases and discover practical work shared by independent makers.", path: "/creators", imageKind: "creator", imageEyebrow: "PEOPLE BEHIND THE RELEASES", noIndex: false });
const pageSize = 24;

export default async function CreatorsPage({ searchParams }: { searchParams: Promise<{ q?: string; page?: string }> }) {
  const params = await searchParams;
  const q = typeof params.q === "string" ? params.q.replace(/[^\p{L}\p{N}_ -]/gu, " ").replace(/\s+/g, " ").trim().slice(0, 80) : "";
  const requestedPage = Math.max(1, Math.min(Number.parseInt(params.page ?? "1", 10) || 1, 10000));
  const client = await getMarketplaceServerClient();
  let query = client?.from("marketplace_profiles").select("handle,display_name,bio,avatar_path,created_at", { count: "exact" }).order("created_at", { ascending: false });
  if (query && q) query = query.or(`display_name.ilike.%${q}%,handle.ilike.%${q}%,bio.ilike.%${q}%`);
  const { data, error, count } = query ? await query.range((requestedPage - 1) * pageSize, requestedPage * pageSize - 1) : { data: null, error: null, count: null };
  const total = count ?? 0;
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  if (count !== null && count !== undefined && requestedPage > pageCount) {
    const search = new URLSearchParams({ page: String(pageCount) });
    if (q) search.set("q", q);
    redirect(`/creators?${search.toString()}`);
  }
  const creators = data ?? [];
  const pageHref = (page: number) => {
    const search = new URLSearchParams({ page: String(page) });
    if (q) search.set("q", q);
    return `/creators?${search.toString()}`;
  };

  return <div className="page-shell directory-page">
    <div className="page-topline"><span>PEOPLE / THE CREATOR INDEX</span><span>INDEPENDENT WORK, SHARED OPENLY</span></div>
    <header className="directory-heading"><span className="section-kicker">The people behind the releases</span><h1>Meet the<br /><em>makers.</em></h1><p>Find developers sharing practical agents, tools and workflows across the Synthsynd World community.</p></header>
    <div className="creator-directory-toolbar"><form action="/creators" className="creator-search"><Search size={17} /><input name="q" defaultValue={q} maxLength={80} placeholder="Search creators, handles or specialties" aria-label="Search creators" /><button type="submit">Search</button></form><span>{!client || error || count === null ? "Creator total unavailable" : `${total} ${total === 1 ? "creator" : "creators"}${q ? ` matching “${q}”` : " in the directory"}`}</span></div>
    {!client || error ? <div className="registry-empty"><span className="section-kicker">DIRECTORY UNAVAILABLE</span><h2>Creator profiles could not be loaded.</h2><p>Check the marketplace backend and retry. The directory does not display sample profiles as real members.</p></div>
      : creators.length ? <><div className="creator-grid">{creators.map(person => <Link className="creator-card" key={person.handle} href={`/creators/${person.handle}`}><span className="creator-avatar">{person.avatar_path ? <img src={person.avatar_path} alt="" /> : person.display_name.slice(0, 1).toUpperCase()}</span><div><h2>{person.display_name}<ArrowUpRight size={14} /></h2><span>@{person.handle}</span><p>{person.bio || "Independent creator in Synthsynd World."}</p></div></Link>)}</div>
        <nav className="directory-pagination" aria-label="Creator directory pages"><span>PAGE {requestedPage} OF {pageCount}</span><div>{requestedPage > 1 && <Link href={pageHref(requestedPage - 1)}><ArrowLeft size={14} /> Previous</Link>}{requestedPage < pageCount && <Link href={pageHref(requestedPage + 1)}>Next <ArrowRight size={14} /></Link>}</div></nav></>
      : <div className="registry-empty"><span className="empty-mark"><UsersRound size={20} /></span><h2>{q ? "No creators match that search." : "The creator index is waiting for its first profile."}</h2><p>{q ? "Try a different name, handle or specialty." : "Profiles appear when people join. No seeded or fictional creators are shown."}</p>{q ? <Link href="/creators" className="text-action">Clear search <ArrowUpRight size={15} /></Link> : <Link href="/sign-up" className="text-action">Create your profile <ArrowUpRight size={15} /></Link>}</div>}
  </div>;
}
