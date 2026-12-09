import { NextRequest, NextResponse } from "next/server";
import { getMarketplaceAuthOrigin } from "@/lib/auth-redirect";
import { logRecoveryDiagnostic, safeRecoveryErrorCode } from "@/lib/recovery-diagnostics";
import { getMarketplaceServerClient } from "@/lib/supabase/server";
import {
  RECOVERY_INTENT_COOKIE,
  RECOVERY_SESSION_COOKIE,
  RECOVERY_SESSION_TTL_SECONDS,
  createRecoveryProof,
} from "@/lib/recovery-session";

function failureRedirect(request: NextRequest) {
  const origin = getMarketplaceAuthOrigin(request.nextUrl.origin, process.env.NODE_ENV ?? "production");
  const response = NextResponse.redirect(new URL("/account/reset-password?status=invalid", origin));
  response.cookies.set(RECOVERY_INTENT_COOKIE, "", { path: "/auth/recovery", maxAge: 0 });
  response.cookies.set(RECOVERY_SESSION_COOKIE, "", { path: "/", maxAge: 0 });
  return response;
}

export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get("code");
  const recoveryIntent = request.cookies.get(RECOVERY_INTENT_COOKIE)?.value;
  const providerError = request.nextUrl.searchParams.get("error");
  const providerErrorCode = request.nextUrl.searchParams.get("error_code");
  logRecoveryDiagnostic("callback_received", {
    hasCode: Boolean(code),
    hasRecoveryIntent: Boolean(recoveryIntent),
    hasError: Boolean(providerError || providerErrorCode),
    providerErrorCode: safeRecoveryErrorCode(providerErrorCode),
  });
  if (!code || !recoveryIntent) {
    logRecoveryDiagnostic("pkce_exchange", {
      hasCode: Boolean(code),
      hasRecoveryIntent: Boolean(recoveryIntent),
    });
    return failureRedirect(request);
  }

  const client = await getMarketplaceServerClient();
  if (!client) {
    logRecoveryDiagnostic("pkce_exchange", { hasMarketplaceClient: false });
    return failureRedirect(request);
  }

  // The authorization code is single-use. Only the dedicated recovery callback
  // exchanges it, and only after this browser initiated a recovery request.
  const { data, error } = await client.auth.exchangeCodeForSession(code);
  if (error || !data.session?.user) {
    logRecoveryDiagnostic("pkce_exchange", {
      authErrorCode: safeRecoveryErrorCode(error && "code" in error ? error.code : null),
      hasSession: Boolean(data.session),
    });
    return failureRedirect(request);
  }
  logRecoveryDiagnostic("pkce_exchange", { hasSession: true });

  const { data: verified, error: verifyError } = await client.auth.getUser();
  if (verifyError || !verified.user) {
    logRecoveryDiagnostic("session_check", {
      authErrorCode: safeRecoveryErrorCode(verifyError && "code" in verifyError ? verifyError.code : null),
      hasUser: Boolean(verified.user),
    });
    return failureRedirect(request);
  }
  logRecoveryDiagnostic("session_check", { hasUser: true });

  const recoveryProof = createRecoveryProof(verified.user.id);
  if (!recoveryProof) {
    logRecoveryDiagnostic("session_check", { hasRecoveryMarker: false });
    return failureRedirect(request);
  }

  const origin = getMarketplaceAuthOrigin(request.nextUrl.origin, process.env.NODE_ENV ?? "production");
  const response = NextResponse.redirect(new URL("/account/reset-password", origin));
  response.cookies.set(RECOVERY_INTENT_COOKIE, "", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/auth/recovery",
    maxAge: 0,
  });
  response.cookies.set(RECOVERY_SESSION_COOKIE, recoveryProof, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: RECOVERY_SESSION_TTL_SECONDS,
  });
  logRecoveryDiagnostic("session_check", { hasRecoveryMarker: true });
  return response;
}
