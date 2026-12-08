import { buildPageMetadata } from "@/lib/seo";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowUpRight, UsersRound } from "lucide-react";
import { CreatorFollowButton } from "@/components/creator-follow-button";
import { DashboardNav } from "@/components/user-workspace";
import { getMarketplaceServerClient } from "@/lib/supabase/server";

export const metadata = buildPageMetadata({ title: "Creators you follow", description: "Manage the creator profiles you follow from your private account.", path: "/dashboard/following", imageKind: "workspace", imageEyebrow: "YOUR CREATOR NETWORK", noIndex: true });

export default async function FollowingPage() {
  const client = await getMarketplaceServerClient();
  if (!client) return <div className="page-shell registry-empty"><h2>Marketplace connection required.</h2></div>;
  const { data: { user } } = await client.auth.getUser();
  if (!user) redirect("/sign-in?next=/dashboard/following");
  const { data: relations, error } = await client.from("marketplace_creator_follows").select("followed_profile_id,created_at").eq("user_id", user.id).order("created_at", { ascending: false });
  const profileIds = (relations ?? []).map(item => item.followed_profile_id);
  const { data: profiles, error: profileError } = profileIds.length
    ? await client.from("marketplace_profiles").select("id,handle,display_name,bio,avatar_path").in("id", profileIds)
    : { data: [], error: null };
  const byId = new Map((profiles ?? []).map(person => [person.id, person]));
  const creators = (relations ?? []).flatMap(relation => { const creator = byId.get(relation.followed_profile_id); return creator ? [creator] : []; });

  return <main className="dashboard-page page-shell">
    <div className="page-topline"><span>CREATOR STUDIO / YOUR NETWORK</span><span>{error || profileError ? "FOLLOW DATA NOT CONFIGURED" : `${creators.length} FOLLOWED`}</span></div>
    <header className="subdashboard-heading"><span className="section-kicker">Keep up with people whose work you value</span><h1>Your creator<br /><em>signal.</em></h1></header>
    <DashboardNav active="following" />
    {error || profileError ? <div className="registry-empty"><span className="section-kicker">CREATOR NETWORK UNAVAILABLE</span><h2>Your creator list could not be loaded.</h2><p>Check the marketplace connection and try again. Your follows have not been changed.</p><Link href="/dashboard/following" className="text-action">Try again <ArrowUpRight size={15} /></Link></div>
      : creators.length ? <div className="creator-grid following-grid">{creators.map(person => <article className="creator-card following-card" key={person.id}><Link className="following-profile-link" href={`/creators/${person.handle}`}><span className="creator-avatar">{person.avatar_path ? <img src={person.avatar_path} alt="" /> : person.display_name.slice(0, 1).toUpperCase()}</span><div><h2>{person.display_name}<ArrowUpRight size={14} /></h2><span>@{person.handle}</span><p>{person.bio || "Independent creator in Synthsynd World."}</p></div></Link><CreatorFollowButton creatorId={person.id} handle={person.handle} initialFollowing /></article>)}</div>
        : <div className="registry-empty"><span className="empty-mark"><UsersRound size={20} /></span><h2>You have not followed any creators yet.</h2><p>Find someone whose releases are useful and keep their public work close.</p><Link href="/creators" className="text-action">Explore creators <ArrowUpRight size={15} /></Link></div>}
  </main>;
}
