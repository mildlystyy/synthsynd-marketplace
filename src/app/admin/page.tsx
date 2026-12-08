import { buildPageMetadata } from "@/lib/seo";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowUpRight, ShieldCheck, Star } from "lucide-react";
import { FeaturedResourceToggle } from "@/components/featured-resource-toggle";
import { ModerationActions } from "@/components/moderation-actions";
import { getMarketplaceServerClient } from "@/lib/supabase/server";

export const metadata = buildPageMetadata({ title: "Marketplace moderation", description: "Private staff tools for reviewing marketplace submissions and reports.", path: "/admin", imageKind: "moderation", imageEyebrow: "STAFF WORKSPACE", noIndex: true });

export default async function AdminPage() {
  const client = await getMarketplaceServerClient();
  if (!client) return <div className="page-shell"><div className="registry-empty"><span className="section-kicker">MODERATION</span><h2>Dedicated marketplace connection required.</h2><p>This page uses the separate marketplace backend and does not connect to the existing Solana project.</p></div></div>;
  const { data: { user } } = await client.auth.getUser();
  if (!user) redirect("/sign-in?next=/admin");
  const { data: staff, error: staffError } = await client.rpc("marketplace_is_staff");
  if (staffError || !staff) return <div className="page-shell registry-empty"><span className="section-kicker">ACCESS CONTROL</span><h2>Moderator access required.</h2><p>Staff permissions are assigned by the platform owner and cannot be self-selected.</p><Link href="/dashboard" className="text-action">Return to your dashboard</Link></div>;

  const [listingsResult, reportsResult, adminResult] = await Promise.all([
    client.from("marketplace_listings").select("id,slug,title,summary,kind,owner_id,created_at,marketplace_profiles!marketplace_listings_owner_id_fkey(display_name,handle)").eq("status", "pending").order("created_at", { ascending: true }).limit(80),
    client.from("marketplace_reports").select("id,reason,status,created_at,listing_id,marketplace_listings(title,slug)").in("status", ["open", "reviewing"]).order("created_at", { ascending: true }).limit(80),
    client.rpc("marketplace_is_admin"),
  ]);
  const canCurate = Boolean(adminResult.data);
  const featuredResult = canCurate ? await client.from("marketplace_listings").select("id,slug,title,kind,is_featured,featured_at").eq("status", "published").order("published_at", { ascending: false }).limit(40) : null;

  return <div className="page-shell admin-page">
    <div className="page-topline"><span>COMMUNITY OPERATIONS / MODERATION</span><span><ShieldCheck size={13} /> STAFF-VERIFIED SESSION</span></div>
    <header className="directory-heading"><span className="section-kicker">Keep quality and trust in view</span><h1>Review the<br /><em>incoming work.</em></h1><p>Moderation actions are recorded with the authenticated staff identity.</p></header>

    {canCurate && <section className="admin-section featured-admin-section"><div className="section-heading"><div><span className="section-kicker"><Star size={13} /> EDITORIAL CURATION</span><h2>Featured resources</h2></div><span className="admin-count">Admin only</span></div>
      {featuredResult?.error ? <div className="registry-empty"><h2>Featured controls need the incremental migration.</h2><p>Review and apply the separate discovery migration manually before curating homepage resources.</p></div>
        : featuredResult?.data?.length ? featuredResult.data.map(item => <article className="featured-admin-row" key={item.id}><div><span className="section-kicker">{item.kind} · {item.is_featured ? "FEATURED" : "PUBLISHED"}</span><h3>{item.title}</h3><Link href={`/listing/${item.slug}`} className="text-action">Preview resource <ArrowUpRight size={14} /></Link></div><FeaturedResourceToggle listingId={item.id} initialFeatured={item.is_featured} /></article>)
          : <div className="registry-empty"><h2>No published resources to curate yet.</h2><p>Only approved public releases can be featured.</p></div>}
    </section>}

    <section className="admin-section"><div className="section-heading"><div><span className="section-kicker">PENDING RELEASES</span><h2>Submissions</h2></div><span className="admin-count">{listingsResult.data?.length ?? 0} waiting</span></div>
      {listingsResult.error ? <div className="registry-empty"><h2>Submissions could not be loaded.</h2><p>Check the marketplace database connection and try again.</p></div>
        : listingsResult.data?.length ? listingsResult.data.map(item => <article className="moderation-row" key={item.id}><div><span className="section-kicker">{item.kind} / {new Date(item.created_at).toLocaleDateString()}</span><h3>{item.title}</h3><p>{item.summary}</p><small>by {(item.marketplace_profiles as unknown as { display_name: string; handle: string } | null)?.display_name || "Creator"}</small><Link href={`/admin/preview/${item.id}`} className="text-action">Private preview <LinkArrow /></Link></div><ModerationActions id={item.id} /></article>)
          : <div className="registry-empty"><h2>Nothing is waiting for review.</h2><p>New submissions will appear here.</p></div>}
    </section>

    <section className="admin-section"><div className="section-heading"><div><span className="section-kicker">COMMUNITY REPORTS</span><h2>Reports</h2></div><span className="admin-count">{reportsResult.data?.length ?? 0} open</span></div>
      {reportsResult.error ? <div className="registry-empty"><h2>Reports could not be loaded.</h2><p>Check the marketplace database connection and try again.</p></div>
        : reportsResult.data?.length ? reportsResult.data.map(report => { const target = report.marketplace_listings?.[0]; return <article className="moderation-row" key={report.id}><div><span className="section-kicker">REPORT / {new Date(report.created_at).toLocaleDateString()}</span><h3>{target?.title || "Reported resource"}</h3><p>{report.reason}</p>{report.listing_id && target?.slug && <Link href={`/listing/${target.slug}`} className="text-action">View resource <LinkArrow /></Link>}</div><ModerationActions id={report.id} type="report" /></article>; })
          : <div className="registry-empty"><h2>No open community reports.</h2><p>New reports will be available to the moderation team here.</p></div>}
    </section>
  </div>;
}

function LinkArrow() { return <span aria-hidden="true">↗</span>; }
