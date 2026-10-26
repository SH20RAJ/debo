/**
 * Least-privilege resource policy for first-party Debo API keys.
 *
 * API keys are not session-equivalent credentials. Only explicitly classified
 * HTTP method/path pairs are accessible; every other route fails closed.
 */
export const API_KEY_SCOPE_ALLOWLIST = [
  'read',
  'write',
  'memory.read',
  'memory.write',
] as const;

export type ApiKeyScope = (typeof API_KEY_SCOPE_ALLOWLIST)[number];
export type ApiKeyRouteScope = 'memory.read' | 'memory.write';

const MAX_API_KEY_SCOPES = 20;
const MAX_API_KEY_SCOPE_LENGTH = 64;

export function isApiKeyScope(value: unknown): value is ApiKeyScope {
  return (
    typeof value === 'string' &&
    (API_KEY_SCOPE_ALLOWLIST as readonly string[]).includes(value)
  );
}

/** Validate scopes accepted for new API-key creation or update. */
export function normalizeApiKeyScopeList(
  value: unknown,
  allowEmpty = false,
): string[] | null {
  if (
    !Array.isArray(value) ||
    value.length > MAX_API_KEY_SCOPES ||
    (!allowEmpty && value.length === 0)
  ) {
    return null;
  }

  const scopes: string[] = [];
  for (const scope of value) {
    if (
      !isApiKeyScope(scope) ||
      scope.length > MAX_API_KEY_SCOPE_LENGTH ||
      scope.trim() !== scope ||
      /\s/.test(scope)
    ) {
      return null;
    }
    scopes.push(scope);
  }

  return new Set(scopes).size === scopes.length ? scopes : null;
}

/**
 * Parse persisted scope metadata defensively. Unknown legacy scope names are
 * ignored rather than granted; malformed arrays fail closed.
 */
export function normalizeStoredApiKeyScopes(value: unknown): string[] | null {
  let parsed = value;
  if (typeof parsed === 'string') {
    try {
      parsed = JSON.parse(parsed) as unknown;
    } catch {
      return null;
    }
  }

  if (!Array.isArray(parsed) || parsed.length > MAX_API_KEY_SCOPES) {
    return null;
  }

  const rawScopes: string[] = [];
  for (const scope of parsed) {
    if (
      typeof scope !== 'string' ||
      scope.length === 0 ||
      scope.length > MAX_API_KEY_SCOPE_LENGTH ||
      scope.trim() !== scope ||
      /\s/.test(scope)
    ) {
      return null;
    }
    rawScopes.push(scope);
  }

  if (new Set(rawScopes).size !== rawScopes.length) return null;
  return rawScopes.filter(isApiKeyScope);
}

/**
 * read and write are compatibility aliases for memory.read and memory.write
 * respectively. Neither alias grants the other capability. Wildcard and
 * unknown scopes never grant access.
 */
export function apiKeyScopeAllows(
  grantedScopes: readonly string[],
  requiredScope: string,
): boolean {
  if (!isApiKeyScope(requiredScope)) return false;
  if (requiredScope === 'read' || requiredScope === 'memory.read') {
    return grantedScopes.includes('read') || grantedScopes.includes('memory.read');
  }
  if (requiredScope === 'write' || requiredScope === 'memory.write') {
    return grantedScopes.includes('write') || grantedScopes.includes('memory.write');
  }
  return false;
}

export function getRequiredApiKeyScopeForRequest(
  request: Pick<Request, 'url' | 'method'>,
): ApiKeyRouteScope | null {
  try {
    const url = new URL(request.url);
    const path = url.pathname.replace(/\/+$/, '') || '/';
    const method = request.method.toUpperCase();

    // Ask Debo currently performs retrieval only.
    if (path === '/api/chat') {
      return method === 'POST' ? 'memory.read' : null;
    }

    // UI actions currently expose only the registered memory-search capability.
    if (path === '/api/agent/ui-actions') {
      return method === 'POST' ? 'memory.read' : null;
    }

    if (/^\/api\/journal(?:\/[^/]+)?$/.test(path)) {
      const isCollection = path === '/api/journal';
      if (method === 'GET' || method === 'HEAD') return 'memory.read';
      if (isCollection && method === 'POST') return 'memory.write';
      if (!isCollection && method === 'PUT') {
        return 'memory.write';
      }
    }

    // Key management, workspace administration, OAuth client management,
    // privacy export/purge, and all future routes are intentionally excluded.
    return null;
  } catch {
    return null;
  }
}
