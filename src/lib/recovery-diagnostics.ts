const SAFE_ERROR_CODES = new Set([
  "access_denied",
  "otp_expired",
  "bad_code_verifier",
  "flow_state_not_found",
  "invalid_grant",
  "token_expired",
  "session_not_found",
  "weak_password",
]);

/** Only return known, non-secret Auth error codes; never log raw Auth errors. */
export function safeRecoveryErrorCode(value: unknown): string {
  if (typeof value !== "string" || !value) return "none";
  return SAFE_ERROR_CODES.has(value) ? value : "unclassified";
}

const BOOLEAN_FIELDS = new Set([
  "hasCode",
  "hasRecoveryIntent",
  "hasAuthTokens",
  "hasError",
  "hasSession",
  "hasUser",
  "hasRecoveryMarker",
  "hasValidRecoveryProof",
  "hasMarketplaceClient",
  "passwordUpdated",
]);
const STATUS_FIELDS = new Set(["httpStatus", "authStatus"]);
const ERROR_CODE_FIELDS = new Set(["errorCode", "authErrorCode", "providerErrorCode"]);

export function logRecoveryDiagnostic(
  stage: "email_request" | "callback_received" | "pkce_exchange" | "session_check" | "reset_page_session" | "password_update",
  details: Record<string, unknown>,
) {
  const safeDetails: Record<string, string | number | boolean> = {};
  for (const [key, value] of Object.entries(details)) {
    if (BOOLEAN_FIELDS.has(key) && typeof value === "boolean") {
      safeDetails[key] = value;
    } else if (STATUS_FIELDS.has(key) && typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= 599) {
      safeDetails[key] = value;
    } else if (ERROR_CODE_FIELDS.has(key)) {
      safeDetails[key] = safeRecoveryErrorCode(value);
    }
  }

  // The fixed stage identifies where the event occurred. Values are limited to
  // booleans, HTTP-style status numbers, and allowlisted Auth error codes.
  console.info(`[auth-recovery:${stage}]`, safeDetails);
}
