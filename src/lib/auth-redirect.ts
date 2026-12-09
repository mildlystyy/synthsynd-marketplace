export const PRODUCTION_MARKETPLACE_ORIGIN = "https://www.synthsyndworld.fun";

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);

/** Use the canonical domain in production; retain only loopback origins in dev. */
export function getMarketplaceAuthOrigin(currentOrigin: string, environment: string): string {
  if (environment === "production") return PRODUCTION_MARKETPLACE_ORIGIN;

  try {
    const current = new URL(currentOrigin);
    if (current.protocol === "http:" && LOCAL_HOSTS.has(current.hostname)) return current.origin;
  } catch {
    // Invalid or non-local development hosts must never become auth redirects.
  }

  return PRODUCTION_MARKETPLACE_ORIGIN;
}

export function getRecoveryCallbackUrl(currentOrigin: string, environment: string): string {
  return `${getMarketplaceAuthOrigin(currentOrigin, environment)}/auth/recovery/callback`;
}
