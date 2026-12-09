import { cookies } from "next/headers";
import Link from "next/link";
import { buildPageMetadata } from "@/lib/seo";
import { getMarketplaceServerClient } from "@/lib/supabase/server";
import { RECOVERY_SESSION_COOKIE, verifyRecoveryProof } from "@/lib/recovery-session";
import { PasswordResetForm } from "@/components/password-reset-form";
import { logRecoveryDiagnostic, safeRecoveryErrorCode } from "@/lib/recovery-diagnostics";

export const metadata = buildPageMetadata({
  title: "Choose a new password",
  description: "Secure your Synthsynd World account with a new password.",
  path: "/account/reset-password",
  imageKind: "auth",
  imageEyebrow: "SECURE YOUR ACCOUNT",
  noIndex: true,
});

export default async function ResetPasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string }>;
}) {
  const [{ status }, cookieStore, client] = await Promise.all([
    searchParams,
    cookies(),
    getMarketplaceServerClient(),
  ]);
  let recoverySessionValid = false;
  const recoveryProof = cookieStore.get(RECOVERY_SESSION_COOKIE)?.value;

  if (client && recoveryProof) {
    const { data: { user }, error } = await client.auth.getUser();
    recoverySessionValid = Boolean(user && !error && verifyRecoveryProof(recoveryProof, user.id));
    logRecoveryDiagnostic("reset_page_session", {
      hasRecoveryMarker: true,
      hasUser: Boolean(user),
      hasValidRecoveryProof: recoverySessionValid,
      authErrorCode: safeRecoveryErrorCode(error && "code" in error ? error.code : null),
    });
  } else {
    logRecoveryDiagnostic("reset_page_session", {
      hasRecoveryMarker: false,
      hasMarketplaceClient: Boolean(client),
    });
  }

  return (
    <section className="auth-layout">
      <div className="auth-aside">
        <span className="section-kicker">ACCOUNT RECOVERY</span>
        <h1>Back to<br/><em>building.</em></h1>
        <p>Choose a new password for your Synthsynd World account. Recovery links are short-lived and can only be used once.</p>
      </div>
      <div className="auth-main">
        <span className="section-kicker">SECURE YOUR ACCOUNT</span>
        {recoverySessionValid ? (
          <>
            <h2>Set a new password.</h2>
            <PasswordResetForm />
          </>
        ) : (
          <>
            <h2>Recovery link required.</h2>
            <p className="muted-copy" role="status">
              {status === "invalid"
                ? "This recovery link is invalid, expired, or already used. Request a fresh link to continue."
                : client
                  ? "Open the latest password recovery link from your email on this browser to continue."
                  : "Password recovery is temporarily unavailable. Please try again later."}
            </p>
            <Link className="button-light recovery-request-link" href="/forgot-password">Request a new recovery link</Link>
          </>
        )}
      </div>
    </section>
  );
}
