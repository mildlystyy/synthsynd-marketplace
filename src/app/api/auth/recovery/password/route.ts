import { NextRequest, NextResponse } from "next/server";
import { validateRecoveryMutationRequest } from "@/lib/recovery-origin";
import { RECOVERY_SESSION_COOKIE, verifyRecoveryProof } from "@/lib/recovery-session";
import { getMarketplaceServerClient } from "@/lib/supabase/server";
import { logRecoveryDiagnostic, safeRecoveryErrorCode } from "@/lib/recovery-diagnostics";

export async function POST(request: NextRequest) {
  const guard = validateRecoveryMutationRequest(
    request.headers.get("origin"),
    request.headers.get("content-type"),
    process.env.NODE_ENV ?? "production",
  );
  if (!guard.ok) return NextResponse.json({ error: guard.error }, { status: guard.status });
  const recoveryProof = request.cookies.get(RECOVERY_SESSION_COOKIE)?.value;
  if (!recoveryProof) {
    return NextResponse.json({ error: "This recovery session is missing or expired. Request a new reset link." }, { status: 403 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Enter a valid new password." }, { status: 400 });
  }
  const password = typeof body === "object" && body !== null && "password" in body
    ? (body as { password?: unknown }).password
    : undefined;
  if (typeof password !== "string" || password.length < 8 || password.length > 128) {
    return NextResponse.json({ error: "Use a password between 8 and 128 characters." }, { status: 400 });
  }

  const client = await getMarketplaceServerClient();
  if (!client) return NextResponse.json({ error: "Password recovery is temporarily unavailable." }, { status: 503 });
  const { data: { user }, error: userError } = await client.auth.getUser();
  if (userError || !user) {
    logRecoveryDiagnostic("password_update", {
      hasUser: Boolean(user),
      authErrorCode: safeRecoveryErrorCode(userError && "code" in userError ? userError.code : null),
    });
    return NextResponse.json({ error: "Your recovery session has expired. Request a new reset link." }, { status: 401 });
  }
  if (!verifyRecoveryProof(recoveryProof, user.id)) {
    return NextResponse.json({ error: "Your recovery session is invalid or expired. Request a new reset link." }, { status: 403 });
  }

  const { error: updateError } = await client.auth.updateUser({ password });
  if (updateError) {
    logRecoveryDiagnostic("password_update", {
      authErrorCode: safeRecoveryErrorCode(updateError && "code" in updateError ? updateError.code : null),
    });
    return NextResponse.json({ error: updateError.message }, { status: 400 });
  }
  logRecoveryDiagnostic("password_update", { passwordUpdated: true });

  // Invalidate the recovery-only proof and end its session so the user signs in
  // with the newly chosen password.
  await client.auth.signOut({ scope: "local" });
  const response = NextResponse.json({ ok: true });
  response.cookies.set(RECOVERY_SESSION_COOKIE, "", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });
  return response;
}
