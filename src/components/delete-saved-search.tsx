"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Trash2 } from "lucide-react";
import { getMarketplaceBrowserClient } from "@/lib/supabase/browser";

export function DeleteSavedSearch({ id, label }: { id: string; label: string }) {
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const router = useRouter();
  async function remove() {
    if (!window.confirm(`Remove saved search “${label}”?`) || busy) return;
    setBusy(true);
    setNotice("");
    try {
      const client = getMarketplaceBrowserClient();
      if (!client) throw new Error("Marketplace connection unavailable.");
      const { data: { user } } = await client.auth.getUser();
      if (!user) throw new Error("Sign in again to manage saved searches.");
      const { error } = await client.from("marketplace_saved_searches").delete().eq("id", id).eq("user_id", user.id);
      if (error) throw error;
      router.refresh();
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Saved search could not be removed.");
    } finally {
      setBusy(false);
    }
  }
  return <span className="saved-search-remove-wrap"><button className="saved-search-remove" type="button" onClick={() => void remove()} disabled={busy} aria-label={`Remove ${label}`} title="Remove saved search"><Trash2 size={15} /></button>{notice && <small role="status">{notice}</small>}</span>;
}
