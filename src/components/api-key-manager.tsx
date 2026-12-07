"use client";

import { useCallback, useEffect, useState } from "react";
import { Copy, KeyRound, Plus, RefreshCw, Trash2 } from "lucide-react";

type KeyMeta = { id: string; name: string; key_prefix: string; scopes: string[]; last_used_at: string | null; expires_at: string | null; created_at: string };
async function readResponse(response: Response) {
  return response.json().catch(() => ({})) as Promise<{ data?: any; error?: string }>;
}

export function ApiKeyManager() {
  const [keys, setKeys] = useState<KeyMeta[]>([]);
  const [name, setName] = useState("");
  const [shown, setShown] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const response = await fetch("/api/account/keys", { cache: "no-store" });
      const data = await readResponse(response);
      if (!response.ok) throw new Error(data.error || "Sign in to manage API keys.");
      setKeys(data.data || []);
      setNotice("");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Could not load API keys.");
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  async function create() {
    if (!name.trim() || busy) return;
    setBusy(true);
    setNotice("");
    try {
      const response = await fetch("/api/account/keys", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: name.trim(), expiresInDays: 90 }) });
      const data = await readResponse(response);
      if (!response.ok) throw new Error(data.error || "Key could not be created.");
      setShown(data.data.key);
      setName("");
      await load();
      setNotice("Copy this key now. It will not be shown again.");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Key could not be created.");
    } finally {
      setBusy(false);
    }
  }

  async function revoke(id: string) {
    if (!window.confirm("Revoke this key? Integrations using it will lose access.") || busy) return;
    setBusy(true);
    setNotice("");
    try {
      const response = await fetch(`/api/account/keys?id=${encodeURIComponent(id)}`, { method: "DELETE" });
      const data = await readResponse(response);
      if (!response.ok) throw new Error(data.error || "Could not revoke the key.");
      setNotice("Key revoked.");
      await load();
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Could not revoke the key.");
    } finally {
      setBusy(false);
    }
  }

  async function copyKey() {
    try {
      await navigator.clipboard.writeText(shown);
      setNotice("Key copied to clipboard.");
    } catch {
      setNotice("Clipboard access failed. Select and copy the key manually.");
    }
  }

  return <section id="api-keys" className="key-manager"><div className="panel-heading"><div><span className="section-kicker">DEVELOPER ACCESS</span><h2>Scoped API keys</h2></div><KeyRound size={16} /></div><p>Keys can read public resources and create drafts under your account. The full key is shown once, stored as a hash, and revocable here.</p><div className="key-create"><input value={name} onChange={(event) => setName(event.target.value)} maxLength={80} placeholder="Name this integration" aria-label="API key name" /><button onClick={() => void create()} disabled={busy || !name.trim()}><Plus size={14} />{busy ? "Working" : "Create key"}</button></div>{shown && <div className="one-time-key"><code>{shown}</code><button onClick={() => void copyKey()}><Copy size={13} />Copy</button><button onClick={() => setShown("")}>Hide</button></div>}{keys.map((key) => <div className="key-row" key={key.id}><span><KeyRound size={14} /></span><div><b>{key.name}</b><small>{key.key_prefix}… · {key.scopes.join(", ")}</small></div><time>{key.last_used_at ? `Used ${new Date(key.last_used_at).toLocaleDateString()}:` : "Never used"}</time><button onClick={() => void revoke(key.id)} aria-label={`Revoke ${key.name}`} disabled={busy}><Trash2 size={14} /></button></div>)}{notice && <p className="key-notice" role="status">{notice}</p>}<button className="key-refresh" onClick={() => void load()} disabled={busy}><RefreshCw size={12} /> Refresh key list</button></section>;
}
