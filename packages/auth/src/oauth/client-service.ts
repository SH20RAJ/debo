import type { DeboDatabase } from '@debo/db';
import { oauthClients } from '@debo/db';
import { and, eq } from 'drizzle-orm';
import { sha256Hex, timingSafeEqualStrings } from '../hash';
import { generateRandomToken } from './crypto';
import type { OAuthClientRegistration, OAuthScope } from './types';
import { SUPPORTED_SCOPES } from './types';

export class OAuthClientService {
  constructor(private readonly db: DeboDatabase) {}

  /**
   * Registers a new OAuth client application.
   * Returns the client record and the plaintext secret (returned ONLY once upon creation).
   */
  async registerClient(params: OAuthClientRegistration): Promise<{
    client: typeof oauthClients.$inferSelect;
    clientSecret?: string;
  }> {
    if (!params.name || params.name.trim().length === 0) {
      throw new Error('Client name is required');
    }

    if (!params.redirectUris || params.redirectUris.length === 0) {
      throw new Error('At least one redirect URI is required');
    }

    // Prohibit wildcards in redirect URIs
    for (const uri of params.redirectUris) {
      if (uri.includes('*')) {
        throw new Error(`Wildcards are not permitted in redirect URI: ${uri}`);
      }
      try {
        const parsed = new URL(uri);
        if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
          throw new Error(`Invalid protocol in redirect URI: ${uri}`);
        }
      } catch {
        throw new Error(`Invalid redirect URI format: ${uri}`);
      }
    }

    const scopes: string[] = params.allowedScopes && params.allowedScopes.length > 0
      ? params.allowedScopes.filter(s => SUPPORTED_SCOPES.includes(s as OAuthScope))
      : ['openid', 'profile', 'email'];

    const clientId = `client_${generateRandomToken('', 16)}`;
    const isPublic = Boolean(params.isPublic);

    let clientSecret: string | undefined;
    let secretHash: string | null = null;

    if (!isPublic) {
      clientSecret = `debo_sec_${generateRandomToken('', 24)}`;
      secretHash = await sha256Hex(clientSecret);
    }

    const now = new Date();
    const [client] = await this.db
      .insert(oauthClients)
      .values({
        id: clientId,
        name: params.name.trim(),
        description: params.description?.trim() || null,
        logoUrl: params.logoUrl?.trim() || null,
        websiteUrl: params.websiteUrl?.trim() || null,
        redirectUris: params.redirectUris,
        allowedScopes: scopes,
        workspaceId: params.workspaceId,
        ownerUserId: params.ownerUserId,
        isPublic,
        secretHash,
        createdAt: now,
        updatedAt: now,
      })
      .returning();

    if (!client) {
      throw new Error('Failed to create OAuth client');
    }

    return {
      client,
      clientSecret,
    };
  }

  async getClient(clientId: string): Promise<typeof oauthClients.$inferSelect | null> {
    const [client] = await this.db
      .select()
      .from(oauthClients)
      .where(eq(oauthClients.id, clientId))
      .limit(1);

    return client || null;
  }

  async verifyClientSecret(
    clientId: string,
    clientSecret?: string,
  ): Promise<{ valid: boolean; client: typeof oauthClients.$inferSelect | null }> {
    const client = await this.getClient(clientId);
    if (!client) {
      return { valid: false, client: null };
    }

    if (client.isPublic) {
      return { valid: true, client };
    }

    if (!clientSecret || !client.secretHash) {
      return { valid: false, client };
    }

    const hashedInput = await sha256Hex(clientSecret);
    const valid = timingSafeEqualStrings(hashedInput, client.secretHash);

    return { valid, client };
  }

  validateRedirectUri(
    client: typeof oauthClients.$inferSelect,
    requestedUri: string,
  ): boolean {
    const uris = client.redirectUris as string[];
    return uris.includes(requestedUri);
  }

  async listClients(
    workspaceId: string,
  ): Promise<Omit<typeof oauthClients.$inferSelect, 'secretHash'>[]> {
    const clients = await this.db
      .select({
        id: oauthClients.id,
        name: oauthClients.name,
        description: oauthClients.description,
        logoUrl: oauthClients.logoUrl,
        websiteUrl: oauthClients.websiteUrl,
        redirectUris: oauthClients.redirectUris,
        allowedScopes: oauthClients.allowedScopes,
        workspaceId: oauthClients.workspaceId,
        ownerUserId: oauthClients.ownerUserId,
        isPublic: oauthClients.isPublic,
        createdAt: oauthClients.createdAt,
        updatedAt: oauthClients.updatedAt,
      })
      .from(oauthClients)
      .where(eq(oauthClients.workspaceId, workspaceId));

    return clients;
  }

  async deleteClient(clientId: string, workspaceId: string): Promise<boolean> {
    await this.db
      .delete(oauthClients)
      .where(
        and(
          eq(oauthClients.id, clientId),
          eq(oauthClients.workspaceId, workspaceId),
        ),
      );

    return true;
  }
}
