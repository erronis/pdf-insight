// CORS with an exact-match allowlist (SPEC §6.4). CORS stops other websites from calling the API
// from a browser; it does not stop scripts (they can fake Origin). Rate limits handle those.

export function isOriginAllowed(origin: string | null, allowedOrigins: string[]): boolean {
  return origin !== null && allowedOrigins.includes(origin);
}

/** CORS headers for an allowed origin, or none at all. Added to every response, errors included. */
export function corsHeaders(
  origin: string | null,
  allowedOrigins: string[],
): Record<string, string> {
  if (origin === null || !isOriginAllowed(origin, allowedOrigins)) return {};
  return {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, X-File-Name, X-Page-Count',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  };
}
