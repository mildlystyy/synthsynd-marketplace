import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createHash } from "node:crypto";

export type ListingMediaForPromotion = {
  id: string;
  listing_id: string;
  bucket_id: "agent-media" | "agent-media-staging";
  object_path: string;
  alt_text: string;
  sort_order: number;
};

export type ListingMediaPromotion = { id: string; object_path: string };
type PendingListing = { id: string; owner_id: string };

const extensionByMime: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
  "image/avif": "avif",
};

function assertOwnedObjectPath(path: string, ownerId: string, listingId: string) {
  const prefix = `${ownerId}/${listingId}/`;
  if (
    !path.startsWith(prefix) ||
    path.includes("\\") ||
    path.split("/").some((part) => !part || part === "." || part === "..")
  ) {
    throw new Error("Listing media ownership could not be verified.");
  }
}
async function digest(blob: Blob) {
  return createHash("sha256").update(Buffer.from(await blob.arrayBuffer())).digest("hex");
}

async function removeUnpublishedCopy(client: SupabaseClient, path: string) {
  try { await client.storage.from("agent-media").remove([path]); }
  catch { /* The database remains pending and the staging source is preserved. */ }
}

function publicDestination(media: ListingMediaForPromotion, listing: PendingListing, mime: string) {
  const extension = extensionByMime[mime.toLowerCase()];
  if (!extension) throw new Error("The staged cover uses an unsupported image type.");
  return `${listing.owner_id}/${listing.id}/${media.id}.${extension}`;
}

/**
 * Promote a pending listing's cover media using the server-only Supabase admin
 * client. The stable destination path makes retries overwrite the same object.
 * The caller must perform and confirm the pending -> published transition only
 * after this function resolves.
 */
export async function promotePendingListingMedia(
  client: SupabaseClient,
  listing: PendingListing,
  mediaRows: ListingMediaForPromotion[],
): Promise<{ iconPath: string | null; media: ListingMediaPromotion[]; stagingPaths: string[]; newlyPromotedPaths: string[] }> {
  const ordered = [...mediaRows].sort((a, b) => a.sort_order - b.sort_order || a.id.localeCompare(b.id));
  const publicMedia: ListingMediaPromotion[] = [];
  const stagingPaths: string[] = [];
  const newlyPromotedPaths: string[] = [];

  for (const media of ordered) {
    if (media.listing_id !== listing.id) throw new Error("Media is attached to a different listing.");
    assertOwnedObjectPath(media.object_path, listing.owner_id, listing.id);

    if (media.bucket_id === "agent-media") {
      const { data, error } = await client.storage.from("agent-media").download(media.object_path);
      if (error || !data) throw new Error("An existing approved cover could not be verified.");
      publicMedia.push({ id: media.id, object_path: media.object_path });
      continue;
    }

    const { data: staged, error: downloadError } = await client.storage
      .from("agent-media-staging")
      .download(media.object_path);
    if (downloadError || !staged) throw new Error("The private staged cover could not be read.");
    const mime = staged.type.toLowerCase();
    const destination = publicDestination(media, listing, mime);
    const sourceDigest = await digest(staged);

    const { error: uploadError } = await client.storage.from("agent-media").upload(destination, staged, {
      contentType: mime,
      cacheControl: "31536000",
      upsert: true,
    });
    if (uploadError) {
      await removeUnpublishedCopy(client, destination);
      throw new Error("The cover could not be promoted to public media.");
    }

    const { data: promoted, error: verifyError } = await client.storage.from("agent-media").download(destination);
    if (verifyError || !promoted || await digest(promoted) !== sourceDigest) {
      await removeUnpublishedCopy(client, destination);
      throw new Error("The promoted cover could not be verified; the listing remains pending.");
    }

    publicMedia.push({ id: media.id, object_path: destination });
    stagingPaths.push(media.object_path);
    newlyPromotedPaths.push(destination);
  }

  if (!publicMedia.length) return { iconPath: null, media: publicMedia, stagingPaths, newlyPromotedPaths };
  const { data } = client.storage.from("agent-media").getPublicUrl(publicMedia[0].object_path);
  return { iconPath: data.publicUrl, media: publicMedia, stagingPaths, newlyPromotedPaths };
}
