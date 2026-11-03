import { ForbiddenError, UnauthorizedError } from '@debo/types';
import type { TenantContext, TenantRole } from '@debo/types';
import { ROLE_HIERARCHY } from '@debo/permissions';
import { and, eq } from 'drizzle-orm';
import type { DeboDatabase } from '@debo/db';
import { userSessions, workspaceMembers } from '@debo/db';
import { DeboApiKeyService } from './api-keys';
import { OAuthTokenService } from './oauth/token-service';
import { getRequiredOAuthScopesForRequest } from './oauth/scope-policy';
import { findExactlyOneWorkspaceMembership } from './membership';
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
   * Authenticates a session without requiring an active workspace. This is
   * intentionally separate from tenant resolution so a user can recover by
   * explicitly switching workspaces when the session has ambiguous context.
   */
  async resolveSessionIdentity(
    req: Request,
  ): Promise<{ sessionId: string; userId: string; activeWorkspaceId: string | null }> {
    const authHeader = (req.headers.get('Authorization') || req.headers.get('authorization') || '').trim();
    const apiKeyHeader = (req.headers.get('x-api-key') || '').trim();
    const cookieHeader = req.headers.get('cookie') || '';
    let sessionToken = '';

    if (apiKeyHeader) {
      throw new UnauthorizedError('Session authentication required');
    }

    if (authHeader) {
      const bearerMatch = authHeader.match(/^Bearer\s+(.+)$/i);
      if (bearerMatch) {
        const token = bearerMatch[1]!.trim();
        if (token.startsWith('debo_live_') || token.startsWith('debo_oat_')) {
          throw new UnauthorizedError('Session authentication required');
        }
      }
    }

    if (cookieHeader) {
      const match = cookieHeader.match(/(?:^|;\s*)(?:(?:__Secure-|__Host-))?better-auth\.session_token=([^;]+)/);
      if (match?.[1]) {
        try {
          sessionToken = decodeURIComponent(match[1]);
        } catch {
          throw new UnauthorizedError('Authentication required: invalid session cookie');
        }
      }
    }

    if (!sessionToken && authHeader) {
      const bearerMatch = authHeader.match(/^Bearer\s+(.+)$/i);
      if (bearerMatch) {
        const token = bearerMatch[1]!.trim();
        if (token && !token.startsWith('debo_live_') && !token.startsWith('debo_oat_')) {
          sessionToken = token;
        }
      }
    }

    if (!sessionToken) {
      throw new UnauthorizedError('Authentication required: provide a valid session');
    }

    const [sess] = await this.db
      .select()
      .from(userSessions)
      .where(eq(userSessions.token, sessionToken))
      .limit(1);

    if (!sess || sess.expiresAt.getTime() <= Date.now()) {
      throw new UnauthorizedError('Authentication required: invalid or expired session');
    }

    return {
      sessionId: sess.id,
      userId: sess.userId,
      activeWorkspaceId: sess.activeWorkspaceId,
    };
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
    const authHeader = (req.headers.get('Authorization') || req.headers.get('authorization') || '').trim();
    const apiKeyHeader = (req.headers.get('x-api-key') || '').trim();

    let rawKey = '';
    let rawOAuthToken = '';
    if (apiKeyHeader) {
      rawKey = apiKeyHeader;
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

    // 3. Authenticate the session independently from workspace selection.
    const session = await this.resolveSessionIdentity(req);
    let activeWorkspaceId = session.activeWorkspaceId;
    let member: typeof workspaceMembers.$inferSelect | undefined;

    if (activeWorkspaceId) {
      member = await findExactlyOneWorkspaceMembership(this.db, activeWorkspaceId, session.userId) ?? undefined;
      if (!member) {
        throw new ForbiddenError('Active workspace membership is missing or ambiguous');
      }
    } else {
      // Never select an arbitrary tenant from an unordered membership query.
      // Auto-select only when the authenticated user has exactly one membership.
      const memberships = await this.db
        .select()
        .from(workspaceMembers)
        .where(eq(workspaceMembers.userId, session.userId))
        .limit(2);

      if (memberships.length > 1) {
        throw new ForbiddenError('Active workspace selection required');
      }

      const [m] = memberships;
      if (m) {
        member = m;
        activeWorkspaceId = m.workspaceId;
        // Cache the unambiguous default; failure does not change this request's identity.
        try {
          await this.db
            .update(userSessions)
            .set({ activeWorkspaceId })
            .where(eq(userSessions.id, session.sessionId));
        } catch {
          // ignore cache update failure
        }
      }
    }

    if (!activeWorkspaceId || !member) {
      throw new ForbiddenError(
        `User '${session.userId}' is not a member of any workspace`,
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
      userId: session.userId,
      role,
    };
  }

  private hasMinimumRole(actual: TenantRole, required: TenantRole): boolean {
    return ROLE_HIERARCHY[actual] >= ROLE_HIERARCHY[required];
  }
}
