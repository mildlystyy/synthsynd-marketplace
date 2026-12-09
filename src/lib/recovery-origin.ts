import { validateCookieMutationRequest, type RequestGuardResult } from "@/lib/csrf-origin";
import { PRODUCTION_MARKETPLACE_ORIGIN } from "@/lib/auth-redirect";

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);

/** Production is pinned to the canonical site; development accepts loopback only. */
export function validateRecoveryMutationRequest(
  origin: string | null,
  contentType: string | null,
  environment: string,
): RequestGuardResult {
  if (environment === "production") {
    return validateCookieMutationRequest(origin, contentType, PRODUCTION_MARKETPLACE_ORIGIN);
  }

  if (!origin) return { ok: false, status: 403, error: "A valid application origin is required." };
  try {
    const parsed = new URL(origin);
    if (parsed.protocol !== "http:" || !LOCAL_HOSTS.has(parsed.hostname)) {
      return { ok: false, status: 403, error: "Request origin is not allowed." };
    }
  } catch {
    return { ok: false, status: 403, error: "A valid application origin is required." };
  }

  return validateCookieMutationRequest(origin, contentType, origin);
}
