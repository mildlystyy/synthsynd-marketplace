"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { getMarketplaceBrowserClient } from "@/lib/supabase/browser";

type ListingOption = { id: string; title: string; slug: string };

export function CollectionCreator({ listings }: { listings: ListingOption[] }) {
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const router = useRouter();

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formElement = event.currentTarget;
    setBusy(true);
    setNotice("");
    try {
      const client = getMarketplaceBrowserClient();
      if (!client) throw new Error("Marketplace connection unavailable.");
      const { data: { user } } = await client.auth.getUser();
      if (!user) throw new Error("Sign in again to create a collection.");

      const form = new FormData(formElement);
      const title = String(form.get("title") || "").trim();
      const base = title.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 65);
      const slug = `${base}-${crypto.randomUUID().slice(0, 6)}`;
      const { data: collection, error } = await client.from("marketplace_collections").insert({
        owner_id: user.id,
        slug,
        title,
        description: String(form.get("description") || "").trim(),
        visibility: "public",
      }).select("id,slug").single();
      if (error || !collection) throw error || new Error("Collection could not be created.");

      const ids = form.getAll("listing").map(String).filter((id) => listings.some((item) => item.id === id));
      if (ids.length) {
        const { error: itemError } = await client.from("marketplace_collection_items").insert(
          ids.map((listing_id, sort_order) => ({ collection_id: collection.id, listing_id, sort_order })),
        );
        if (itemError) {
          setNotice(`Collection created, but resources could not be added: ${itemError.message}`);
          router.refresh();
          return;
        }
      }
      setNotice("Collection created.");
      formElement.reset();
      router.refresh();
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Collection could not be created.");
    } finally {
      setBusy(false);
    }
  }

  return <form className="collection-create-form" onSubmit={submit}>
    <label>Collection title<input name="title" required minLength={3} maxLength={100} placeholder="A clear name for this path" /></label>
    <label>What brings these resources together?<textarea name="description" rows={3} maxLength={1200} placeholder="Context that helps another person use this collection" /></label>
    <fieldset><legend>Include published resources</legend><div>{listings.length ? listings.map((item) => <label className="collection-choice" key={item.id}><input type="checkbox" name="listing" value={item.id} /><span>{item.title}</span><small>/{item.slug}</small></label>) : <p className="muted-copy">Publish resources to add them to a collection.</p>}</div></fieldset>
    <button disabled={busy}>{busy ? "Creating…" : "Create public collection"}</button>
    {notice && <p role="status" className="form-message">{notice}</p>}
  </form>;
}
