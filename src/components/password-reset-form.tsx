"use client";

import { useState, type FormEvent } from "react";
import { Eye, EyeOff } from "lucide-react";

type RecoveryResponse = { error?: string; ok?: boolean };

export function PasswordResetForm() {
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [complete, setComplete] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmation, setShowConfirmation] = useState(false);
  const [expired, setExpired] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || complete) return;

    const form = event.currentTarget;
    const fields = new FormData(form);
    const password = String(fields.get("password") ?? "");
    const confirmation = String(fields.get("confirm") ?? "");
    setMessage("");
    setExpired(false);

    if (password.length < 8) {
      setMessage("Use a password with at least 8 characters.");
      return;
    }
    if (password.length > 128) {
      setMessage("Use a password no longer than 128 characters.");
      return;
    }
    if (password !== confirmation) {
      setMessage("The passwords do not match.");
      return;
    }

    setBusy(true);
    try {
      const response = await fetch("/api/auth/recovery/password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });
      const result = await response.json().catch(() => null) as RecoveryResponse | null;
      if (!response.ok) {
        setExpired(response.status === 401 || response.status === 403);
        throw new Error(result?.error || "Your password could not be updated. Request a new recovery link and try again.");
      }

      setComplete(true);
      setMessage("Your password has been updated. Taking you to sign in…");
      window.setTimeout(() => window.location.assign("/sign-in"), 1400);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Your password could not be updated. Please try again.");
    } finally {
      if (!complete) setBusy(false);
    }
  }

  return (
    <form className="auth-form password-reset-form" onSubmit={submit}>
      <label htmlFor="password">New password
        <span className="password-field">
          <input id="password" name="password" type={showPassword ? "text" : "password"} minLength={8} maxLength={128} required autoComplete="new-password" disabled={busy || complete} />
          <button className="password-visibility" type="button" aria-label={showPassword ? "Hide new password" : "Show new password"} aria-pressed={showPassword} onClick={() => setShowPassword(value => !value)} disabled={busy || complete}>
            {showPassword ? <EyeOff size={16}/> : <Eye size={16}/>}
          </button>
        </span>
      </label>
      <label htmlFor="confirm">Confirm new password
        <span className="password-field">
          <input id="confirm" name="confirm" type={showConfirmation ? "text" : "password"} minLength={8} maxLength={128} required autoComplete="new-password" disabled={busy || complete} />
          <button className="password-visibility" type="button" aria-label={showConfirmation ? "Hide password confirmation" : "Show password confirmation"} aria-pressed={showConfirmation} onClick={() => setShowConfirmation(value => !value)} disabled={busy || complete}>
            {showConfirmation ? <EyeOff size={16}/> : <Eye size={16}/>}
          </button>
        </span>
      </label>
      <p className="password-requirement">Use at least 8 characters. Choose a password you do not use elsewhere.</p>
      <button type="submit" disabled={busy || complete}>{busy ? "Updating password…" : complete ? "Password updated" : "Update password"}</button>
      {message && <p className={`form-message ${expired ? "recovery-expired-message" : ""}`} role={expired ? "alert" : "status"}>{message}{expired && <> <a href="/forgot-password">Request a new link.</a></>}</p>}
    </form>
  );
}
