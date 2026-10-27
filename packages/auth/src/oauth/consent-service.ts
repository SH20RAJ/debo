import type { DeboDatabase } from '@debo/db';
import { oauthConsents, oauthTokens } from '@debo/db';
import { and, eq, sql } from 'drizzle-orm';
import { generateRandomToken } from './crypto';
import { SUPPORTED_SCOPES } from './types';
import type { OAuthScope } from './types';

export class OAuthConsentService {
  constructor(private readonly db: DeboDatabase) {}

  /**
   * Checks whether the user has already consented to all requested scopes for this client in this workspace.
   */
  async hasConsent(
    userId: string,
    clientId: string,
    workspaceId: string,
    requestedScopes: string[],
  ): Promise<boolean> {
    const [consent] = await this.db
      .select()
      .from(oauthConsents)
      .where(
        and(
          eq(oauthConsents.userId, userId),
          eq(oauthConsents.clientId, clientId),
          eq(oauthConsents.workspaceId, workspaceId),
        ),
      )
      .limit(1);

    if (!consent) {
      return false;
    }

    const granted = (consent.grantedScopes as string[]) || [];
    return requestedScopes.every(scope => granted.includes(scope));
  }

  /**
   * Records or updates user consent.
   */
  async grantConsent(
    userId: string,
    clientId: string,
    workspaceId: string,
    scopes: string[],
  ): Promise<typeof oauthConsents.$inferSelect> {
    if (
      !Array.isArray(scopes) ||
      scopes.length === 0 ||
      new Set(scopes).size !== scopes.length ||
      scopes.some(scope => !SUPPORTED_SCOPES.includes(scope as OAuthScope))
    ) {
      throw new Error('OAuth consent scopes must be a non-empty, unique supported scope set');
    }

    const now = new Date();
    const consentId = `cst_${generateRandomToken('', 16)}`;
    const [consent] = await this.db
      .insert(oauthConsents)
      .values({
        id: consentId,
        clientId,
        userId,
        workspaceId,
        grantedScopes: scopes,
        createdAt: now,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: [oauthConsents.userId, oauthConsents.clientId, oauthConsents.workspaceId],
        set: {
          grantedScopes: sql`(
            SELECT COALESCE(jsonb_agg(merged.scope), '[]'::jsonb)
            FROM (
              SELECT DISTINCT candidate.scope
              FROM jsonb_array_elements_text(
                (CASE
                  WHEN jsonb_typeof(${oauthConsents.grantedScopes}) = 'array'
                    THEN ${oauthConsents.grantedScopes}
                  ELSE '[]'::jsonb
                END) || ${JSON.stringify(scopes)}::jsonb
              ) AS candidate(scope)
              WHERE candidate.scope IN ('openid', 'profile', 'email', 'offline_access', 'memory:read', 'memory:write')
            ) AS merged
          )`,
          updatedAt: now,
        },
      })
      .returning();

    if (!consent) {
      throw new Error('Failed to persist OAuth consent');
    }
    return consent;
  }

  /**
   * Revokes all user consent for a client.
   */
  async revokeConsent(
    userId: string,
    clientId: string,
    workspaceId: string,
  ): Promise<boolean> {
    // Neon HTTP does not provide interactive transactions. Keep token revocation
    // and consent removal in one PostgreSQL statement so both effects commit or
    // roll back together. The token service also checks canonical consent during
    // verification/refresh to close races with token issuance.
    const revokedAt = new Date();
    await this.db.execute(sql`
      WITH revoked_tokens AS (
        UPDATE ${oauthTokens}
        SET revoked_at = ${revokedAt}
        WHERE user_id = ${userId}
          AND client_id = ${clientId}
          AND workspace_id = ${workspaceId}
          AND revoked_at IS NULL
        RETURNING id
      )
      DELETE FROM ${oauthConsents}
      WHERE user_id = ${userId}
        AND client_id = ${clientId}
        AND workspace_id = ${workspaceId}
    `);

    return true;
  }
}
