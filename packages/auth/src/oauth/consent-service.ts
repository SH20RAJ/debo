import type { DeboDatabase } from '@debo/db';
import { oauthConsents, oauthTokens } from '@debo/db';
import { and, eq, sql } from 'drizzle-orm';
import { generateRandomToken } from './crypto';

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
    const [existing] = await this.db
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

    const now = new Date();

    if (existing) {
      const mergedScopes = Array.from(
        new Set([...(existing.grantedScopes as string[]), ...scopes]),
      );

      const [updated] = await this.db
        .update(oauthConsents)
        .set({
          grantedScopes: mergedScopes,
          updatedAt: now,
        })
        .where(eq(oauthConsents.id, existing.id))
        .returning();

      if (!updated) {
        throw new Error('Failed to update OAuth consent');
      }

      return updated;
    }

    const consentId = `cst_${generateRandomToken('', 16)}`;
    const [created] = await this.db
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
      .returning();

    if (!created) {
      throw new Error('Failed to create OAuth consent');
    }

    return created;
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
