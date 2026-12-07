export type RequestGuardResult =
  | { ok: true }
  | { ok: false; status: 403 | 415 | 503; error: string };

function configuredOrigin(value: string | undefined): string | null {
  if (!value?.trim()) return null;
  try {
    const url = new URL(value.trim());
    if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password || url.pathname !== '/' || url.search || url.hash) return null;
    return url.origin;
  } catch {
    return null;
  }
}

export function validateMarketplaceOrigin(originHeader: string | null, appOrigin: string | undefined): RequestGuardResult {
  const expectedOrigin = configuredOrigin(appOrigin);
  if (!expectedOrigin) return { ok: false, status: 503, error: 'Marketplace application origin is not configured.' };
  if (!originHeader || originHeader === 'null' || originHeader !== originHeader.trim()) {
    return { ok: false, status: 403, error: 'A valid application origin is required.' };
  }

  try {
    const supplied = new URL(originHeader);
    if (
      !['https:', 'http:'].includes(supplied.protocol) ||
      supplied.username || supplied.password || supplied.pathname !== '/' ||
      supplied.search || supplied.hash || supplied.origin !== originHeader ||
      supplied.origin !== expectedOrigin
    ) {
      return { ok: false, status: 403, error: 'Request origin is not allowed.' };
    }
  } catch {
    return { ok: false, status: 403, error: 'A valid application origin is required.' };
  }

  return { ok: true };
}

export function hasJsonContentType(contentType: string | null): boolean {
  return contentType?.split(';', 1)[0]?.trim().toLowerCase() === 'application/json';
}

export function validateCookieMutationRequest(
  originHeader: string | null,
  contentType: string | null,
  appOrigin: string | undefined,
  requiresJson = true,
): RequestGuardResult {
  const originResult = validateMarketplaceOrigin(originHeader, appOrigin);
  if (!originResult.ok) return originResult;
  if (requiresJson && !hasJsonContentType(contentType)) {
    return { ok: false, status: 415, error: 'Content-Type must be application/json.' };
  }
  return { ok: true };
}
