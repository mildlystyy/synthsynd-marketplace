import type { Metadata } from "next";
import { buildPageMetadata } from "@/lib/seo";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft, ArrowRight, ArrowUpRight, Globe2 } from "lucide-react";
import { CreatorFollowButton } from "@/components/creator-follow-button";
import { ListingCard } from "@/components/listing-card";
import { getMarketplaceServerClient } from "@/lib/supabase/server";
import type { Listing } from "@/lib/types";

const pageSize = 12;

type CreatorReputation = {
  published_count: number;
  download_count: number;
  rating_count: number;
  rating_average: number | null;
};

async function load(handle: string, page: number) {
  const client = await getMarketplaceServerClient();
  if (!client) return { kind: "unconfigured" as const };

  const { data: person, error: profileError } = await client
    .from("marketplace_profiles")
    .select("id,handle,display_name,bio,avatar_path,website_url,github_url,created_at")
    .eq("handle", handle)
    .maybeSingle();
  if (profileError) return { kind: "error" as const };
  if (!person) return { kind: "missing" as const };

  const [itemsResult, followerResult, reputationResult, authResult] = await Promise.all([
    client.from("marketplace_listings_public")
      .select("id,slug,title,summary,kind,category,creator_name,creator_handle,creator_avatar_url,icon_url,rating_average,rating_count,download_count,updated_at,tags", { count: "exact" })
      .eq("creator_handle", handle)
      .order("published_at", { ascending: false })
      .range((page - 1) * pageSize, page * pageSize - 1),
    client.from("marketplace_creator_follow_counts_public")
      .select("follower_count")
      .eq("profile_id", person.id)
      .maybeSingle(),
    client.from("marketplace_creator_leaderboard_public")
      .select("published_count,download_count,rating_count,rating_average")
      .eq("handle", person.handle)
      .maybeSingle(),
    client.auth.getUser(),
  ]);

  const user = authResult.data.user;
  let following = false;
  let followStateError = Boolean(authResult.error);
  if (user && user.id !== person.id) {
    const { data: relation, error } = await client.from("marketplace_creator_follows")
      .select("followed_profile_id")
      .eq("user_id", user.id)
      .eq("followed_profile_id", person.id)
      .maybeSingle();
    following = Boolean(relation);
    followStateError = followStateError || Boolean(error);
  }

  return {
    kind: "ready" as const,
    person,
    items: (itemsResult.data ?? []) as Listing[],
    portfolioError: Boolean(itemsResult.error),
    portfolioCount: itemsResult.error ? null : itemsResult.count ?? 0,
    followerCount: followerResult.error ? null : Number(followerResult.data?.follower_count ?? 0),
    followStateError,
    followerCountError: Boolean(followerResult.error),
    following,
    viewerId: user?.id ?? null,
    reputation: (reputationResult.data as CreatorReputation | null) ?? null,
    reputationError: Boolean(reputationResult.error),
  };
}

export async function generateMetadata({
  params,
  searchParams,
}: {
  params: Promise<{ handle: string }>;
  searchParams: Promise<{ page?: string }>;
}): Promise<Metadata> {
  const [{ handle }, query] = await Promise.all([params, searchParams]);
  const client = await getMarketplaceServerClient();
  const path = "/creators/" + encodeURIComponent(handle);
  if (!client) {
    return buildPageMetadata({
      title: "Creator profile",
      description: "Explore public creator profiles and shared marketplace resources.",
      path,
      imageKind: "creator",
      noIndex: true,
    });
  }
  const { data } = await client
    .from("marketplace_profiles")
    .select("display_name,handle,bio")
    .eq("handle", handle)
    .maybeSingle();
  if (!data) {
    return buildPageMetadata({
      title: "Creator profile",
      description: "This public creator profile is unavailable.",
      path,
      imageKind: "creator",
      noIndex: true,
    });
  }
  const creatorName = data.display_name || data.handle || "Creator";
  const bio = typeof data.bio === "string" ? data.bio.replace(/\s+/g, " ").trim() : "";
  const pageNumber = Math.max(1, Number.parseInt(query.page ?? "1", 10) || 1);
  return buildPageMetadata({
    title: creatorName,
    description: bio || "Browse public releases and community contributions from " + creatorName + ".",
    path,
    imageKind: "creator",
    imageEyebrow: "CREATOR PROFILE / " + (data.handle || handle),
    noIndex: pageNumber > 1,
  });
}
export default async function CreatorPage({
  params,
  searchParams,
}: {
  params: Promise<{ handle: string }>;
  searchParams: Promise<{ page?: string }>;
}) {
  const [{ handle }, query] = await Promise.all([params, searchParams]);
  const requestedPage = Math.max(1, Math.min(Number.parseInt(query.page ?? "1", 10) || 1, 10000));
  const profile = await load(handle, requestedPage);
  if (profile.kind === "missing") notFound();
  if (profile.kind === "unconfigured" || profile.kind === "error") {
    return <main className="page-shell creator-profile-page"><div className="page-topline"><span>CREATOR INDEX</span><span>PROFILE STATUS</span></div><div className="registry-empty"><span className="section-kicker">PROFILE UNAVAILABLE</span><h2>Creator details could not be loaded.</h2><p>Check the marketplace connection and try again. No sample profile information is shown.</p><Link href="/creators" className="text-action"><ArrowLeft size={14} /> Return to creators</Link></div></main>;
  }

  const { person, items, portfolioCount, portfolioError } = profile;
  const pageCount = Math.max(1, Math.ceil((portfolioCount ?? 0) / pageSize));
  if (!portfolioError && requestedPage > pageCount) {
    redirect(requestedPage === 1 ? `/creators/${person.handle}` : `/creators/${person.handle}?page=${pageCount}`);
  }
  const pageHref = (page: number) => page === 1 ? `/creators/${person.handle}` : `/creators/${person.handle}?page=${page}`;
  const reputation = profile.reputation;

  return <main className="page-shell creator-profile-page">
    <div className="page-topline"><span>CREATOR INDEX / @{person.handle}</span><span>MEMBER SINCE {new Date(person.created_at).getFullYear()}</span></div>
    <section className="profile-hero">
      <span className="profile-avatar">{person.avatar_path ? <img src={person.avatar_path} alt={`${person.display_name} profile`} /> : person.display_name.slice(0, 1).toUpperCase()}</span>
      <div><span className="section-kicker">INDEPENDENT CREATOR</span><h1>{person.display_name}</h1><span className="profile-handle">@{person.handle}</span><p>{person.bio || "A member of the Synthsynd World community."}</p>
        <div className="profile-links" style={{ flexWrap: "wrap", minWidth: 0 }}>
          {person.website_url && <a href={person.website_url} target="_blank" rel="noreferrer"><Globe2 size={14} /> Website <ArrowUpRight size={12} /></a>}
          {person.github_url && <a href={person.github_url} target="_blank" rel="noreferrer">GitHub <ArrowUpRight size={12} /></a>}
          {profile.followStateError
            ? <span className="creator-follow-count" role="status">Follow controls are temporarily unavailable.</span>
            : profile.viewerId === person.id
              ? <span className="creator-follow-count">{profile.followerCount === null ? "Follower total unavailable" : profile.followerCount + (profile.followerCount === 1 ? " follower" : " followers")} · Your profile</span>
              : <CreatorFollowButton creatorId={person.id} handle={person.handle} initialFollowing={profile.following} initialCount={profile.followerCount ?? undefined} />}
          {profile.followerCountError && !profile.followStateError && <span className="creator-follow-count" role="status">Follower total temporarily unavailable.</span>}
        </div>
      </div>
      <div className="profile-release-count"><b>{portfolioCount === null ? "—" : portfolioCount.toString().padStart(2, "0")}</b><span>PUBLIC RELEASES</span></div>
    </section>

    <section className="detail-facts" aria-label="Creator activity and reputation">
      {profile.reputationError
        ? <div style={{ gridColumn: "1 / -1", maxWidth: 600 }}><span className="section-kicker">ACTIVITY INSIGHTS UNAVAILABLE</span><p className="muted-copy">Creator reputation data is not available from the marketplace right now.</p></div>
        : reputation
          ? <>
            <div><span>PUBLISHED RESOURCES</span><b>{reputation.published_count}</b></div>
            <div><span>FREE DOWNLOADS</span><b>{reputation.download_count.toLocaleString()}</b></div>
            <div><span>COMMUNITY RATINGS</span><b>{reputation.rating_count}</b></div>
            <div><span>AVERAGE RATING</span><b>{reputation.rating_average === null ? "No ratings yet" : `${reputation.rating_average.toFixed(1)} / 5`}</b></div>
          </>
          : portfolioCount === 0
            ? <div style={{ gridColumn: "1 / -1", maxWidth: 600 }}><span className="section-kicker">REPUTATION IS EARNED THROUGH REAL ACTIVITY</span><p className="muted-copy">Published work, free downloads and community ratings will appear here as they happen.</p></div>
            : <div style={{ gridColumn: "1 / -1", maxWidth: 600 }}><span className="section-kicker">ACTIVITY INSIGHTS UNAVAILABLE</span><p className="muted-copy">There is published work, but its reputation summary could not be loaded.</p></div>}
    </section>

    <section className="profile-releases">
      <div className="section-heading"><div><span className="section-kicker">PUBLISHED WORK</span><h2>Releases by {person.display_name.split(" ")[0]}</h2></div><Link href="/registry" className="text-action">Explore registry <ArrowUpRight size={15} /></Link></div>
      {portfolioError
        ? <div className="registry-empty"><span className="section-kicker">PORTFOLIO UNAVAILABLE</span><h2>Published releases could not be loaded.</h2><p>Try again shortly. The profile will not present a failed query as an empty portfolio.</p></div>
        : items.length
          ? <>
            <div className="listing-grid">{items.map((item, index) => <ListingCard item={item} index={index} key={item.id} />)}</div>
            {pageCount > 1 && <nav className="directory-pagination" aria-label="Creator portfolio pages" style={{ marginTop: 16 }}><span>PAGE {requestedPage} OF {pageCount} · {portfolioCount} RELEASES</span><div>{requestedPage > 1 && <Link href={pageHref(requestedPage - 1)}><ArrowLeft size={14} /> Previous</Link>}{requestedPage < pageCount && <Link href={pageHref(requestedPage + 1)}>Next <ArrowRight size={14} /></Link>}</div></nav>}
          </>
          : <div className="registry-empty"><span className="section-kicker">NO PUBLISHED WORK YET</span><h2>This creator has not published a release yet.</h2><p>Only approved public resources appear in creator portfolios.</p></div>}
    </section>
  </main>;
}
