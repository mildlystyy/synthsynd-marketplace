"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Check, UserRoundPlus } from "lucide-react";
import { getMarketplaceBrowserClient } from "@/lib/supabase/browser";

export function CreatorFollowButton({ creatorId, handle, initialFollowing, initialCount }: { creatorId: string; handle: string; initialFollowing: boolean; initialCount?: number }) {
  const [following, setFollowing] = useState(initialFollowing);
  const [count, setCount] = useState(initialCount);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const router = useRouter();

  async function toggleFollow() {
    if (busy) return;
    setBusy(true);
    setNotice("");
    try {
      const client = getMarketplaceBrowserClient();
      if (!client) throw new Error("Marketplace connection is not configured.");
      const { data: { user } } = await client.auth.getUser();
      if (!user) {
        router.push(`/sign-in?next=${encodeURIComponent(`/creators/${handle}`)}`);
        return;
      }
      if (user.id === creatorId) throw new Error("You cannot follow your own profile.");
      if (following) {
        const { error } = await client.from("marketplace_creator_follows").delete().eq("user_id", user.id).eq("followed_profile_id", creatorId);
        if (error) throw error;
        setFollowing(false);
        setCount(value => value === undefined ? undefined : Math.max(0, value - 1));
      } else {
        const { error } = await client.from("marketplace_creator_follows").insert({ user_id: user.id, followed_profile_id: creatorId });
        if (error) throw error;
        setFollowing(true);
        setCount(value => value === undefined ? undefined : value + 1);
      }
      router.refresh();
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "The follow action could not be completed.");
    } finally {
      setBusy(false);
    }
  }

  return <span className="creator-follow-wrap">
    <button type="button" className={`creator-follow-button${following ? " is-following" : ""}`} onClick={toggleFollow} disabled={busy} aria-pressed={following}>
      {following ? <Check size={14} /> : <UserRoundPlus size={14} />}{busy ? "Working…" : following ? "Following" : "Follow creator"}
    </button>
    {count !== undefined && <span className="creator-follow-count">{count} {count === 1 ? "follower" : "followers"}</span>}
    {notice && <span className="creator-follow-notice" role="status">{notice}</span>}
  </span>;
}
