import type { DeboDatabase } from '@debo/db';
import { oauthConsents, oauthTokens } from '@debo/db';
import { and, eq, isNull } from 'drizzle-orm';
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
    // Revoke persisted credentials first. If this fails, keep consent in place so
    // the caller can retry; deleting consent must never leave refreshable tokens.
    const revokedAt = new Date();
    await this.db
      .update(oauthTokens)
      .set({ revokedAt })
      .where(and(
        eq(oauthTokens.userId, userId),
        eq(oauthTokens.clientId, clientId),
        eq(oauthTokens.workspaceId, workspaceId),
        isNull(oauthTokens.revokedAt),
      ));

    // Token verification also checks current consent, so deletion immediately
    // invalidates any token that races with this update or remains in an old row.
    await this.db
      .delete(oauthConsents)
      .where(
        and(
          eq(oauthConsents.userId, userId),
          eq(oauthConsents.clientId, clientId),
          eq(oauthConsents.workspaceId, workspaceId),
        ),
      );

    return true;
  }
}
