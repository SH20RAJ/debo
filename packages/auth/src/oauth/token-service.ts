import type { DeboDatabase } from '@debo/db';
import { oauthTokens, users, workspaceMembers } from '@debo/db';
import { and, eq, isNull } from 'drizzle-orm';
import type { TenantContext, TenantRole } from '@debo/types';
import { sha256Hex } from '../hash';
import { generateRandomToken, signJwt } from './crypto';
import type { IdTokenPayload, TokenResponse, UserInfoResponse } from './types';

export interface IssueTokensParams {
  clientId: string;
  userId: string;
  workspaceId: string;
  scope: string;
  jwtSecret: string;
  issuer: string;
  nonce?: string;
}

export interface RefreshTokensParams {
  refreshToken: string;
  clientId: string;
  jwtSecret: string;
  issuer: string;
}

export class OAuthTokenService {
  constructor(private readonly db: DeboDatabase) {}

  /**
   * Issues Access Token, Refresh Token (if offline_access requested), and OIDC ID Token (if openid requested).
   */
  async issueTokens(params: IssueTokensParams): Promise<TokenResponse> {
    const tokenId = `tok_${generateRandomToken('', 16)}`;
    const accessToken = `debo_oat_${generateRandomToken('', 24)}`;
    const accessTokenHash = await sha256Hex(accessToken);

    const scopes = params.scope.split(' ').filter(Boolean);
    const hasOfflineAccess = scopes.includes('offline_access');
    const hasOpenId = scopes.includes('openid');

    let refreshToken: string | undefined;
    let refreshTokenHash: string | null = null;

    if (hasOfflineAccess) {
      refreshToken = `debo_ort_${generateRandomToken('', 24)}`;
      refreshTokenHash = await sha256Hex(refreshToken);
    }

    const now = new Date();
    const expiresIn = 3600; // 1 hour in seconds
    const expiresAt = new Date(now.getTime() + expiresIn * 1000);

    await this.db.insert(oauthTokens).values({
      id: tokenId,
      clientId: params.clientId,
      userId: params.userId,
      workspaceId: params.workspaceId,
      accessToken,
      accessTokenHash,
      refreshToken: refreshToken || null,
      refreshTokenHash,
      scope: params.scope,
      expiresAt,
      revokedAt: null,
      createdAt: now,
    });

    let idToken: string | undefined;

    if (hasOpenId) {
      const [user] = await this.db
        .select()
        .from(users)
        .where(eq(users.id, params.userId))
        .limit(1);

      const idPayload: IdTokenPayload = {
        iss: params.issuer,
        sub: params.userId,
        aud: params.clientId,
        exp: Math.floor(now.getTime() / 1000) + expiresIn,
        iat: Math.floor(now.getTime() / 1000),
        auth_time: Math.floor(now.getTime() / 1000),
        workspace_id: params.workspaceId,
      };

      if (params.nonce) {
        idPayload.nonce = params.nonce;
      }

      if (user) {
        if (scopes.includes('email')) {
          idPayload.email = user.email;
          idPayload.email_verified = Boolean(user.emailVerified);
        }
        if (scopes.includes('profile')) {
          idPayload.name = user.name || undefined;
          idPayload.picture = user.image || undefined;
        }
      }

      idToken = await signJwt(idPayload as unknown as Record<string, unknown>, params.jwtSecret);
    }

    const response: TokenResponse = {
      access_token: accessToken,
      token_type: 'Bearer',
      expires_in: expiresIn,
      scope: params.scope,
    };

    if (refreshToken) {
      response.refresh_token = refreshToken;
    }

    if (idToken) {
      response.id_token = idToken;
    }

    return response;
  }

  /**
   * Refreshes an access token using a valid refresh token with token rotation.
   */
  async refreshTokens(params: RefreshTokensParams): Promise<TokenResponse> {
    const rawRefresh = params.refreshToken.trim();
    const refreshHash = await sha256Hex(rawRefresh);

    const [existing] = await this.db
      .select()
      .from(oauthTokens)
      .where(
        and(
          eq(oauthTokens.refreshTokenHash, refreshHash),
          isNull(oauthTokens.revokedAt),
        ),
      )
      .limit(1);

    if (!existing) {
      throw new Error('Invalid or revoked refresh token');
    }

    if (existing.clientId !== params.clientId) {
      throw new Error('Refresh token was not issued to this client');
    }

    // Revoke previous token record (Token Rotation)
    const now = new Date();
    await this.db
      .update(oauthTokens)
      .set({ revokedAt: now })
      .where(eq(oauthTokens.id, existing.id));

    // Issue new token pair
    return this.issueTokens({
      clientId: existing.clientId,
      userId: existing.userId,
      workspaceId: existing.workspaceId,
      scope: existing.scope,
      jwtSecret: params.jwtSecret,
      issuer: params.issuer,
    });
  }

  /**
   * Deterministically verifies an OAuth Access Token and resolves its TenantContext.
   */
  async verifyAccessToken(
    rawToken: string,
  ): Promise<{
    valid: boolean;
    tenantContext: TenantContext;
    scope: string;
    clientId: string;
  } | null> {
    const token = rawToken.startsWith('Bearer ')
      ? rawToken.slice(7).trim()
      : rawToken.trim();

    if (!token.startsWith('debo_oat_')) {
      return null;
    }

    const tokenHash = await sha256Hex(token);
    const [record] = await this.db
      .select()
      .from(oauthTokens)
      .where(
        and(
          eq(oauthTokens.accessTokenHash, tokenHash),
          isNull(oauthTokens.revokedAt),
        ),
      )
      .limit(1);

    if (!record) {
      return null;
    }

    if (record.expiresAt.getTime() <= Date.now()) {
      return null;
    }

    // Resolve workspace membership role
    const [membership] = await this.db
      .select()
      .from(workspaceMembers)
      .where(
        and(
          eq(workspaceMembers.workspaceId, record.workspaceId),
          eq(workspaceMembers.userId, record.userId),
        ),
      )
      .limit(1);

    const role: TenantRole = (membership?.role as TenantRole) || 'member';

    return {
      valid: true,
      tenantContext: {
        workspaceId: record.workspaceId,
        userId: record.userId,
        role,
      },
      scope: record.scope,
      clientId: record.clientId,
    };
  }

  /**
   * RFC 7009 Token Revocation
   */
  async revokeToken(rawToken: string): Promise<boolean> {
    const token = rawToken.startsWith('Bearer ')
      ? rawToken.slice(7).trim()
      : rawToken.trim();

    if (!token) {
      return false;
    }

    const tokenHash = await sha256Hex(token);
    const now = new Date();

    await this.db
      .update(oauthTokens)
      .set({ revokedAt: now })
      .where(
        and(
          isNull(oauthTokens.revokedAt),
          token.startsWith('debo_ort_')
            ? eq(oauthTokens.refreshTokenHash, tokenHash)
            : eq(oauthTokens.accessTokenHash, tokenHash),
        ),
      );

    return true;
  }

  /**
   * OpenID Connect UserInfo resolver
   */
  async getUserInfo(
    userId: string,
    workspaceId: string,
    scope: string,
  ): Promise<UserInfoResponse> {
    const [user] = await this.db
      .select()
      .from(users)
      .where(eq(users.id, userId))
      .limit(1);

    const scopes = scope.split(' ').filter(Boolean);
    const response: UserInfoResponse = {
      sub: userId,
      workspace_id: workspaceId,
    };

    if (user) {
      if (scopes.includes('email')) {
        response.email = user.email;
        response.email_verified = Boolean(user.emailVerified);
      }
      if (scopes.includes('profile')) {
        response.name = user.name || undefined;
        response.picture = user.image || undefined;
      }
      if (user.updatedAt) {
        response.updated_at = Math.floor(user.updatedAt.getTime() / 1000);
      }
    }

    return response;
  }
}
