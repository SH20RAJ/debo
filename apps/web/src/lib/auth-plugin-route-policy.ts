/**
 * The Better Auth API-key plugin exposes user-owned CRUD endpoints. Debo's
 * API keys are workspace-scoped and must go through DeboApiKeyService instead.
 * Fail closed for the plugin route family before dispatching to Better Auth.
 */
export function isDisabledBetterAuthApiKeyPluginRoute(requestUrl: string): boolean {
  let pathname: string;
  try {
    pathname = new URL(requestUrl).pathname;
  } catch {
    return true;
  }

  for (const rawSegment of pathname.split('/').filter(Boolean)) {
    let segment = rawSegment;
    let stable = false;

    // Framework and downstream routers may normalize encoded path segments at
    // different layers. Decode to a stable representation so nested encoding
    // cannot hide a disabled route from this boundary.
    for (let pass = 0; pass < 8; pass += 1) {
      let decoded: string;
      try {
        decoded = decodeURIComponent(segment);
      } catch {
        // Malformed or ambiguously encoded paths must not reach auth dispatch.
        return true;
      }

      const normalized = decoded.toLowerCase();
      if (normalized === 'api-key') return true;

      // Encoded separators can turn one inspected segment into multiple path
      // segments downstream. Reject them rather than guessing router behavior.
      if (decoded.includes('/') || decoded.includes('\\')) return true;

      if (decoded === segment) {
        stable = true;
        break;
      }
      segment = decoded;
    }

    // Do not pass deeply nested encodings whose final path meaning is unclear.
    if (!stable) return true;
  }

  return false;
}
