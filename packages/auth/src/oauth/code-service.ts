import type { DeboDatabase } from '@debo/db';
import { oauthAuthorizationCodes } from '@debo/db';
import { and, eq, gt, isNull } from 'drizzle-orm';
import { sha256Hex } from '../hash';
import { generateRandomToken, verifyPkceChallenge } from './crypto';

export interface CreateAuthorizationCodeParams {
  clientId: string;
  userId: string;
  workspaceId: string;
  redirectUri: string;
  scope: string;
  codeChallenge: string;
  codeChallengeMethod: string;
  nonce?: string;
}

export interface ConsumeAuthorizationCodeParams {
  code: string;
  clientId: string;
  redirectUri: string;
  codeVerifier?: string;
}

export class OAuthCodeService {
  constructor(private readonly db: DeboDatabase) {}

  /** Generates and stores only a SHA-256 hash of a single-use code with a 10-minute lifetime. */
  async createAuthorizationCode(params: CreateAuthorizationCodeParams): Promise<string> {
    if (params.codeChallengeMethod !== 'S256' || !/^[A-Za-z0-9_-]{43}$/.test(params.codeChallenge)) {
      throw new Error('PKCE S256 code_challenge is required');
    }
    if (params.nonce && params.nonce.length > 1024) throw new Error('OIDC nonce is too long');
    const codeId = 'code_' + generateRandomToken('', 16);
    const code = 'debo_oac_' + generateRandomToken('', 24);
    const codeHash = await sha256Hex(code);
    const now = new Date();
    const expiresAt = new Date(now.getTime() + 10 * 60 * 1000);
    await this.db.insert(oauthAuthorizationCodes).values({
      id: codeId,
      codeHash,
      clientId: params.clientId,
      userId: params.userId,
      workspaceId: params.workspaceId,
      redirectUri: params.redirectUri,
      scope: params.scope,
      codeChallenge: params.codeChallenge,
      codeChallengeMethod: 'S256',
      nonce: params.nonce || null,
      expiresAt,
      usedAt: null,
      createdAt: now,
    });
    return code;
  }

  /** Validates bindings and atomically consumes a one-time authorization code. */
  async consumeAuthorizationCode(params: ConsumeAuthorizationCodeParams): Promise<typeof oauthAuthorizationCodes.$inferSelect> {
    if (!params.code.startsWith('debo_oac_') || params.code.length > 128) throw new Error('Invalid authorization code');
    if (!/^[A-Za-z0-9._~-]{43,128}$/.test(params.codeVerifier || '')) {
      throw new Error('A valid PKCE code_verifier is required');
    }
    const codeHash = await sha256Hex(params.code);
    const [codeRecord] = await this.db
      .select()
      .from(oauthAuthorizationCodes)
      .where(eq(oauthAuthorizationCodes.codeHash, codeHash))
      .limit(1);
    if (!codeRecord) throw new Error('Invalid authorization code');
    if (codeRecord.usedAt !== null) throw new Error('Authorization code has already been consumed (replay detected)');
    if (codeRecord.expiresAt.getTime() <= Date.now()) throw new Error('Authorization code has expired');
    if (codeRecord.clientId !== params.clientId) throw new Error('Authorization code was not issued to this client');
    if (codeRecord.redirectUri !== params.redirectUri) throw new Error('redirect_uri does not match original authorization request');
    if (!codeRecord.codeChallenge || codeRecord.codeChallengeMethod !== 'S256') {
      throw new Error('Authorization code does not have valid PKCE binding');
    }
    const validPkce = await verifyPkceChallenge(params.codeVerifier!, codeRecord.codeChallenge, 'S256');
    if (!validPkce) throw new Error('Invalid PKCE code_verifier');

    const now = new Date();
    const [consumedRecord] = await this.db
      .update(oauthAuthorizationCodes)
      .set({ usedAt: now })
      .where(and(
        eq(oauthAuthorizationCodes.id, codeRecord.id),
        eq(oauthAuthorizationCodes.clientId, params.clientId),
        eq(oauthAuthorizationCodes.redirectUri, params.redirectUri),
        isNull(oauthAuthorizationCodes.usedAt),
        gt(oauthAuthorizationCodes.expiresAt, now),
      ))
      .returning();
    if (!consumedRecord) throw new Error('Authorization code has already been consumed or expired (replay detected)');
    return consumedRecord;
  }
}
