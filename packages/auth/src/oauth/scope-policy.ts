/**
 * Least-privilege route policy for OAuth access tokens.
 *
 * OAuth scopes are capabilities, not session-equivalence. Only explicitly
 * classified routes are accessible to OAuth bearer tokens; all other routes
 * remain available to their existing session/API-key callers but fail closed
 * for OAuth tokens until a dedicated scope policy is reviewed.
 */
export type OAuthResourceScope = 'memory:read' | 'memory:write';

export function getRequiredOAuthScopesForRequest(
  request: Pick<Request, 'url' | 'method'>,
): readonly OAuthResourceScope[] | null {
  try {
    const url = new URL(request.url);
    const path = url.pathname.replace(/\/+$/, '') || '/';
    const method = request.method.toUpperCase();

    // Ask Debo currently performs retrieval only; it does not execute actions.
    if (path === '/api/chat') {
      return method === 'POST' ? ['memory:read'] : null;
    }

    // Journal reads, creation, and updates are the only currently exposed OAuth memory resource operations.
    if (/^\/api\/journal(?:\/[^/]+)?$/.test(path)) {
      const isCollection = path === '/api/journal';

      if (method === 'GET' || method === 'HEAD') {
        return ['memory:read'];
      }
      if (isCollection && method === 'POST') {
        return ['memory:write'];
      }
      if (!isCollection && method === 'PUT') {
        return ['memory:write'];
      }
    }

    // No implicit OAuth access to workspace administration/switching, client
    // management, privacy export/purge, UI actions, or future endpoints.
    return null;
  } catch {
    return null;
  }
}
