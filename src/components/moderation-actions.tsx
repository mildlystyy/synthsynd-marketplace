"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export function ModerationActions({ id, type = "listing" }: { id: string; type?: "listing" | "report" }) {
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const router = useRouter();

  async function act(action: string) {
    let note = "";
    if (action === "reject") {
      const response = window.prompt("Explain what the creator should revise:");
      if (response === null) return;
      note = response.trim() || "Please revise the release and resubmit.";
    }
    setBusy(true);
    setNotice("");
    try {
      const response = await fetch("/api/admin/moderate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, action, note }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || "Action failed.");
      setNotice("Recorded.");
      router.refresh();
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Action failed. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  return <div className="moderation-actions">{type === "listing" ? <><button disabled={busy} onClick={() => void act("approve")}>Approve</button><button disabled={busy} onClick={() => void act("reject")}>Request changes</button></> : <><button disabled={busy} onClick={() => void act("resolve_report")}>Resolve</button><button disabled={busy} onClick={() => void act("dismiss_report")}>Dismiss</button></>}{notice && <span role="status">{notice}</span>}</div>;
}
