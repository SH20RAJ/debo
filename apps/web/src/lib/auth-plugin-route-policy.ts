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
    let segment: string;
    try {
      segment = decodeURIComponent(rawSegment).toLowerCase();
    } catch {
      // Malformed path encoding should not fall through to an auth handler.
      return true;
    }
    if (segment === 'api-key') return true;
  }

  return false;
}
