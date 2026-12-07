const FALLBACK_PATH = "/dashboard";
const CONTROL_OR_BACKSLASH = /[\\\u0000-\u001f\u007f-\u009f]/u;

/** Return a normalized, same-origin internal path or the safe dashboard default. */
export function safeNext(value: string | null, baseUrl: string): string {
  if (!value || !value.startsWith("/") || value.startsWith("//")) return FALLBACK_PATH;

  // URL parsers and intermediaries can decode percent escapes at different
  // stages. Inspect repeated decodings for backslashes and control characters
  // without rejecting valid literal percent signs in a path or query value.
  let decoded = value;
  for (let pass = 0; pass < 8; pass += 1) {
    if (CONTROL_OR_BACKSLASH.test(decoded)) return FALLBACK_PATH;
    try {
      const next = decodeURIComponent(decoded);
      if (next === decoded) break;
      decoded = next;
    } catch {
      break;
    }
  }
  if (CONTROL_OR_BACKSLASH.test(decoded) || !decoded.startsWith("/") || decoded.startsWith("//")) {
    return FALLBACK_PATH;
  }

  try {
    const base = new URL(baseUrl);
    const target = new URL(value, base);
    if (target.origin !== base.origin || target.username || target.password) return FALLBACK_PATH;
    return `${target.pathname}${target.search}${target.hash}`;
  } catch {
    return FALLBACK_PATH;
  }
}
