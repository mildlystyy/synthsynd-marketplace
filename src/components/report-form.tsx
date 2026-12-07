"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { getMarketplaceBrowserClient } from "@/lib/supabase/browser";

export function ReportForm({ listingId }: { listingId: string }) {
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
      if (!client) throw new Error("Sign in to submit a report.");
      const { data: { user } } = await client.auth.getUser();
      if (!user) {
        router.push("/sign-in");
        return;
      }
      const form = new FormData(formElement);
      const reason = `${String(form.get("type") || "Other")}\n\n${String(form.get("reason") || "")}`;
      const { error } = await client.from("marketplace_reports").insert({ reporter_id: user.id, listing_id: listingId, reason });
      if (error) throw error;
      setNotice("Thank you. Your report was sent to the moderation team.");
      formElement.reset();
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Report could not be sent. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  return <form className="auth-form report-form" onSubmit={submit}>
    <label>What should the moderation team review?<select name="type" defaultValue=""><option value="" disabled>Select a reason</option><option>Unsafe or malicious content</option><option>Copyright or licensing concern</option><option>Spam or misleading claims</option><option>Broken or harmful package</option><option>Other community concern</option></select></label>
    <label>Details<textarea name="reason" required minLength={10} maxLength={1900} rows={5} placeholder="Describe the concern clearly. Reports are private to moderators." /></label>
    <button disabled={busy}>{busy ? "Sending…" : "Send private report"}</button>
    {notice && <p role="status" className="form-message">{notice}</p>}
  </form>;
}
