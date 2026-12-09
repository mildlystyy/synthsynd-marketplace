"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { getMarketplaceBrowserClient } from "@/lib/supabase/browser";
import { getRecoveryCallbackUrl } from "@/lib/auth-redirect";
import { logRecoveryDiagnostic, safeRecoveryErrorCode } from "@/lib/recovery-diagnostics";

export function AuthForm({ mode }: { mode: "sign-in" | "sign-up" | "recover" }) {
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setMessage(""); setBusy(true);
    const client = getMarketplaceBrowserClient();
    if (!client) { setMessage("Marketplace sign-in is not configured yet. Configure this app’s dedicated marketplace environment values after the migration is approved and applied."); setBusy(false); return; }
    const fields = new FormData(event.currentTarget);
    const email = String(fields.get("email") ?? "");
    const password = String(fields.get("password") ?? "");
    try {
      if (mode === "sign-in") {
        const { error } = await client.auth.signInWithPassword({ email, password });
        if (error) throw error;
        router.push("/dashboard"); router.refresh();
      } else if (mode === "sign-up") {
        const { error } = await client.auth.signUp({ email, password, options: { emailRedirectTo: `${window.location.origin}/auth/callback` } });
        if (error) throw error;
        setMessage("Check your inbox to confirm your email. Once confirmed, your creator profile will be ready.");
      } else {
        const intentResponse = await fetch("/api/auth/recovery/intent", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: "{}",
        });
        if (!intentResponse.ok) {
          logRecoveryDiagnostic("email_request", { httpStatus: intentResponse.status });
          const result = await intentResponse.json().catch(() => null) as { error?: string } | null;
          throw new Error(result?.error || "Password recovery could not be started. Please try again.");
        }
        const redirectTo = getRecoveryCallbackUrl(window.location.origin, process.env.NODE_ENV);
        const { error } = await client.auth.resetPasswordForEmail(email, { redirectTo });
        logRecoveryDiagnostic("email_request", {
          hasError: Boolean(error),
          authErrorCode: safeRecoveryErrorCode(error && "code" in error ? error.code : null),
          authStatus: error && "status" in error && typeof error.status === "number" ? error.status : 0,
        });
        if (error) throw error;
        setMessage("If an account exists for this address, a recovery link is on its way.");
      }
    } catch (error) { setMessage(error instanceof Error ? error.message : "This request could not be completed."); }
    finally { setBusy(false); }
  }
  const title = mode === "sign-in" ? "Welcome back." : mode === "sign-up" ? "Make your work discoverable." : "Reset your access.";
  return <form className="auth-form" onSubmit={submit}>
    {mode !== "recover" && <label>Email address<input name="email" type="email" autoComplete="email" required maxLength={254}/></label>}
    {mode !== "sign-in" && mode !== "sign-up" ? <label>Email address<input name="email" type="email" autoComplete="email" required maxLength={254}/></label> : null}
    {(mode === "sign-in" || mode === "sign-up") && <label>Password<input name="password" type="password" minLength={8} autoComplete={mode === "sign-in" ? "current-password" : "new-password"} required/></label>}
    {mode === "sign-up" && <p className="auth-note">By joining, you agree to share responsibly. Publishing and downloading are free.</p>}
    <button disabled={busy}>{busy ? "Working…" : mode === "sign-in" ? "Sign in" : mode === "sign-up" ? "Create account" : "Send recovery link"}</button>
    {message && <p className="form-message" role="status">{message}</p>}
    <div className="auth-switch">{mode === "sign-in" ? <><Link href="/forgot-password">Forgot password?</Link><span>New here? <Link href="/sign-up">Create an account</Link></span></> : mode === "sign-up" ? <span>Already have an account? <Link href="/sign-in">Sign in</Link></span> : <span>Remembered it? <Link href="/sign-in">Return to sign in</Link></span>}</div>
  </form>;
}
