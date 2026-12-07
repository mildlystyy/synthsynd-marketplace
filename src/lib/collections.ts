import type { SupabaseClient } from "@supabase/supabase-js";

export type CollectionDetails = { title: string; description: string };

export async function updateOwnedCollection(client: SupabaseClient, ownerId: string, collectionId: string, details: CollectionDetails) {
  const title = details.title.trim();
  const description = details.description.trim();
  if (title.length < 3 || title.length > 100) throw new Error("Collection titles must be between 3 and 100 characters.");
  if (description.length > 1200) throw new Error("Collection descriptions must be 1,200 characters or fewer.");
  const { data, error } = await client.from("marketplace_collections")
    .update({ title, description, updated_at: new Date().toISOString() })
    .eq("id", collectionId).eq("owner_id", ownerId).select("id").maybeSingle();
  if (error) throw error;
  if (!data) throw new Error("Collection was not found or you do not have permission to edit it.");
}

export async function deleteOwnedCollection(client: SupabaseClient, ownerId: string, collectionId: string) {
  const { data, error } = await client.from("marketplace_collections").delete()
    .eq("id", collectionId).eq("owner_id", ownerId).select("id").maybeSingle();
  if (error) throw error;
  if (!data) throw new Error("Collection was not found or you do not have permission to delete it.");
}

export async function addPublishedResourcesToCollection(
  client: SupabaseClient,
  collectionId: string,
  requestedListingIds: string[],
  existingListingIds: string[],
  allowedPublishedListingIds: string[],
) {
  const existing = new Set(existingListingIds);
  const allowed = new Set(allowedPublishedListingIds);
  const uniqueNewIds = [...new Set(requestedListingIds)].filter(id => allowed.has(id) && !existing.has(id));
  if (!uniqueNewIds.length) return 0;
  const { data, error } = await client.from("marketplace_collection_items")
    .upsert(uniqueNewIds.map((listing_id, index) => ({ collection_id: collectionId, listing_id, sort_order: existingListingIds.length + index })), {
      onConflict: "collection_id,listing_id",
      ignoreDuplicates: true,
    })
    .select("listing_id");
  if (error) throw error;
  return data?.length ?? 0;
}

export async function removeResourceFromCollection(client: SupabaseClient, collectionId: string, listingId: string) {
  const { data, error } = await client.from("marketplace_collection_items").delete()
    .eq("collection_id", collectionId).eq("listing_id", listingId).select("listing_id").maybeSingle();
  if (error) throw error;
  if (!data) throw new Error("This resource is not in the collection or you do not have permission to remove it.");
}
