"use client";

import { useState } from "react";
import { Star } from "lucide-react";

export function FeaturedResourceToggle({ listingId, initialFeatured }: { listingId: string; initialFeatured: boolean }) {
  const [featured, setFeatured] = useState(initialFeatured);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");

  async function toggle() {
    if (busy) return;
    setBusy(true);
    setNotice("");
    try {
      const response = await fetch("/api/admin/featured", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ listingId, isFeatured: !featured }),
      });
      const body = await response.json() as { error?: string; isFeatured?: boolean };
      if (!response.ok || typeof body.isFeatured !== "boolean") throw new Error(body.error || "Featured state could not be changed.");
      setFeatured(body.isFeatured);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Featured state could not be changed.");
    } finally { setBusy(false); }
  }

  return <div className="featured-toggle-wrap"><button type="button" className={`featured-toggle${featured ? " selected" : ""}`} onClick={toggle} disabled={busy} aria-pressed={featured}><Star size={14} fill={featured ? "currentColor" : "none"} />{busy ? "Saving…" : featured ? "Featured" : "Feature resource"}</button>{notice && <span role="status">{notice}</span>}</div>;
}
