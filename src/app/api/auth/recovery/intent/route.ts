import { randomBytes } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { validateRecoveryMutationRequest } from "@/lib/recovery-origin";
import { RECOVERY_INTENT_COOKIE, RECOVERY_INTENT_TTL_SECONDS } from "@/lib/recovery-session";

export async function POST(request: NextRequest) {
  const guard = validateRecoveryMutationRequest(
    request.headers.get("origin"),
    request.headers.get("content-type"),
    process.env.NODE_ENV ?? "production",
  );
  if (!guard.ok) return NextResponse.json({ error: guard.error }, { status: guard.status });

  const response = NextResponse.json({ ok: true });
  response.cookies.set(RECOVERY_INTENT_COOKIE, randomBytes(32).toString("base64url"), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/auth/recovery",
    maxAge: RECOVERY_INTENT_TTL_SECONDS,
  });
  return response;
}
