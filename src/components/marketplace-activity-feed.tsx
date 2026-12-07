"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, Bookmark, Download, Radio } from "lucide-react";

type Entry = { id: string; event: "download" | "bookmark"; created_at: string; listing: { slug: string; title: string; kind: string } };
type FeedState = "loading" | "ready" | "unavailable";

function relativeTime(value: string) {
  const seconds = Math.max(0, Math.floor((Date.now() - new Date(value).getTime()) / 1000));
  if (seconds < 60) return "just now";
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ago`;
  return `${Math.floor(seconds / 86400)}d ago`;
}

export function MarketplaceActivityFeed() {
  const [items, setItems] = useState<Entry[]>([]);
  const [state, setState] = useState<FeedState>("loading");

  useEffect(() => {
    let active = true;
    let busy = false;
    async function refresh() {
      if (busy) return;
      busy = true;
      try {
        const response = await fetch("/api/activity", { cache: "no-store" });
        if (!response.ok) throw new Error("Feed unavailable");
        const body = await response.json() as { data?: Entry[] };
        if (active) { setItems(body.data ?? []); setState("ready"); }
      } catch {
        if (active) setState("unavailable");
      } finally { busy = false; }
    }
    void refresh();
    const interval = window.setInterval(() => void refresh(), 60_000);
    return () => { active = false; window.clearInterval(interval); };
  }, []);

  return <section className="section world-activity" aria-labelledby="world-activity-title">
    <div className="world-activity-heading"><div><span className="section-kicker"><Radio size={13} /> COMMUNITY PULSE</span><h2 id="world-activity-title">Work in motion.</h2><p>Recent public downloads and bookmarks. People’s identities stay private.</p></div><span className="activity-refresh-note">Refreshes every minute</span></div>
    {state === "loading" ? <p className="activity-empty">Checking for recent activity…</p>
      : state === "unavailable" ? <p className="activity-empty">The community feed will be available when marketplace activity is configured.</p>
      : items.length === 0 ? <p className="activity-empty">No public activity yet. The feed will grow with real community actions.</p>
      : <div className="world-activity-list">{items.map(item => <article className="world-activity-row" key={item.id}>
        <span className="activity-event-icon">{item.event === "download" ? <Download size={15} /> : <Bookmark size={15} />}</span>
        <span className="activity-event-copy"><span>{item.event === "download" ? "Free download" : "Bookmarked"}</span><Link href={`/listing/${item.listing.slug}`}>{item.listing.title}<ArrowUpRight size={12} /></Link></span>
        <span className="activity-kind">{item.listing.kind}</span><time dateTime={item.created_at}>{relativeTime(item.created_at)}</time>
      </article>)}</div>}
  </section>;
}
