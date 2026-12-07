import type { SupabaseClient } from "@supabase/supabase-js";

export async function isListingBookmarked(client: SupabaseClient, userId: string, listingId: string) {
  const { data, error } = await client
    .from("marketplace_bookmarks")
    .select("listing_id")
    .eq("user_id", userId)
    .eq("listing_id", listingId)
    .maybeSingle();
  if (error) throw error;
  return Boolean(data);
}

export async function toggleListingBookmark(client: SupabaseClient, userId: string, listingId: string) {
  const currentlySaved = await isListingBookmarked(client, userId, listingId);
  if (currentlySaved) {
    const { error } = await client
      .from("marketplace_bookmarks")
      .delete()
      .eq("user_id", userId)
      .eq("listing_id", listingId);
    if (error) throw error;
    return false;
  }

  const { error } = await client
    .from("marketplace_bookmarks")
    .insert({ user_id: userId, listing_id: listingId });
  if (error) throw error;
  return true;
}

export function getBookmarkErrorMessage(error: unknown) {
  if (error && typeof error === "object") {
    const value = error as { code?: unknown; message?: unknown };
    const code = typeof value.code === "string" ? value.code : "";
    const message = typeof value.message === "string" ? value.message : "";
    if (code === "42501") return "Your session is not allowed to change this bookmark. Sign in again or ask the marketplace administrator to verify bookmark access.";
    if (code === "23503") return "Your marketplace profile or this listing is missing from the bookmark relationship. Contact the marketplace administrator.";
    if (code === "23505") return "This bookmark already exists. Refresh the page and try again.";
    if (message) return `Bookmark could not be updated: ${message}${code ? ` (${code})` : ""}`;
  }
  if (error instanceof Error && error.message) return `Bookmark could not be updated: ${error.message}`;
  return "Bookmark could not be updated. Check your connection and try again.";
}
