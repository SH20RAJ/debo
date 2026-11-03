import {
  createDeboAuth,
  DeboApiKeyService,
  DeboAuthMiddleware,
  DeboWorkspaceService,
  OAuthClientService,
  OAuthCodeService,
  OAuthConsentService,
  OAuthTokenService,
} from '@debo/auth';
import { DeboError } from '@debo/types';
import type { TenantContext, TenantRole } from '@debo/types';
import { getDb } from './db';

let authInstance: ReturnType<typeof createDeboAuth> | null = null;
let apiKeyServiceInstance: DeboApiKeyService | null = null;
let workspaceServiceInstance: DeboWorkspaceService | null = null;
let authMiddlewareInstance: DeboAuthMiddleware | null = null;
let oauthClientServiceInstance: OAuthClientService | null = null;
let oauthCodeServiceInstance: OAuthCodeService | null = null;
let oauthConsentServiceInstance: OAuthConsentService | null = null;
let oauthTokenServiceInstance: OAuthTokenService | null = null;

export function getAuth(): any {
  if (!authInstance) {
    const db = getDb();
    if (db) {
      const secret = process.env.BETTER_AUTH_SECRET ?? process.env.AUTH_SECRET;
      if (!secret || secret.length < 32) {
        throw new DeboError({
          code: 'DEGRADED_MODE',
          message: 'Authentication is not configured',
          statusCode: 503,
        });
      }

      authInstance = createDeboAuth(db, {
        secret,
        baseURL: process.env.BETTER_AUTH_URL,
      });
    }
  }
  return authInstance;
}

export function getApiKeyService(): DeboApiKeyService | null {
  if (!apiKeyServiceInstance) {
    const db = getDb();
    if (db) {
      apiKeyServiceInstance = new DeboApiKeyService(db);
    }
  }
  return apiKeyServiceInstance;
}

export function getWorkspaceService(): DeboWorkspaceService | null {
  if (!workspaceServiceInstance) {
    const db = getDb();
    if (db) {
      workspaceServiceInstance = new DeboWorkspaceService(db);
    }
  }
  return workspaceServiceInstance;
}

export function getAuthMiddleware(): DeboAuthMiddleware | null {
  if (!authMiddlewareInstance) {
    const db = getDb();
    if (db) {
      authMiddlewareInstance = new DeboAuthMiddleware(db);
    }
  }
  return authMiddlewareInstance;
}

export function getOAuthClientService(): OAuthClientService | null {
  if (!oauthClientServiceInstance) {
    const db = getDb();
    if (db) {
      oauthClientServiceInstance = new OAuthClientService(db);
    }
  }
  return oauthClientServiceInstance;
}

export function getOAuthCodeService(): OAuthCodeService | null {
  if (!oauthCodeServiceInstance) {
    const db = getDb();
    if (db) {
      oauthCodeServiceInstance = new OAuthCodeService(db);
    }
  }
  return oauthCodeServiceInstance;
}

export function getOAuthConsentService(): OAuthConsentService | null {
  if (!oauthConsentServiceInstance) {
    const db = getDb();
    if (db) {
      oauthConsentServiceInstance = new OAuthConsentService(db);
    }
  }
  return oauthConsentServiceInstance;
}

export function getOAuthTokenService(): OAuthTokenService | null {
  if (!oauthTokenServiceInstance) {
    const db = getDb();
    if (db) {
      oauthTokenServiceInstance = new OAuthTokenService(db);
    }
  }
  return oauthTokenServiceInstance;
}

/**
 * True only for an interactive browser session cookie without competing API-key
 * or bearer credentials. OAuth consent is a user interaction, not a machine API.
 */
export function hasBrowserSessionCredential(req: Pick<Request, 'headers'>): boolean {
  const cookieHeader = req.headers.get('cookie') || '';
  const hasSessionCookie = /(?:^|;\s*)(?:(?:__Secure-|__Host-))?better-auth\.session_token=[^;]+/.test(cookieHeader);
  if (!hasSessionCookie) return false;

  // Mirror DeboAuthMiddleware's credential precedence. A non-empty API key
  // wins and is verified without falling back to the cookie. A whitespace-only
  // value that survives header parsing trims empty and is treated as absent, so
  // the middleware falls back to the cookie and origin validation must remain enabled.
  const apiKeyHeader = (req.headers.get('x-api-key') || '').trim();
  if (apiKeyHeader) return false;

  // The resolver only consumes these exact Bearer token families. Unsupported
  // Authorization values fall through to session-cookie authentication and
  // therefore must not suppress the origin guard.
  const authorization = (req.headers.get('authorization') || req.headers.get('Authorization') || '').trim();
  const bearerMatch = authorization.match(/^Bearer\s+(.+)$/i);
  if (bearerMatch) {
    const token = bearerMatch[1]!.trim();
    if (token.startsWith('debo_live_') || token.startsWith('debo_oat_')) return false;
  }

  return true;
}

export interface VerifiedBrowserSessionIdentity {
  sessionId: string;
  userId: string;
}

/**
 * Resolves an interactive browser identity through Better Auth itself. Cookie
 * presence is only a routing hint: getSession verifies the cookie and forces a
 * database-backed lookup so a stale cookie cache cannot authorize discovery.
 */
export async function resolveVerifiedBrowserSessionIdentity(
  req: Request,
  authInstance?: ReturnType<typeof getAuth> | null,
): Promise<VerifiedBrowserSessionIdentity> {
  if (!hasBrowserSessionCredential(req)) {
    throw new DeboError({
      code: 'UNAUTHENTICATED',
      message: 'Interactive browser session required',
      statusCode: 401,
    });
  }

  let auth = authInstance;
  if (auth === undefined) {
    try {
      auth = getAuth();
    } catch {
      auth = null;
    }
  }
  if (!auth || !auth.api || typeof auth.api.getSession !== 'function') {
    throw new DeboError({
      code: 'DEGRADED_MODE',
      message: 'Authentication service is unavailable',
      statusCode: 503,
    });
  }

  let verified: unknown;
  try {
    verified = await auth.api.getSession({
      headers: req.headers,
      query: { disableCookieCache: true },
    });
  } catch {
    throw new DeboError({
      code: 'DEGRADED_MODE',
      message: 'Authentication service is unavailable',
      statusCode: 503,
    });
  }

  const verifiedRecord =
    verified !== null && typeof verified === 'object'
      ? verified as Record<string, unknown>
      : undefined;
  const session =
    verifiedRecord?.session !== null && typeof verifiedRecord?.session === 'object'
      ? verifiedRecord.session as Record<string, unknown>
      : undefined;
  const user =
    verifiedRecord?.user !== null && typeof verifiedRecord?.user === 'object'
      ? verifiedRecord.user as Record<string, unknown>
      : undefined;
  const sessionId = session?.id;
  const sessionUserId = session?.userId;
  const userId = user?.id;
  if (
    typeof sessionId !== 'string' ||
    !sessionId.trim() ||
    typeof sessionUserId !== 'string' ||
    !sessionUserId.trim() ||
    typeof userId !== 'string' ||
    !userId.trim() ||
    sessionUserId !== userId
  ) {
    throw new DeboError({
      code: 'UNAUTHENTICATED',
      message: 'Authentication required: invalid or expired session',
      statusCode: 401,
    });
  }

  return { sessionId, userId };
}

/**
 * Resolve a tenant only from an interactive browser session. The general
 * resolver remains available for resource APIs that intentionally accept keys.
 */
export async function resolveBrowserSessionTenantContext(
  req: Request,
  options: { requiredScope?: string; requiredRole?: TenantRole } = {},
): Promise<TenantContext> {
  if (!hasBrowserSessionCredential(req)) {
    throw new DeboError({
      code: 'UNAUTHENTICATED',
      message: 'Interactive browser session required',
      statusCode: 401,
    });
  }
  return resolveTenantContext(req, options);
}

/**
 * Resolve tenant identity only from a database-verified API key or session.
 * Missing database/auth configuration fails closed; token prefixes and cookie
 * presence are never proof of identity.
 */
export async function resolveTenantContext(
  req: Request,
  options: { requiredScope?: string; requiredRole?: TenantRole } = {},
): Promise<TenantContext> {
  const authHeader = (req.headers.get('authorization') || req.headers.get('Authorization') || '').trim();
  const apiKeyHeader = (req.headers.get('x-api-key') || '').trim();
  const cookieHeader = req.headers.get('cookie') || '';
  if (!apiKeyHeader && !authHeader && !cookieHeader.includes('better-auth.session_token')) {
    throw new DeboError({
      code: 'UNAUTHENTICATED',
      message: 'Authentication required: provide a valid API key or session',
      statusCode: 401,
    });
  }

  const middleware = getAuthMiddleware();
  if (!middleware) {
    throw new DeboError({
      code: 'DEGRADED_MODE',
      message: 'Authentication service is unavailable',
      statusCode: 503,
    });
  }

  return middleware.resolveTenantContext(req, options);
}
