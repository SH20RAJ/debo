import { ForbiddenError, UnauthorizedError } from '@debo/types';
import type { TenantContext, TenantRole } from '@debo/types';
import { and, eq } from 'drizzle-orm';
import type { DeboDatabase } from '@debo/db';
import { userSessions, workspaceMembers } from '@debo/db';
import { DeboApiKeyService } from './api-keys';
import { OAuthTokenService } from './oauth/token-service';
import { getRequiredOAuthScopesForRequest } from './oauth/scope-policy';
import { apiKeyScopeAllows, getRequiredApiKeyScopeForRequest } from './api-key-scope-policy';

export interface ResolveAuthOptions {
  requiredScope?: string;
  requiredRole?: TenantRole;
}

export class DeboAuthMiddleware {
  private readonly apiKeyService: DeboApiKeyService;
  private readonly oauthTokenService: OAuthTokenService;

  constructor(private readonly db: DeboDatabase) {
    this.apiKeyService = new DeboApiKeyService(db);
    this.oauthTokenService = new OAuthTokenService(db);
  }

  /**
   * Deterministically resolves TenantContext from either:
   * 1. API key ('x-api-key' or 'Authorization: Bearer debo_live_...')
   * 2. OAuth 2.0 Bearer access token ('Authorization: Bearer debo_oat_...')
   * 3. Session cookie
   *
   * PREVENTS caller-controlled forgeable parameters (e.g. query params or headers like 'x-workspace-id').
   */
  async resolveTenantContext(
    req: Request,
    options: ResolveAuthOptions = {},
  ): Promise<TenantContext> {
    const authHeader = req.headers.get('Authorization') || '';
    const apiKeyHeader = req.headers.get('x-api-key') || '';

    let rawKey = '';
    let rawOAuthToken = '';
    if (apiKeyHeader) {
      rawKey = apiKeyHeader.trim();
    } else if (authHeader.startsWith('Bearer ')) {
      const token = authHeader.replace(/^Bearer\s+/i, '').trim();
      // Check if it's an API key format, OAuth token, or session token
      if (token.startsWith('debo_live_')) {
        rawKey = token;
      } else if (token.startsWith('debo_oat_')) {
        rawOAuthToken = token;
      }
    }

    // 1. Authenticate via API Key
    if (rawKey) {
      const routeScope = getRequiredApiKeyScopeForRequest(req);
      if (!routeScope) {
        throw new ForbiddenError('API keys are not permitted for this endpoint');
      }

      const verified = await this.apiKeyService.verifyApiKey(rawKey, routeScope);
      if (
        options.requiredScope &&
        !apiKeyScopeAllows(verified.scopes, options.requiredScope)
      ) {
        throw new ForbiddenError(`API key missing required scope '${options.requiredScope}'.`);
      }

      // Validate required role if specified
      if (options.requiredRole && !this.hasMinimumRole(verified.role, options.requiredRole)) {
        throw new ForbiddenError(
          `Insufficient role: required '${options.requiredRole}', granted '${verified.role}'`,
        );
      }

      return {
        workspaceId: verified.workspaceId,
        userId: verified.userId,
        role: verified.role,
      };
    }

    // 2. Authenticate via OAuth 2.0 Access Token
    if (rawOAuthToken) {
      const verified = await this.oauthTokenService.verifyAccessToken(rawOAuthToken);
      if (!verified) {
        throw new UnauthorizedError('Invalid or expired OAuth access token');
      }

      // OAuth bearer tokens are not general-purpose sessions. Every route must
      // have an explicit path + method policy; unknown endpoints fail closed.
      const routeScopes = getRequiredOAuthScopesForRequest(req);
      if (!routeScopes) {
        throw new ForbiddenError('OAuth access tokens are not permitted for this endpoint');
      }

      // Route-required scopes are mandatory. A route-level requiredScope can add
      // a further capability, but can never replace or bypass the route policy.
      const requiredScopes = new Set<string>([
        ...routeScopes,
        ...(options.requiredScope ? [options.requiredScope] : []),
      ]);
      const grantedScopes = new Set(verified.scope.split(/\s+/).filter(Boolean));
      for (const requiredScope of requiredScopes) {
        if (!grantedScopes.has(requiredScope)) {
          throw new ForbiddenError(`Missing required scope: '${requiredScope}'`);
        }
      }

      if (options.requiredRole && !this.hasMinimumRole(verified.tenantContext.role, options.requiredRole)) {
        throw new ForbiddenError(
          `Insufficient role: required '${options.requiredRole}', granted '${verified.tenantContext.role}'`,
        );
      }

      return verified.tenantContext;
    }

    // 2. Authenticate via Session Token
    const cookieHeader = req.headers.get('cookie') || '';
    let sessionToken = '';

    // Extract Better Auth session token or Bearer token
    if (authHeader.startsWith('Bearer ')) {
      sessionToken = authHeader.replace(/^Bearer\s+/i, '').trim();
    } else if (cookieHeader) {
      const match = cookieHeader.match(/better-auth\.session_token=([^;]+)/);
      if (match && match[1]) {
        sessionToken = decodeURIComponent(match[1]);
      }
    }

    if (!sessionToken) {
      throw new UnauthorizedError('Authentication required: provide a valid API key or session');
    }

    // Look up session in DB
    const [sess] = await this.db
      .select()
      .from(userSessions)
      .where(eq(userSessions.token, sessionToken))
      .limit(1);

    if (!sess) {
      throw new UnauthorizedError('Invalid or expired session');
    }

    if (sess.expiresAt.getTime() < Date.now()) {
      throw new UnauthorizedError('Session has expired');
    }

    let activeWorkspaceId = sess.activeWorkspaceId;
    let member: typeof workspaceMembers.$inferSelect | undefined;

    if (activeWorkspaceId) {
      const [m] = await this.db
        .select()
        .from(workspaceMembers)
        .where(
          and(
            eq(workspaceMembers.workspaceId, activeWorkspaceId),
            eq(workspaceMembers.userId, sess.userId),
          ),
        )
        .limit(1);
      member = m;
    } else {
      // Find the user's default workspace
      const [m] = await this.db
        .select()
        .from(workspaceMembers)
        .where(eq(workspaceMembers.userId, sess.userId))
        .limit(1);

      if (m) {
        member = m;
        activeWorkspaceId = m.workspaceId;
        // Optionally update the session cache
        try {
          await this.db
            .update(userSessions)
            .set({ activeWorkspaceId })
            .where(eq(userSessions.id, sess.id));
        } catch {
          // ignore cache update failure
        }
      }
    }

    if (!activeWorkspaceId || !member) {
      throw new ForbiddenError(
        `User '${sess.userId}' is not a member of any workspace`,
      );
    }

    const role = member.role as TenantRole;

    if (options.requiredRole && !this.hasMinimumRole(role, options.requiredRole)) {
      throw new ForbiddenError(
        `Insufficient role: required '${options.requiredRole}', granted '${role}'`,
      );
    }

    return {
      workspaceId: activeWorkspaceId,
      userId: sess.userId,
      role,
    };
  }

  private hasMinimumRole(actual: TenantRole, required: TenantRole): boolean {
    const hierarchy: Record<TenantRole, number> = {
      guest: 0,
      member: 1,
      admin: 2,
      owner: 3,
    };
    return (hierarchy[actual] ?? 0) >= (hierarchy[required] ?? 0);
  }
}
