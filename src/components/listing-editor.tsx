"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { getMarketplaceBrowserClient } from "@/lib/supabase/browser";
import { isValidSemver, SEMVER_PATTERN } from "@/lib/semver";

type EditorItem = { id: string; title: string; summary: string; description_md: string; status: string; current_version: string | null; repository_url: string | null; license: string | null; hasStagedCover?: boolean };
const MAX_PACKAGE_BYTES = 100 * 1024 * 1024;

export function ListingEditor({ item }: { item: EditorItem }) {
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [cleanupBusy, setCleanupBusy] = useState(false);
  const [cleanupNotice, setCleanupNotice] = useState("");
  const router = useRouter();

  async function discardStagedCover() {
    if (!window.confirm("Remove the private staged cover for this release? The listing and package will remain unchanged.")) return;
    setCleanupBusy(true);
    setCleanupNotice("");
    try {
      const response = await fetch(`/api/listings/${encodeURIComponent(item.id)}/media`, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: "{}",
      });
      const result = await response.json() as { error?: string; removed?: number };
      if (!response.ok) throw new Error(result.error || "The staged cover could not be removed.");
      setCleanupNotice(result.removed ? "Private staged cover removed." : "No staged cover was attached.");
      router.refresh();
    } catch (error) {
      setCleanupNotice(error instanceof Error ? error.message : "The staged cover could not be removed.");
    } finally {
      setCleanupBusy(false);
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formElement = event.currentTarget;
    setBusy(true);
    setNotice("");
    let uploadedPath: string | null = null;
    let client: ReturnType<typeof getMarketplaceBrowserClient> = null;
    try {
      client = getMarketplaceBrowserClient();
      if (!client) throw new Error("Marketplace connection is not configured.");
      const { data: { user } } = await client.auth.getUser();
      if (!user) throw new Error("Sign in again to manage this release.");
      const form = new FormData(formElement);
      const file = form.get("package");
      const hasPackage = file instanceof File && file.size > 0;
      if (hasPackage && file instanceof File && file.size > MAX_PACKAGE_BYTES) throw new Error("Packages must be smaller than 100 MB.");
      const version = String(form.get("version") || "").trim();
      if (hasPackage && !isValidSemver(version)) throw new Error("Enter a valid semantic version, such as 1.0.1 or 1.1.0-beta.1.");

      const fields = {
        title: String(form.get("title") || "").trim(),
        summary: String(form.get("summary") || "").trim(),
        description_md: String(form.get("description_md") || "").trim(),
        repository_url: String(form.get("repository_url") || "").trim() || null,
        license: String(form.get("license") || "").trim() || null,
      };
      const nextStatus = item.status === "draft" ? "draft" : "pending";

      if (hasPackage && file instanceof File) {
        const safeName = file.name.normalize("NFKD").replace(/[^a-zA-Z0-9._-]/g, "_").slice(-120) || "package.bin";
        uploadedPath = `${user.id}/${item.id}/${crypto.randomUUID()}-${safeName}`;
        const { error: uploadError } = await client.storage.from("agent-packages").upload(uploadedPath, file, { contentType: file.type || "application/octet-stream", upsert: false });
        if (uploadError) throw uploadError;
        const { error: versionError } = await client.from("marketplace_listing_versions").insert({
          listing_id: item.id,
          version,
          changelog: String(form.get("changelog") || ""),
          package_path: uploadedPath,
          package_filename: safeName,
          package_mime: file.type || "application/octet-stream",
          package_bytes: file.size,
          created_by: user.id,
        });
        if (versionError) throw versionError;
      }

      const listingUpdate = { ...fields, ...(hasPackage ? { current_version: version } : {}), status: nextStatus, updated_at: new Date().toISOString() };
      const { error: updateError } = await client.from("marketplace_listings").update(listingUpdate).eq("id", item.id).eq("owner_id", user.id);
      if (updateError) throw updateError;
      uploadedPath = null;
      setNotice(nextStatus === "pending" ? "Your changes have been submitted for moderation." : "Draft saved.");
      router.refresh();
    } catch (error) {
      let cleanupIncomplete = false;
      if (uploadedPath && client) {
        try {
          const { error: cleanupError } = await client.storage.from("agent-packages").remove([uploadedPath]);
          cleanupIncomplete = Boolean(cleanupError);
        } catch {
          cleanupIncomplete = true;
        }
      }
      const message = error instanceof Error ? error.message : "This release could not be updated.";
      setNotice(cleanupIncomplete ? `${message} A partial version record or uploaded file may need cleanup.` : message);
    } finally {
      setBusy(false);
    }
  }

  return <form className="publish-form listing-editor" onSubmit={submit}>
    {item.hasStagedCover && (item.status === "draft" || item.status === "rejected") && <div className="form-section-head"><span>PRIVATE STAGED COVER</span><p>This image remains private until a moderator approves the release.</p><button type="button" className="text-action" disabled={cleanupBusy} onClick={() => void discardStagedCover()}>{cleanupBusy ? "Removing…" : "Remove staged cover"}</button>{cleanupNotice && <small role="status">{cleanupNotice}</small>}</div>}
    <label>Name<input name="title" defaultValue={item.title} required minLength={3} maxLength={100} /></label>
    <label>Short description<textarea name="summary" defaultValue={item.summary} required minLength={10} maxLength={300} rows={2} /></label>
    <label>Full description<textarea name="description_md" defaultValue={item.description_md} maxLength={30000} rows={8} /></label>
    <div className="form-two"><label>Repository URL<input name="repository_url" defaultValue={item.repository_url || ""} type="url" placeholder="https://github.com/…" /></label><label>License<input name="license" defaultValue={item.license || ""} maxLength={80} placeholder="MIT, Apache-2.0, …" /></label></div>
    <div className="form-section-head"><span>ADD A VERSION</span><p>Optional. New package releases go through moderation before becoming current.</p></div>
    <label>Package<input className="file-input" type="file" name="package" accept=".zip,.json,.md,.txt,.tar.gz,.gz,application/zip,application/json,text/markdown,text/plain,application/gzip" /><small>Leave empty to update listing details only. Max 100 MB.</small></label>
    <div className="form-two"><label>Version<input name="version" defaultValue="" pattern={SEMVER_PATTERN} title="Use semantic versioning, for example 1.0.1 or 1.1.0-beta.1" placeholder={item.current_version || "1.0.1"} /></label><label>Release notes<input name="changelog" maxLength={3000} placeholder="What changed?" /></label></div>
    <div className="publish-submit"><p>Status: <b className={`status status-${item.status}`}>{item.status}</b>{item.status === "published" && " Editing resubmits the release for review."}</p><button disabled={busy}>{busy ? "Saving…" : "Save changes"}</button></div>
    {notice && <p role="status" className="form-message">{notice}</p>}
  </form>;
}
