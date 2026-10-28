import type { TenantContext, TenantRole } from '@debo/types';
import { ROLE_HIERARCHY } from '@debo/permissions';
import { and, eq } from 'drizzle-orm';
import type { DeboDatabase } from '@debo/db';
import { workspaceMembers } from '@debo/db';
import { DeboApiKeyService } from './api-keys';
import { normalizeStoredApiKeyScopes } from './api-key-scope-policy';
import { sha256Hex, timingSafeEqualStrings } from './hash';
import { verifySignedToken } from './tokens';

export interface McpAuthContext extends TenantContext {
  /** Present only for first-party API-key credentials; undefined means a non-API-key credential. */
  apiKeyScopes?: string[];
}

export interface McpAuthApiKeyRecord {
  keyHash: string;
  scopes?: string[];
  workspaceId: string;
  userId: string;
  role?: string;
}

export interface McpAuthResolverOptions {
  secret?: string;
  db?: DeboDatabase;
  apiKeyService?: DeboApiKeyService;
  /** Static key fixtures must still be checked against canonical membership. */
  apiKeys?: McpAuthApiKeyRecord[];
  lookupKeyHash?: (hash: string) => Promise<TenantContext | null>;
  /** Resolves current canonical membership and returns the database-owned role. */
  lookupCanonicalIdentity?: (candidate: TenantContext) => Promise<TenantContext | null>;
  /** A custom credential resolver; its identity is still checked against canonical membership. */
  customResolver?: (authHeader: string | null) => Promise<TenantContext | null>;
}

const TENANT_ROLES: readonly TenantRole[] = Object.keys(ROLE_HIERARCHY) as TenantRole[];

function isTenantRole(role: unknown): role is TenantRole {
  return typeof role === 'string' && TENANT_ROLES.includes(role as TenantRole);
}

/**
 * Creates a fail-closed MCP authentication resolver.
 *
 * HMAC tokens authenticate the token envelope only. A signed workspace/user/role
 * claim is not canonical identity: every non-database credential path must be
 * re-bound to current workspace membership, and the role must come from that
 * canonical lookup. A secret-only resolver therefore rejects signed tokens.
 */
export function createMcpAuthResolver(options: McpAuthResolverOptions) {
  const apiKeyService = options.apiKeyService || (options.db ? new DeboApiKeyService(options.db) : null);

  const resolveCanonicalIdentity = async (
    candidate: TenantContext,
  ): Promise<TenantContext | null> => {
    if (
      typeof candidate?.workspaceId !== 'string' ||
      !candidate.workspaceId.trim() ||
      typeof candidate?.userId !== 'string' ||
      !candidate.userId.trim()
    ) {
      return null;
    }

    try {
      if (options.lookupCanonicalIdentity) {
        const resolved = await options.lookupCanonicalIdentity(candidate);
        if (
          !resolved ||
          resolved.workspaceId !== candidate.workspaceId ||
          resolved.userId !== candidate.userId ||
          !isTenantRole(resolved.role)
        ) {
          return null;
        }
        return {
          workspaceId: candidate.workspaceId,
          userId: candidate.userId,
          role: resolved.role,
        };
      }

      if (options.db) {
        const [member] = await options.db
          .select()
          .from(workspaceMembers)
          .where(
            and(
              eq(workspaceMembers.workspaceId, candidate.workspaceId),
              eq(workspaceMembers.userId, candidate.userId),
            ),
          )
          .limit(1);

        if (!member || !isTenantRole(member.role)) {
          return null;
        }

        return {
          workspaceId: candidate.workspaceId,
          userId: candidate.userId,
          role: member.role,
        };
      }
    } catch {
      // Database/lookup failure must never degrade into token-claim authorization.
      return null;
    }

    return null;
  };

  return async (authHeader: string | null): Promise<McpAuthContext | null> => {
    if (!authHeader) {
      return null;
    }

    const bearerMatch = authHeader.match(/^Bearer\s+(.+)$/i);
    const rawToken = (bearerMatch?.[1] ?? authHeader).trim();
    if (!rawToken) {
      return null;
    }

    // 1. HMAC tokens are envelopes only; resolve current membership and role.
    if (options.secret && rawToken.startsWith('debo_tok_')) {
      const signedClaims = await verifySignedToken(rawToken, options.secret);
      if (signedClaims) {
        const canonical = await resolveCanonicalIdentity(signedClaims);
        if (canonical) {
          return canonical;
        }
      }
    }

    // 2. Production Better Auth API keys are verified and membership-bound by the service.
    if (apiKeyService && rawToken.startsWith('debo_live_')) {
      try {
        const verified = await apiKeyService.verifyApiKey(rawToken);
        const scopes = normalizeStoredApiKeyScopes(verified.scopes);
        if (!scopes) return null;
        return {
          workspaceId: verified.workspaceId,
          userId: verified.userId,
          role: verified.role,
          apiKeyScopes: scopes,
        };
      } catch {
        return null;
      }
    }

    // 3. Static records and external hash lookups are not trusted as role authority.
    if (options.apiKeys && options.apiKeys.length > 0) {
      const hash = await sha256Hex(rawToken);
      const match = options.apiKeys.find((key) => timingSafeEqualStrings(key.keyHash, hash));
      if (match) {
        const candidate: TenantContext = {
          workspaceId: match.workspaceId,
          userId: match.userId,
          role: isTenantRole(match.role) ? match.role : 'member',
        };
        const canonical = await resolveCanonicalIdentity(candidate);
        const scopes = normalizeStoredApiKeyScopes(match.scopes ?? []);
        if (canonical && scopes) {
          return { ...canonical, apiKeyScopes: scopes };
        }
      }
    }

    if (options.lookupKeyHash) {
      const hash = await sha256Hex(rawToken);
      const candidate = await options.lookupKeyHash(hash);
      if (candidate) {
        const canonical = await resolveCanonicalIdentity(candidate);
        if (canonical) {
          return { ...canonical, apiKeyScopes: [] };
        }
      }
    }

    if (options.customResolver) {
      const candidate = await options.customResolver(authHeader);
      if (candidate) {
        const canonical = await resolveCanonicalIdentity(candidate);
        if (canonical) {
          return rawToken.startsWith('debo_live_')
            ? { ...canonical, apiKeyScopes: [] }
            : canonical;
        }
      }
    }

    // Strictly fail closed. Signed claims, prefixes and static role data are not identity.
    return null;
  };
}
