"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowUpRight, Check, Pencil, Plus, Trash2, X } from "lucide-react";
import { getMarketplaceBrowserClient } from "@/lib/supabase/browser";
import { addPublishedResourcesToCollection, deleteOwnedCollection, removeResourceFromCollection, updateOwnedCollection } from "@/lib/collections";

type Collection = { id: string; owner_id: string; slug: string; title: string; description: string; visibility: "public" | "private" };
type ListingOption = { id: string; title: string; slug: string };

export function CollectionManager({ collection, initialListingIds, listings, itemsLoadError = false, listingsUnavailable = false }: { collection: Collection; initialListingIds: string[]; listings: ListingOption[]; itemsLoadError?: boolean; listingsUnavailable?: boolean }) {
  const [title, setTitle] = useState(collection.title);
  const [description, setDescription] = useState(collection.description);
  const [itemIds, setItemIds] = useState(initialListingIds);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [editing, setEditing] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [busyListingId, setBusyListingId] = useState("");
  const [status, setStatus] = useState<{ type: "success" | "error"; message: string } | null>(null);
  const router = useRouter();

  useEffect(() => {
    setTitle(collection.title);
    setDescription(collection.description);
  }, [collection.title, collection.description]);

  useEffect(() => setItemIds(initialListingIds), [initialListingIds]);

  const listingsById = useMemo(() => new Map(listings.map(listing => [listing.id, listing])), [listings]);
  const availableListings = listings.filter(listing => !itemIds.includes(listing.id));

  async function authorizedClient() {
    const client = getMarketplaceBrowserClient();
    if (!client) throw new Error("Marketplace connection is not configured.");
    const { data: { user }, error } = await client.auth.getUser();
    if (error) throw error;
    if (!user) throw new Error("Your session ended. Sign in again to manage collections.");
    if (user.id !== collection.owner_id) throw new Error("You can only manage your own collections.");
    return { client, user };
  }

  async function saveDetails(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const formData = new FormData(form);
    const nextTitle = String(formData.get("title") || "").trim();
    const nextDescription = String(formData.get("description") || "").trim();
    setBusy(true);
    setStatus(null);
    try {
      const { client, user } = await authorizedClient();
      await updateOwnedCollection(client, user.id, collection.id, { title: nextTitle, description: nextDescription });
      setTitle(nextTitle);
      setDescription(nextDescription);
      setEditing(false);
      setStatus({ type: "success", message: "Collection details saved." });
      router.refresh();
    } catch (error) {
      setStatus({ type: "error", message: error instanceof Error ? error.message : "Collection details could not be saved." });
    } finally {
      setBusy(false);
    }
  }

  async function addSelected(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    const requestedIds = formData.getAll("listing").map(String);
    if (!requestedIds.length) {
      setStatus({ type: "error", message: "Choose at least one published resource to add." });
      return;
    }
    setBusy(true);
    setStatus(null);
    try {
      const { client } = await authorizedClient();
      const added = await addPublishedResourcesToCollection(client, collection.id, requestedIds, itemIds, listings.map(listing => listing.id));
      if (!added) {
        setStatus({ type: "success", message: "Those resources are already in this collection." });
        return;
      }
      const newIds = [...new Set([...itemIds, ...requestedIds.filter(id => listingsById.has(id))])];
      setItemIds(newIds);
      setSelectedIds([]);
      setStatus({ type: "success", message: `${added} ${added === 1 ? "resource" : "resources"} added to the collection.` });
      router.refresh();
    } catch (error) {
      setStatus({ type: "error", message: error instanceof Error ? error.message : "Resources could not be added." });
    } finally {
      setBusy(false);
    }
  }

  async function removeItem(listingId: string) {
    setBusyListingId(listingId);
    setStatus(null);
    try {
      const { client } = await authorizedClient();
      await removeResourceFromCollection(client, collection.id, listingId);
      setItemIds(current => current.filter(id => id !== listingId));
      setStatus({ type: "success", message: "Resource removed from this collection. The marketplace listing was not changed." });
      router.refresh();
    } catch (error) {
      setStatus({ type: "error", message: error instanceof Error ? error.message : "Resource could not be removed." });
    } finally {
      setBusyListingId("");
    }
  }

  async function confirmDelete() {
    setBusy(true);
    setStatus(null);
    try {
      const { client, user } = await authorizedClient();
      await deleteOwnedCollection(client, user.id, collection.id);
      setDeleteOpen(false);
      router.push("/dashboard/collections");
      router.refresh();
    } catch (error) {
      setStatus({ type: "error", message: error instanceof Error ? error.message : "Collection could not be deleted." });
      setDeleteOpen(false);
    } finally {
      setBusy(false);
    }
  }

  return <article className="collection-manager">
    <header className="managed-collection-heading">
      <span className="collection-manager-count">{itemsLoadError ? "— resources" : `${itemIds.length} ${itemIds.length === 1 ? "resource" : "resources"}`}</span>
      <div className="collection-manager-actions">
        <button type="button" className="collection-text-button" onClick={() => { setEditing(value => !value); setStatus(null); }} aria-expanded={editing}>
          {editing ? <X size={14} /> : <Pencil size={14} />}{editing ? "Cancel edit" : "Edit details"}
        </button>
        <button type="button" className="collection-delete-button" onClick={() => setDeleteOpen(true)}><Trash2 size={14} /> Delete</button>
      </div>
    </header>

    {editing && <form className="collection-edit-form" onSubmit={saveDetails}>
      <label>Collection title<input name="title" required minLength={3} maxLength={100} value={title} onChange={event => setTitle(event.target.value)} /></label>
      <label>Description<textarea name="description" rows={4} maxLength={1200} value={description} onChange={event => setDescription(event.target.value)} /></label>
      <button type="submit" disabled={busy}>{busy ? "Saving…" : "Save collection details"}</button>
    </form>}

    <section className="collection-managed-items" aria-label="Resources in this collection">
      {itemsLoadError
        ? <p className="collection-manager-error" role="alert">Resources could not be loaded. Refresh before editing collection items.</p>
        : itemIds.length ? itemIds.map(id => {
        const listing = listingsById.get(id);
        return <div className="collection-managed-item" key={id}>
          {listing
            ? <Link href={`/listing/${listing.slug}`}><span>{listing.title}</span><small>Published resource <ArrowUpRight size={12} /></small></Link>
            : <div><span>Resource is no longer in the published picker</span><small>Remove it here without changing the original listing.</small></div>}
          <button type="button" className="collection-item-remove" onClick={() => removeItem(id)} disabled={busy || busyListingId === id} aria-label={`Remove ${listing?.title || "resource"} from collection`}>
            {busyListingId === id ? "Removing…" : "Remove"}
          </button>
        </div>;
      }) : <p className="collection-manager-empty">This collection has no resources yet.</p>}
    </section>

    <form className="collection-add-form" onSubmit={addSelected}>
      <span className="section-kicker">ADD PUBLISHED RESOURCES</span>
      {itemsLoadError || listingsUnavailable
        ? <p className="collection-manager-error" role="status">Published resource choices are unavailable. Refresh before adding items.</p>
        : availableListings.length
        ? <>
          <div className="collection-add-choices">{availableListings.map(listing => <label key={listing.id}>
            <input type="checkbox" name="listing" value={listing.id} checked={selectedIds.includes(listing.id)} onChange={event => setSelectedIds(current => event.target.checked ? [...current, listing.id] : current.filter(id => id !== listing.id))} />
            <span>{listing.title}</span><small>/{listing.slug}</small>
          </label>)}</div>
          <button type="submit" disabled={busy || selectedIds.length === 0 || itemsLoadError || listingsUnavailable}><Plus size={14} />{busy ? "Adding…" : `Add ${selectedIds.length || "selected"} ${selectedIds.length === 1 ? "resource" : "resources"}`}</button>
        </>
        : <p className="collection-manager-empty">There are no other published resources available to add.</p>}
    </form>

    {status && <p className={`collection-manager-status is-${status.type}`} role={status.type === "error" ? "alert" : "status"}>{status.type === "success" && <Check size={14} />}{status.message}</p>}

    {deleteOpen && <div className="collection-dialog-backdrop">
      <section className="collection-delete-dialog" role="alertdialog" aria-modal="true" aria-labelledby={`delete-title-${collection.id}`} aria-describedby={`delete-copy-${collection.id}`}>
        <span className="section-kicker">DELETE COLLECTION</span>
        <h2 id={`delete-title-${collection.id}`}>Remove “{collection.title}”?</h2>
        <p id={`delete-copy-${collection.id}`}>This removes the collection and its resource links. The original marketplace listings will remain unchanged.</p>
        <div><button type="button" onClick={() => setDeleteOpen(false)} disabled={busy}>Keep collection</button><button type="button" onClick={confirmDelete} disabled={busy}>{busy ? "Deleting…" : "Delete collection"}</button></div>
      </section>
    </div>}
  </article>;
}
