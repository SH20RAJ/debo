import type { DeboDatabase } from '@debo/db';
import { oauthAuthorizationCodes } from '@debo/db';
import { and, eq, isNull } from 'drizzle-orm';
import { generateRandomToken, verifyPkceChallenge } from './crypto';

export interface CreateAuthorizationCodeParams {
  clientId: string;
  userId: string;
  workspaceId: string;
  redirectUri: string;
  scope: string;
  codeChallenge?: string;
  codeChallengeMethod?: string;
}

export interface ConsumeAuthorizationCodeParams {
  code: string;
  clientId: string;
  redirectUri: string;
  codeVerifier?: string;
  isClientPublic?: boolean;
}

export class OAuthCodeService {
  constructor(private readonly db: DeboDatabase) {}

  /**
   * Generates and stores a single-use authorization code with a 10-minute lifetime.
   */
  async createAuthorizationCode(params: CreateAuthorizationCodeParams): Promise<string> {
    const codeId = `code_${generateRandomToken('', 16)}`;
    const code = `debo_oac_${generateRandomToken('', 24)}`;
    const now = new Date();
    const expiresAt = new Date(now.getTime() + 10 * 60 * 1000); // 10 minutes

    await this.db.insert(oauthAuthorizationCodes).values({
      id: codeId,
      code,
      clientId: params.clientId,
      userId: params.userId,
      workspaceId: params.workspaceId,
      redirectUri: params.redirectUri,
      scope: params.scope,
      codeChallenge: params.codeChallenge || null,
      codeChallengeMethod: params.codeChallengeMethod || (params.codeChallenge ? 'S256' : null),
      expiresAt,
      usedAt: null,
      createdAt: now,
    });

    return code;
  }

  /**
   * Validates and atomically consumes a single-use authorization code.
   * Throws if expired, already used, or if PKCE verification fails.
   */
  async consumeAuthorizationCode(
    params: ConsumeAuthorizationCodeParams,
  ): Promise<typeof oauthAuthorizationCodes.$inferSelect> {
    const [codeRecord] = await this.db
      .select()
      .from(oauthAuthorizationCodes)
      .where(eq(oauthAuthorizationCodes.code, params.code))
      .limit(1);

    if (!codeRecord) {
      throw new Error('Invalid authorization code');
    }

    if (codeRecord.usedAt !== null) {
      throw new Error('Authorization code has already been consumed (replay detected)');
    }

    if (codeRecord.expiresAt.getTime() <= Date.now()) {
      throw new Error('Authorization code has expired');
    }

    if (codeRecord.clientId !== params.clientId) {
      throw new Error('Authorization code was not issued to this client');
    }

    if (codeRecord.redirectUri !== params.redirectUri) {
      throw new Error('redirect_uri does not match original authorization request');
    }

    // PKCE verification
    if (codeRecord.codeChallenge) {
      if (!params.codeVerifier) {
        throw new Error('code_verifier is required for PKCE authorization code');
      }

      const isValidPkce = await verifyPkceChallenge(
        params.codeVerifier,
        codeRecord.codeChallenge,
        codeRecord.codeChallengeMethod || 'S256',
      );

      if (!isValidPkce) {
        throw new Error('Invalid PKCE code_verifier');
      }
    } else if (params.isClientPublic) {
      throw new Error('PKCE code_challenge is mandatory for public clients');
    }

    // Atomically mark used
    const now = new Date();
    await this.db
      .update(oauthAuthorizationCodes)
      .set({ usedAt: now })
      .where(
        and(
          eq(oauthAuthorizationCodes.id, codeRecord.id),
          isNull(oauthAuthorizationCodes.usedAt),
        ),
      );

    return codeRecord;
  }
}
