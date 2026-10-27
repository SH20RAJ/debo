import type { DeboDatabase } from '@debo/db';
import { oauthClients } from '@debo/db';
import { and, eq } from 'drizzle-orm';
import { sha256Hex, timingSafeEqualStrings } from '../hash';
import { generateRandomToken } from './crypto';
import type { OAuthClientRegistration, OAuthScope } from './types';
import { SUPPORTED_SCOPES } from './types';

const MAX_CLIENT_NAME_LENGTH = 100;
const MAX_CLIENT_DESCRIPTION_LENGTH = 500;
const MAX_CLIENT_URL_LENGTH = 2048;
const MAX_CLIENT_REDIRECT_URIS = 10;

export class OAuthClientRegistrationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'OAuthClientRegistrationError';
  }
}

function registrationError(message: string): never {
  throw new OAuthClientRegistrationError(message);
}

function normalizeOptionalHttpsUrl(value: unknown, field: string): string | null {
  if (value === undefined) return null;
  if (typeof value !== 'string') registrationError(field + ' must be a string');
  const normalized = value.trim();
  if (!normalized) return null;
  if (normalized.length > MAX_CLIENT_URL_LENGTH) {
    registrationError(field + ' must not exceed ' + MAX_CLIENT_URL_LENGTH + ' characters');
  }

  try {
    const parsed = new URL(normalized);
    if (parsed.protocol !== 'https:' || !parsed.hostname || parsed.username || parsed.password || normalized.includes('#')) {
      registrationError(field + ' must be an HTTPS URL without credentials or fragments');
    }
  } catch (error) {
    if (error instanceof OAuthClientRegistrationError) throw error;
    registrationError(field + ' must be a valid HTTPS URL');
  }

  return normalized;
}

export class OAuthClientService {
  constructor(private readonly db: DeboDatabase) {}

  /**
   * Registers a new OAuth client application.
   * Returns a safe client record and the plaintext secret (returned ONLY once upon creation).
   */
  async registerClient(params: OAuthClientRegistration): Promise<{
    client: Omit<typeof oauthClients.$inferSelect, 'secretHash'>;
    clientSecret?: string;
  }> {
    if (typeof params.name !== 'string') registrationError('Client name is required');
    const name = params.name.trim();
    if (!name) registrationError('Client name is required');
    if (name.length > MAX_CLIENT_NAME_LENGTH) {
      registrationError('Client name must not exceed ' + MAX_CLIENT_NAME_LENGTH + ' characters');
    }

    if (typeof params.workspaceId !== 'string' || !params.workspaceId.trim() ||
        typeof params.ownerUserId !== 'string' || !params.ownerUserId.trim()) {
      registrationError('Canonical workspace and owner identity are required');
    }

    if (!Array.isArray(params.redirectUris) ||
        params.redirectUris.length < 1 ||
        params.redirectUris.length > MAX_CLIENT_REDIRECT_URIS) {
      registrationError('Between 1 and ' + MAX_CLIENT_REDIRECT_URIS + ' redirect URIs are required');
    }

    const redirectUris: string[] = [];
    for (const uri of params.redirectUris) {
      if (typeof uri !== 'string' || !uri || uri.length > MAX_CLIENT_URL_LENGTH || uri.trim() !== uri) {
        registrationError('Each redirect URI must be a non-empty, bounded string');
      }
      if (uri.includes('*')) registrationError('Wildcards are not permitted in redirect URIs');

      let parsed: URL;
      try {
        parsed = new URL(uri);
      } catch {
        registrationError('Redirect URI must be an absolute URL');
      }
      if (parsed.username || parsed.password || uri.includes('#')) {
        registrationError('Redirect URIs must not contain credentials or fragments');
      }
      if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
        registrationError('Redirect URI must use HTTPS or loopback HTTP');
      }
      const loopback = ['localhost', '127.0.0.1', '[::1]'].includes(parsed.hostname.toLowerCase());
      if (parsed.protocol === 'http:' && !loopback) {
        registrationError('Plain HTTP redirect URIs are allowed only for loopback clients');
      }
      redirectUris.push(uri);
    }
    if (new Set(redirectUris).size !== redirectUris.length) {
      registrationError('Duplicate redirect URIs are not allowed');
    }

    if (params.description !== undefined && typeof params.description !== 'string') {
      registrationError('Client description must be a string');
    }
    const descriptionText = params.description?.trim() || '';
    if (descriptionText.length > MAX_CLIENT_DESCRIPTION_LENGTH) {
      registrationError('Client description must not exceed ' + MAX_CLIENT_DESCRIPTION_LENGTH + ' characters');
    }

    const logoUrl = normalizeOptionalHttpsUrl(params.logoUrl, 'logoUrl');
    const websiteUrl = normalizeOptionalHttpsUrl(params.websiteUrl, 'websiteUrl');

    if (params.allowedScopes !== undefined && !Array.isArray(params.allowedScopes)) {
      registrationError('Allowed scopes must be an array');
    }
    const requestedScopes = params.allowedScopes || [];
    if (requestedScopes.length > SUPPORTED_SCOPES.length) {
      registrationError('Too many OAuth scopes were requested');
    }
    if (requestedScopes.some((scope) => typeof scope !== 'string')) {
      registrationError('Every OAuth scope must be a string');
    }
    if (new Set(requestedScopes).size !== requestedScopes.length) {
      registrationError('Duplicate OAuth scopes are not allowed');
    }
    if (requestedScopes.some(scope => !SUPPORTED_SCOPES.includes(scope as OAuthScope))) {
      registrationError('Client requested an unsupported OAuth scope');
    }
    const scopes: string[] = requestedScopes.length > 0
      ? [...requestedScopes]
      : ['openid', 'profile', 'email'];

    if (params.isPublic !== undefined && typeof params.isPublic !== 'boolean') {
      registrationError('isPublic must be a boolean');
    }
    const isPublic = params.isPublic === true;

    const clientId = 'client_' + generateRandomToken('', 16);
    let clientSecret: string | undefined;
    let secretHash: string | null = null;

    if (!isPublic) {
      clientSecret = 'debo_sec_' + generateRandomToken('', 24);
      secretHash = await sha256Hex(clientSecret);
    }

    const now = new Date();
    const [client] = await this.db
      .insert(oauthClients)
      .values({
        id: clientId,
        name,
        description: descriptionText || null,
        logoUrl,
        websiteUrl,
        redirectUris,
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
      client: {
        id: client.id,
        name: client.name,
        description: client.description,
        logoUrl: client.logoUrl,
        websiteUrl: client.websiteUrl,
        redirectUris: client.redirectUris,
        allowedScopes: client.allowedScopes,
        workspaceId: client.workspaceId,
        ownerUserId: client.ownerUserId,
        isPublic: client.isPublic,
        createdAt: client.createdAt,
        updatedAt: client.updatedAt,
      },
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

  validateRequestedScopes(
    client: typeof oauthClients.$inferSelect,
    requestedScopes: string[],
  ): boolean {
    if (!Array.isArray(requestedScopes) || requestedScopes.length === 0) return false;
    if (new Set(requestedScopes).size !== requestedScopes.length) return false;
    if (!Array.isArray(client.allowedScopes)) return false;
    const allowed = new Set(client.allowedScopes.filter(scope => typeof scope === 'string'));
    return requestedScopes.every(scope => SUPPORTED_SCOPES.includes(scope as OAuthScope) && allowed.has(scope));
  }

  async listClients(
    workspaceId: string,
    ownerUserId?: string,
  ): Promise<Omit<typeof oauthClients.$inferSelect, 'secretHash'>[]> {
    if (!workspaceId.trim()) {
      throw new OAuthClientRegistrationError('A canonical workspace is required to list OAuth clients');
    }
    if (ownerUserId !== undefined && !ownerUserId.trim()) {
      throw new OAuthClientRegistrationError('A canonical owner is required when scoping OAuth clients');
    }

    const workspacePredicate = eq(oauthClients.workspaceId, workspaceId);
    const visibilityPredicate = ownerUserId
      ? and(workspacePredicate, eq(oauthClients.ownerUserId, ownerUserId))
      : workspacePredicate;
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
      .where(visibilityPredicate);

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
