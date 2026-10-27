import { describe, expect, it } from 'bun:test';
import {
  oauthAuthorizationCodes,
  oauthClients,
  oauthConsents,
  oauthTokens,
} from '../src/index';

describe('@debo/db OAuth 2.0 schema definition', () => {
  it('defines all core OAuth 2.0 entities', () => {
    expect(oauthClients).toBeDefined();
    expect(oauthAuthorizationCodes).toBeDefined();
    expect(oauthConsents).toBeDefined();
    expect(oauthTokens).toBeDefined();
  });

  it('enforces workspaceId tenant key on all OAuth tables', () => {
    expect(oauthClients.workspaceId).toBeDefined();
    expect(oauthAuthorizationCodes.workspaceId).toBeDefined();
    expect(oauthConsents.workspaceId).toBeDefined();
    expect(oauthTokens.workspaceId).toBeDefined();
    expect(oauthTokens.consentId).toBeDefined();
  });

  it('verifies primary key and foreign key structures', () => {
    expect(oauthClients.id).toBeDefined();
    expect(oauthClients.ownerUserId).toBeDefined();
    expect(oauthClients.redirectUris).toBeDefined();
    expect(oauthClients.allowedScopes).toBeDefined();

    expect(oauthAuthorizationCodes.id).toBeDefined();
    expect(oauthAuthorizationCodes.codeHash).toBeDefined();
    expect(oauthAuthorizationCodes.clientId).toBeDefined();
    expect(oauthAuthorizationCodes.nonce).toBeDefined();
    expect(oauthAuthorizationCodes.codeChallenge).toBeDefined();

    expect(oauthConsents.id).toBeDefined();
    expect(oauthConsents.clientId).toBeDefined();
    expect(oauthConsents.userId).toBeDefined();
    expect(oauthConsents.grantedScopes).toBeDefined();

    expect(oauthTokens.id).toBeDefined();
    expect((oauthTokens as any).accessToken).toBeUndefined();
    expect((oauthTokens as any).refreshToken).toBeUndefined();
    expect(oauthTokens.accessTokenHash).toBeDefined();
    expect(oauthTokens.refreshTokenHash).toBeDefined();
    expect(oauthTokens.refreshExpiresAt).toBeDefined();
  });
});
