import type { DeboDatabase } from '@debo/db';
import { oauthConsents, oauthTokens, users, workspaceMembers } from '@debo/db';
import { and, eq, gt, isNull } from 'drizzle-orm';
import { ROLE_HIERARCHY } from '@debo/permissions';
import type { TenantContext, TenantRole } from '@debo/types';
import { sha256Hex } from '../hash';
import { generateRandomToken, signRs256Jwt, verifyRs256Jwt } from './crypto';
import type { OAuthPublicSigningJwk } from './crypto';
import type { IdTokenPayload, TokenResponse, UserInfoResponse, OAuthScope } from './types';
import { SUPPORTED_SCOPES } from './types';

const ACCESS_TOKEN_TTL_MS = 60 * 60 * 1000;
const REFRESH_TOKEN_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const VALID_TENANT_ROLES: readonly TenantRole[] = Object.keys(ROLE_HIERARCHY) as TenantRole[];

export interface IssueTokensParams {
  clientId: string;
  userId: string;
  workspaceId: string;
  scope: string;
  signingPrivateKeyPem: string;
  signingPublicJwk: OAuthPublicSigningJwk;
  issuer: string;
  nonce?: string;
}

export interface RefreshTokensParams {
  refreshToken: string;
  clientId: string;
  signingPrivateKeyPem: string;
  signingPublicJwk: OAuthPublicSigningJwk;
  issuer: string;
}

export class OAuthTokenService {
  constructor(private readonly db: DeboDatabase) {}

  /**
   * A token is usable only while the canonical per-user, per-workspace consent row
   * still grants every scope embedded in that token. This makes consent revocation
   * effective for already-issued access and refresh tokens, not only future grants.
   */
  private async getCurrentConsentId(
    userId: string,
    clientId: string,
    workspaceId: string,
    scopes: readonly string[],
  ): Promise<string | null> {
    if (
      scopes.length === 0 ||
      new Set(scopes).size !== scopes.length ||
      scopes.some(scope => !SUPPORTED_SCOPES.includes(scope as OAuthScope))
    ) {
      return null;
    }

    const [consent] = await this.db
      .select({ id: oauthConsents.id, grantedScopes: oauthConsents.grantedScopes })
      .from(oauthConsents)
      .where(and(
        eq(oauthConsents.userId, userId),
        eq(oauthConsents.clientId, clientId),
        eq(oauthConsents.workspaceId, workspaceId),
      ))
      .limit(1);

    const consentId = consent?.id;
    const grantedScopes = consent?.grantedScopes;
    if (
      typeof consentId !== 'string' ||
      consentId.length === 0 ||
      !Array.isArray(grantedScopes) ||
      grantedScopes.some(scope =>
        typeof scope !== 'string' || !SUPPORTED_SCOPES.includes(scope as OAuthScope)
      )
    ) {
      return null;
    }
    return scopes.every(scope => grantedScopes.includes(scope)) ? consentId : null;
  }

  /** Issues opaque access/refresh tokens and an externally verifiable RS256 OIDC ID token. */
  async issueTokens(params: IssueTokensParams): Promise<TokenResponse> {
    const [membership] = await this.db
      .select()
      .from(workspaceMembers)
      .where(and(eq(workspaceMembers.workspaceId, params.workspaceId), eq(workspaceMembers.userId, params.userId)))
      .limit(1);
    if (!membership || typeof membership.role !== 'string' || !VALID_TENANT_ROLES.includes(membership.role)) {
      throw new Error('User no longer has valid membership in the target workspace');
    }
    const scopes = params.scope.split(/\s+/).filter(Boolean);
    if (scopes.length === 0 || new Set(scopes).size !== scopes.length ||
      scopes.some(scope => !SUPPORTED_SCOPES.includes(scope as OAuthScope))) {
      throw new Error('Invalid OAuth scope set');
    }
    const scope = scopes.join(' ');
    const consentId = await this.getCurrentConsentId(
      params.userId, params.clientId, params.workspaceId, scopes,
    );
    if (!consentId) {
      throw new Error('OAuth consent is missing or no longer grants all requested scopes');
    }
    const hasOfflineAccess = scopes.includes('offline_access');
    const hasOpenId = scopes.includes('openid');
    const tokenId = 'tok_' + generateRandomToken('', 16);
    const accessToken = 'debo_oat_' + generateRandomToken('', 24);
    const accessTokenHash = await sha256Hex(accessToken);
    let refreshToken: string | undefined;
    let refreshTokenHash: string | null = null;
    if (hasOfflineAccess) {
      refreshToken = 'debo_ort_' + generateRandomToken('', 24);
      refreshTokenHash = await sha256Hex(refreshToken);
    }

    const now = new Date();
    const expiresIn = 3600;
    const expiresAt = new Date(now.getTime() + ACCESS_TOKEN_TTL_MS);
    const refreshExpiresAt = hasOfflineAccess ? new Date(now.getTime() + REFRESH_TOKEN_TTL_MS) : null;
    let idToken: string | undefined;
    if (hasOpenId) {
      const [user] = await this.db.select().from(users).where(eq(users.id, params.userId)).limit(1);
      const idPayload: IdTokenPayload = {
        iss: params.issuer,
        sub: params.userId,
        aud: params.clientId,
        exp: Math.floor(expiresAt.getTime() / 1000),
        iat: Math.floor(now.getTime() / 1000),
        workspace_id: params.workspaceId,
      };
      if (params.nonce) idPayload.nonce = params.nonce;
      if (user && scopes.includes('email')) {
        idPayload.email = user.email;
        idPayload.email_verified = Boolean(user.emailVerified);
      }
      if (user && scopes.includes('profile')) {
        idPayload.name = user.name || undefined;
        idPayload.picture = user.image || undefined;
      }
      idToken = await signRs256Jwt(
        idPayload as unknown as Record<string, unknown>,
        params.signingPrivateKeyPem,
        params.signingPublicJwk.kid,
      );
      if (!(await verifyRs256Jwt(idToken, params.signingPublicJwk))) {
        throw new Error('Configured OAuth RS256 signing key does not match published JWKS key');
      }
    }

    // Persist hashes only. Raw bearer tokens exist only in the token response.
    await this.db.insert(oauthTokens).values({
      id: tokenId,
      clientId: params.clientId,
      userId: params.userId,
      workspaceId: params.workspaceId,
      consentId,
      accessTokenHash,
      refreshTokenHash,
      scope,
      expiresAt,
      refreshExpiresAt,
      revokedAt: null,
      createdAt: now,
    });

    const response: TokenResponse = { access_token: accessToken, token_type: 'Bearer', expires_in: expiresIn, scope };
    if (refreshToken) response.refresh_token = refreshToken;
    if (idToken) response.id_token = idToken;
    return response;
  }

  /** Atomically rotates a refresh token and enforces its independent 30-day expiry. */
  async refreshTokens(params: RefreshTokensParams): Promise<TokenResponse> {
    const rawRefresh = params.refreshToken.trim();
    if (!rawRefresh.startsWith('debo_ort_') || rawRefresh.length > 128) throw new Error('Invalid refresh token');
    const refreshHash = await sha256Hex(rawRefresh);
    const [existing] = await this.db
      .select()
      .from(oauthTokens)
      .where(and(eq(oauthTokens.refreshTokenHash, refreshHash), isNull(oauthTokens.revokedAt)))
      .limit(1);

    const now = new Date();
    if (!existing || !existing.refreshExpiresAt || existing.refreshExpiresAt.getTime() <= now.getTime()) {
      throw new Error('Invalid, expired, or revoked refresh token');
    }
    if (existing.clientId !== params.clientId) throw new Error('Refresh token was not issued to this client');
    const existingScopes = typeof existing.scope === 'string'
      ? existing.scope.split(/\s+/).filter(Boolean)
      : [];
    const currentConsentId = await this.getCurrentConsentId(
      existing.userId, existing.clientId, existing.workspaceId, existingScopes,
    );
    if (!existing.consentId || currentConsentId !== existing.consentId) {
      throw new Error('Refresh token consent is missing, changed, or no longer grants all scopes');
    }
    const [membership] = await this.db
      .select()
      .from(workspaceMembers)
      .where(and(eq(workspaceMembers.workspaceId, existing.workspaceId), eq(workspaceMembers.userId, existing.userId)))
      .limit(1);
    if (!membership || typeof membership.role !== 'string' || !VALID_TENANT_ROLES.includes(membership.role)) {
      throw new Error('Refresh token owner no longer belongs to the workspace');
    }

    const [consumed] = await this.db
      .update(oauthTokens)
      .set({ revokedAt: now })
      .where(and(
        eq(oauthTokens.id, existing.id),
        eq(oauthTokens.refreshTokenHash, refreshHash),
        isNull(oauthTokens.revokedAt),
        gt(oauthTokens.refreshExpiresAt, now),
      ))
      .returning();
    if (!consumed) throw new Error('Refresh token has already been rotated or expired');

    return this.issueTokens({
      clientId: existing.clientId,
      userId: existing.userId,
      workspaceId: existing.workspaceId,
      scope: existing.scope,
      signingPrivateKeyPem: params.signingPrivateKeyPem,
      signingPublicJwk: params.signingPublicJwk,
      issuer: params.issuer,
    });
  }

  /** Resolves a token to a tenant only while its canonical workspace membership still exists. */
  async verifyAccessToken(rawToken: string): Promise<{ valid: boolean; tenantContext: TenantContext; scope: string; clientId: string } | null> {
    const token = rawToken.startsWith('Bearer ') ? rawToken.slice(7).trim() : rawToken.trim();
    if (!token.startsWith('debo_oat_') || token.length > 128) return null;
    const tokenHash = await sha256Hex(token);
    const [record] = await this.db
      .select()
      .from(oauthTokens)
      .where(and(eq(oauthTokens.accessTokenHash, tokenHash), isNull(oauthTokens.revokedAt)))
      .limit(1);
    if (!record || record.expiresAt.getTime() <= Date.now()) return null;

    const [membership] = await this.db
      .select()
      .from(workspaceMembers)
      .where(and(eq(workspaceMembers.workspaceId, record.workspaceId), eq(workspaceMembers.userId, record.userId)))
      .limit(1);
    const roleValue = membership?.role;
    if (!membership || typeof roleValue !== 'string' || !VALID_TENANT_ROLES.includes(roleValue)) return null;

    const tokenScopes = typeof record.scope === 'string'
      ? record.scope.split(/\s+/).filter(Boolean)
      : [];
    const currentConsentId = await this.getCurrentConsentId(
      record.userId, record.clientId, record.workspaceId, tokenScopes,
    );
    if (!record.consentId || currentConsentId !== record.consentId) {
      return null;
    }

    return {
      valid: true,
      tenantContext: { workspaceId: record.workspaceId, userId: record.userId, role: roleValue as TenantRole },
      scope: record.scope,
      clientId: record.clientId,
    };
  }

  /** RFC 7009 revocation; only the authenticated owning client may revoke its token row. */
  async revokeToken(rawToken: string, clientId: string): Promise<boolean> {
    const token = rawToken.startsWith('Bearer ') ? rawToken.slice(7).trim() : rawToken.trim();
    if (!clientId || clientId.length > 256 || !token || token.length > 128) return false;

    const isRefreshToken = token.startsWith('debo_ort_');
    if (!isRefreshToken && !token.startsWith('debo_oat_')) return false;

    const tokenHash = await sha256Hex(token);
    await this.db.update(oauthTokens).set({ revokedAt: new Date() }).where(and(
      eq(oauthTokens.clientId, clientId),
      isNull(oauthTokens.revokedAt),
      isRefreshToken
        ? eq(oauthTokens.refreshTokenHash, tokenHash)
        : eq(oauthTokens.accessTokenHash, tokenHash),
    ));
    // Do not reveal whether a token exists or belongs to another client.
    return true;
  }

  /** OpenID Connect UserInfo resolver. The route must require the openid scope first. */
  async getUserInfo(userId: string, workspaceId: string, scope: string): Promise<UserInfoResponse> {
    const [user] = await this.db.select().from(users).where(eq(users.id, userId)).limit(1);
    const scopes = scope.split(/\s+/).filter(Boolean);
    const response: UserInfoResponse = { sub: userId, workspace_id: workspaceId };
    if (user) {
      if (scopes.includes('email')) {
        response.email = user.email;
        response.email_verified = Boolean(user.emailVerified);
      }
      if (scopes.includes('profile')) {
        response.name = user.name || undefined;
        response.picture = user.image || undefined;
      }
      if (scopes.includes('profile') && user.updatedAt) {
        response.updated_at = Math.floor(user.updatedAt.getTime() / 1000);
      }
    }
    return response;
  }
}
