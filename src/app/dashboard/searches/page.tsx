import { buildPageMetadata } from "@/lib/seo";
import { redirect } from "next/navigation";
import Link from "next/link";
import { ArrowUpRight, Search } from "lucide-react";
import { DeleteSavedSearch } from "@/components/delete-saved-search";
import { DashboardNav } from "@/components/user-workspace";
import { getMarketplaceServerClient } from "@/lib/supabase/server";

export const metadata = buildPageMetadata({ title: "Saved searches", description: "Manage search queries saved to your private Synthsynd World account.", path: "/dashboard/searches", imageKind: "workspace", imageEyebrow: "YOUR SEARCHES", noIndex: true });

export default async function SavedSearchesPage() {
  const client = await getMarketplaceServerClient();
  if (!client) return <div className="page-shell registry-empty"><h2>Marketplace connection required.</h2></div>;
  const { data: { user } } = await client.auth.getUser();
  if (!user) redirect("/sign-in?next=/dashboard/searches");
  const { data } = await client.from("marketplace_saved_searches").select("id,label,filters,created_at").eq("user_id", user.id).order("created_at", { ascending: false });

  return <div className="dashboard-page page-shell">
    <div className="page-topline"><span>CREATOR STUDIO / SEARCHES</span><span>{data?.length ?? 0} SAVED</span></div>
    <header className="subdashboard-heading"><span className="section-kicker">Return to useful trails</span><h1>Searches worth<br /><em>keeping close.</em></h1></header>
    <DashboardNav active="searches" />
    {data?.length ? <div className="saved-search-list">{data.map((search) => {
      const filters = search.filters as Record<string, string>;
      const params = new URLSearchParams(Object.entries(filters).filter(([, value]) => Boolean(value)));
      return <div key={search.id} className="saved-search-entry"><Search size={16} /><Link href={`/registry?${params.toString()}`} className="saved-search-link"><b>{search.label}</b><small>{Object.entries(filters).filter(([, value]) => Boolean(value)).map(([key, value]) => `${key}: ${value}`).join(" · ") || "All published resources"}</small></Link><Link href={`/registry?${params.toString()}`} className="saved-search-open" aria-label={`Open ${search.label}`}><ArrowUpRight size={15} /></Link><DeleteSavedSearch id={search.id} label={search.label} /></div>;
    })}</div> : <div className="registry-empty"><h2>No saved searches yet.</h2><p>Search and filter the registry, then choose Save search.</p><Link href="/registry" className="text-action">Open registry <ArrowUpRight size={15} /></Link></div>}
  </div>;
}
