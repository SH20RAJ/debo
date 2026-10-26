import { describe, expect, it } from 'bun:test';
import { PgDialect } from 'drizzle-orm/pg-core';
import { oauthConsents, oauthTokens, workspaceMembers } from '@debo/db';
import {
  base64UrlDecode,
  base64UrlEncode,
  generateRandomToken,
  getOAuthDiscoveryMetadata,
  getOAuthIssuer,
  getJwksMetadata,
  validateRs256KeyPair,
  verifyRs256Jwt,
  OAuthClientService,
  OAuthCodeService,
  OAuthConsentService,
  OAuthTokenService,
  signJwt,
  verifyJwt,
  verifyPkceChallenge,
} from '../src/index';

describe('@debo/auth OAuth 2.0 & OIDC Provider', () => {
  const TEST_JWT_SECRET = 'super-secret-oauth-test-key-32-chars-long';

  describe('OAuth consent revocation atomicity', () => {
    it('revokes tokens and deletes consent in one tenant-scoped SQL statement', async () => {
      const executed: Array<{ sql: string; params: unknown[] }> = [];
      const dialect = new PgDialect();
      const mockDb: any = {
        execute: async (statement: any) => {
          executed.push(dialect.sqlToQuery(statement));
          return { rows: [] };
        },
        update: () => { throw new Error('revocation must use one SQL statement'); },
        delete: () => { throw new Error('revocation must use one SQL statement'); },
      };

      await expect(
        new OAuthConsentService(mockDb).revokeConsent('usr_target', 'client_target', 'wsp_target'),
      ).resolves.toBe(true);

      expect(executed).toHaveLength(1);
      expect(executed[0]!.sql).toContain('WITH revoked_tokens AS');
      expect(executed[0]!.sql).toContain('UPDATE "oauth_tokens"');
      expect(executed[0]!.sql).toContain('DELETE FROM "oauth_consents"');
      expect(executed[0]!.params).toEqual(
        expect.arrayContaining(['usr_target', 'client_target', 'wsp_target']),
      );
    });

    it('propagates an atomic statement failure without claiming success', async () => {
      let executeCalls = 0;
      const mockDb: any = {
        execute: async () => {
          executeCalls += 1;
          throw new Error('database unavailable');
        },
        update: () => { throw new Error('separate update must not run'); },
        delete: () => { throw new Error('separate delete must not run'); },
      };

      await expect(
        new OAuthConsentService(mockDb).revokeConsent('usr_target', 'client_target', 'wsp_target'),
      ).rejects.toThrow('database unavailable');
      expect(executeCalls).toBe(1);
    });
  });

  describe('Cryptographic & PKCE Utilities', () => {
    it('correctly encodes and decodes Base64URL without padding', () => {
      const original = 'Hello Debo OAuth 2.0 PKCE!';
      const encoded = base64UrlEncode(new TextEncoder().encode(original));
      expect(encoded).not.toContain('=');
      expect(encoded).not.toContain('+');
      expect(encoded).not.toContain('/');

      const decoded = new TextDecoder().decode(base64UrlDecode(encoded));
      expect(decoded).toBe(original);
    });

    it('verifies RFC 7636 PKCE S256 challenge correctly', async () => {
      // Known RFC 7636 example or standard test vector
      const verifier = 'dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk';
      // Compute challenge using standard formula
      const hashBuffer = await crypto.subtle.digest(
        'SHA-256',
        new TextEncoder().encode(verifier),
      );
      const challenge = base64UrlEncode(new Uint8Array(hashBuffer));

      const isValid = await verifyPkceChallenge(verifier, challenge, 'S256');
      expect(isValid).toBe(true);

      const isInvalid = await verifyPkceChallenge(
        'wrong-verifier-1234567890',
        challenge,
        'S256',
      );
      expect(isInvalid).toBe(false);
    });

    it('generates high-entropy random tokens with custom prefixes', () => {
      const code = generateRandomToken('debo_oac_', 24);
      expect(code.startsWith('debo_oac_')).toBe(true);
      expect(code.length).toBe('debo_oac_'.length + 48); // 24 bytes in hex is 48 chars

      const client = generateRandomToken('client_', 16);
      expect(client.startsWith('client_')).toBe(true);
    });

    it('signs and verifies JWTs with expiry and tampering checks', async () => {
      const payload = {
        sub: 'usr_test_123',
        iss: 'https://auth.debo.life',
        aud: 'client_xyz',
        exp: Math.floor(Date.now() / 1000) + 3600,
      };

      const token = await signJwt(payload, TEST_JWT_SECRET);
      expect(token.split('.').length).toBe(3);

      const verified = await verifyJwt<{ sub: string; aud: string }>(token, TEST_JWT_SECRET);
      expect(verified).not.toBeNull();
      expect(verified?.sub).toBe('usr_test_123');
      expect(verified?.aud).toBe('client_xyz');

      // Reject tampered secret
      const tampered = await verifyJwt(token, 'different-secret-that-fails-verification');
      expect(tampered).toBeNull();

      // Reject expired token
      const expiredPayload = {
        sub: 'usr_expired',
        exp: Math.floor(Date.now() / 1000) - 100, // expired 100s ago
      };
      const expiredToken = await signJwt(expiredPayload, TEST_JWT_SECRET);
      const verifiedExpired = await verifyJwt(expiredToken, TEST_JWT_SECRET);
      expect(verifiedExpired).toBeNull();
    });
  });

  describe('OAuth Client Service', () => {
    it('registers confidential client and returns plaintext secret once', async () => {
      const insertedRecords: any[] = [];
      const mockDb: any = {
        insert: () => ({
          values: (record: any) => ({
            returning: async () => {
              insertedRecords.push(record);
              return [record];
            },
          }),
        }),
      };

      const clientService = new OAuthClientService(mockDb);
      const res = await clientService.registerClient({
        name: 'Third Party App',
        redirectUris: ['https://myapp.com/callback'],
        workspaceId: 'wsp_main',
        ownerUserId: 'usr_owner',
        isPublic: false,
      });

      expect(res.client.id.startsWith('client_')).toBe(true);
      expect(res.clientSecret).toBeDefined();
      expect(res.clientSecret?.startsWith('debo_sec_')).toBe(true);
      expect(insertedRecords[0].secretHash).toBeDefined();
      expect(insertedRecords[0].secretHash).not.toBe(res.clientSecret); // Never store plaintext!
      expect('secretHash' in res.client).toBe(false);
    });

    it('rejects oversized and ambiguous client registrations before database access', async () => {
      const service = new OAuthClientService({} as any);
      const base = {
        name: 'Bounded application',
        redirectUris: ['https://client.example/callback'],
        workspaceId: 'wsp_main',
        ownerUserId: 'usr_owner',
      };

      await expect(service.registerClient({ ...base, name: 'x'.repeat(101) }))
        .rejects.toThrow(/100 characters/);
      await expect(service.registerClient({
        ...base,
        redirectUris: Array.from({ length: 11 }, (_, index) => 'https://client.example/callback/' + index),
      })).rejects.toThrow(/10 redirect URIs/);
      await expect(service.registerClient({
        ...base,
        redirectUris: ['https://client.example/callback', 'https://client.example/callback'],
      })).rejects.toThrow(/Duplicate redirect URIs/);
      await expect(service.registerClient({
        ...base,
        allowedScopes: ['openid', 'openid'],
      })).rejects.toThrow(/Duplicate OAuth scopes/);
      await expect(service.registerClient({
        ...base,
        websiteUrl: 'http://insecure.example',
      })).rejects.toThrow(/HTTPS URL/);
    });

    it('rejects wildcard redirect URIs for security', async () => {
      const mockDb: any = {};
      const clientService = new OAuthClientService(mockDb);

      expect(
        clientService.registerClient({
          name: 'Insecure App',
          redirectUris: ['https://*.myapp.com/callback'],
          workspaceId: 'wsp_main',
          ownerUserId: 'usr_owner',
        }),
      ).rejects.toThrow(/Wildcards are not permitted/);
    });

    it('validates registered redirect URIs strictly', () => {
      const clientService = new OAuthClientService({} as any);
      const client: any = {
        redirectUris: ['https://example.com/callback', 'http://localhost:3000/api/auth/callback'],
      };

      expect(clientService.validateRedirectUri(client, 'https://example.com/callback')).toBe(true);
      expect(clientService.validateRedirectUri(client, 'https://example.com/attacker')).toBe(false);
      expect(clientService.validateRedirectUri(client, 'https://sub.example.com/callback')).toBe(false);
    });
  });

  describe('OAuth scope allowlist', () => {
    it('rejects unregistered and duplicate scopes', () => {
      const service = new OAuthClientService({} as any);
      const client: any = { allowedScopes: ['openid', 'profile'] };
      expect(service.validateRequestedScopes(client, ['openid'])).toBe(true);
      expect(service.validateRequestedScopes(client, ['memory:write'])).toBe(false);
      expect(service.validateRequestedScopes(client, ['openid', 'openid'])).toBe(false);
    });
  });

  describe('OAuth Authorization Code Service', () => {
    function createCodeDb(storage: Map<string, any>) {
      return {
        insert: () => ({ values: async (data: any) => { storage.set(data.codeHash, { ...data }); return [data]; } }),
        select: () => ({ from: () => ({ where: () => ({ limit: async () => {
          const item = Array.from(storage.values())[0];
          return item ? [{ ...item }] : [];
        } }) }) }),
        update: () => ({ set: (patch: any) => ({ where: () => ({ returning: async () => {
          const item = Array.from(storage.values())[0];
          if (!item || item.usedAt !== null || item.expiresAt.getTime() <= Date.now()) return [];
          Object.assign(item, patch);
          return [{ ...item }];
        } }) }) }),
      };
    }
    async function createCode(service: OAuthCodeService) {
      const verifier = 'my-pkce-verifier-string-1234567890-abcdEFGH';
      const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier));
      const challenge = base64UrlEncode(new Uint8Array(hash));
      const code = await service.createAuthorizationCode({
        clientId: 'client_123', userId: 'usr_user', workspaceId: 'wsp_main',
        redirectUri: 'https://myapp.com/callback', scope: 'openid profile email',
        codeChallenge: challenge, codeChallengeMethod: 'S256', nonce: 'nonce-test',
      });
      return { code, verifier };
    }
    it('stores only a code hash and atomically consumes with PKCE and nonce binding', async () => {
      const storage = new Map<string, any>();
      const service = new OAuthCodeService(createCodeDb(storage) as any);
      const { code, verifier } = await createCode(service);
      const stored = Array.from(storage.values())[0];
      expect(code.startsWith('debo_oac_')).toBe(true);
      expect(stored.codeHash).toBeDefined();
      expect(stored.code).toBeUndefined();
      const consumed = await service.consumeAuthorizationCode({ code, clientId: 'client_123', redirectUri: 'https://myapp.com/callback', codeVerifier: verifier });
      expect(consumed.codeHash).not.toBe(code);
      expect(consumed.nonce).toBe('nonce-test');
      expect(storage.values().next().value.usedAt).not.toBeNull();
      await expect(service.consumeAuthorizationCode({ code, clientId: 'client_123', redirectUri: 'https://myapp.com/callback', codeVerifier: verifier })).rejects.toThrow(/replay detected/);
    });
    it('allows only one winner when the same code is redeemed concurrently', async () => {
      const storage = new Map<string, any>();
      const service = new OAuthCodeService(createCodeDb(storage) as any);
      const { code, verifier } = await createCode(service);
      const attempts = await Promise.allSettled([
        service.consumeAuthorizationCode({ code, clientId: 'client_123', redirectUri: 'https://myapp.com/callback', codeVerifier: verifier }),
        service.consumeAuthorizationCode({ code, clientId: 'client_123', redirectUri: 'https://myapp.com/callback', codeVerifier: verifier }),
      ]);
      expect(attempts.filter(item => item.status === 'fulfilled')).toHaveLength(1);
      expect(attempts.filter(item => item.status === 'rejected')).toHaveLength(1);
    });
  });

  describe('OAuth Consent Service', () => {
    it('grants and checks persistent user consent correctly', async () => {
      const consentStore = new Map<string, any>();
      const mockDb: any = {
        select: () => ({
          from: () => ({
            where: () => ({
              limit: async () => {
                const item = Array.from(consentStore.values())[0];
                return item ? [item] : [];
              },
            }),
          }),
        }),
        insert: () => ({
          values: (val: any) => ({
            returning: async () => {
              consentStore.set(val.id, val);
              return [val];
            },
          }),
        }),
        update: () => ({
          set: (val: any) => ({
            where: () => ({
              returning: async () => {
                const item = Array.from(consentStore.values())[0];
                if (item) Object.assign(item, val);
                return [item];
              },
            }),
          }),
        }),
      };

      const consentService = new OAuthConsentService(mockDb);
      const consent = await consentService.grantConsent(
        'usr_test',
        'client_test',
        'wsp_test',
        ['openid', 'profile', 'email'],
      );

      expect(consent.id.startsWith('cst_')).toBe(true);
      expect(consent.grantedScopes).toEqual(['openid', 'profile', 'email']);

      const hasConsent = await consentService.hasConsent(
        'usr_test',
        'client_test',
        'wsp_test',
        ['openid', 'email'],
      );
      expect(hasConsent).toBe(true);

      const hasUnrequestedScope = await consentService.hasConsent(
        'usr_test',
        'client_test',
        'wsp_test',
        ['memory:write'],
      );
      expect(hasUnrequestedScope).toBe(false);
    });

    it('revokes active tokens before deleting the matching tenant-scoped consent', async () => {
      const operations: Array<{ kind: string; table: unknown; patch?: Record<string, unknown> }> = [];
      const mockDb: any = {
        update: (table: unknown) => ({
          set: (patch: Record<string, unknown>) => ({
            where: async (_predicate: unknown) => {
              operations.push({ kind: 'update', table, patch });
              return [];
            },
          }),
        }),
        delete: (table: unknown) => ({
          where: async (_predicate: unknown) => {
            operations.push({ kind: 'delete', table });
            return [];
          },
        }),
      };
      await new OAuthConsentService(mockDb).revokeConsent('usr_test', 'client_test', 'wsp_test');
      expect(operations.map(operation => [operation.kind, operation.table])).toEqual([
        ['update', oauthTokens],
        ['delete', oauthConsents],
      ]);
      expect(operations[0]?.patch?.revokedAt).toBeInstanceOf(Date);
    });

    it('does not delete consent when revoking persisted tokens fails', async () => {
      const operations: unknown[] = [];
      const mockDb: any = {
        update: (table: unknown) => ({
          set: () => ({
            where: async () => {
              operations.push(table);
              throw new Error('database failure');
            },
          }),
        }),
        delete: (table: unknown) => ({
          where: async () => { operations.push(table); return []; },
        }),
      };
      await expect(new OAuthConsentService(mockDb).revokeConsent('usr_test', 'client_test', 'wsp_test'))
        .rejects.toThrow('database failure');
      expect(operations).toEqual([oauthTokens]);
    });
  });

  describe('OAuth Token Service & Discovery Metadata', () => {
    async function createSigningKeys() {
      const pair = await crypto.subtle.generateKey(
        { name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' },
        true, ['sign', 'verify'],
      ) as CryptoKeyPair;
      const der = new Uint8Array(await crypto.subtle.exportKey('pkcs8', pair.privateKey));
      let binary = '';
      for (const byte of der) binary += String.fromCharCode(byte);
      const encoded = btoa(binary);
      const lines = encoded.match(/.{1,64}/g) || [];
      const privateKeyPem = '-----BEGIN PRIVATE KEY-----\n' + lines.join('\n') + '\n-----END PRIVATE KEY-----';
      const exported = await crypto.subtle.exportKey('jwk', pair.publicKey);
      const publicJwk = { kty: 'RSA' as const, use: 'sig' as const, kid: 'test-rs256-key', alg: 'RS256' as const, n: exported.n!, e: exported.e! };
      return { privateKeyPem, publicJwk };
    }
    it('issues hash-only opaque tokens and an externally verifiable RS256 ID token', async () => {
      const keys = await createSigningKeys();
      const inserted: any[] = [];
      const mockDb: any = {
        insert: () => ({ values: async (data: any) => { inserted.push(data); return [data]; } }),
        select: () => ({ from: (table: any) => ({ where: () => ({ limit: async () => {
          if (table === workspaceMembers) return [{ role: 'member' }];
          if (table === oauthConsents) return [{ grantedScopes: ['openid', 'profile', 'email', 'offline_access'] }];
          return [{
            id: 'usr_123', email: 'dev@example.com', name: 'Debo Developer', emailVerified: true,
            image: 'https://cdn.example.com/avatar.png', updatedAt: new Date(),
          }];
        } }) }) }),
      };
      const response = await new OAuthTokenService(mockDb).issueTokens({
        clientId: 'client_abc', userId: 'usr_123', workspaceId: 'wsp_main',
        scope: 'openid profile email offline_access', signingPrivateKeyPem: keys.privateKeyPem,
        signingPublicJwk: keys.publicJwk, issuer: 'https://auth.debo.life', nonce: 'nonce-123',
      });
      expect(response.access_token.startsWith('debo_oat_')).toBe(true);
      expect(response.refresh_token?.startsWith('debo_ort_')).toBe(true);
      expect(inserted[0].accessToken).toBeUndefined();
      expect(inserted[0].refreshToken).toBeUndefined();
      expect(inserted[0].accessTokenHash).toBeDefined();
      expect(inserted[0].refreshTokenHash).toBeDefined();
      expect(inserted[0].refreshExpiresAt.getTime()).toBeGreaterThan(Date.now() + 29 * 24 * 60 * 60 * 1000);
      const decoded = await verifyRs256Jwt<Record<string, unknown>>(response.id_token!, keys.publicJwk);
      expect(decoded?.sub).toBe('usr_123');
      expect(decoded?.email).toBe('dev@example.com');
      expect(decoded?.name).toBe('Debo Developer');
      expect(decoded?.workspace_id).toBe('wsp_main');
      expect(decoded?.iss).toBe('https://auth.debo.life');
      expect(decoded?.aud).toBe('client_abc');
      expect(decoded?.nonce).toBe('nonce-123');
      expect(await validateRs256KeyPair(keys.privateKeyPem, keys.publicJwk)).toBe(true);
      const mismatchedJwk = { ...keys.publicJwk, n: keys.publicJwk.n.slice(0, -1) + (keys.publicJwk.n.endsWith('A') ? 'B' : 'A') };
      expect(await validateRs256KeyPair(keys.privateKeyPem, mismatchedJwk)).toBe(false);
      expect(getJwksMetadata(keys.publicJwk).keys[0]?.alg).toBe('RS256');
      expect(JSON.stringify(getJwksMetadata(keys.publicJwk))).not.toContain('"d"');
    });
    it('refuses token issuance when the canonical consent row is missing', async () => {
      const keys = await createSigningKeys();
      let insertCalls = 0;
      const mockDb: any = {
        select: () => ({ from: (table: any) => ({ where: () => ({ limit: async () => {
          if (table === workspaceMembers) return [{ role: 'member' }];
          if (table === oauthConsents) return [];
          return [{ id: 'usr_123', email: 'dev@example.com', name: 'Debo Developer', emailVerified: true }];
        } }) }) }),
        insert: () => ({ values: async () => { insertCalls += 1; return []; } }),
      };
      await expect(new OAuthTokenService(mockDb).issueTokens({
        clientId: 'client_abc', userId: 'usr_123', workspaceId: 'wsp_main',
        scope: 'openid profile email', signingPrivateKeyPem: keys.privateKeyPem,
        signingPublicJwk: keys.publicJwk, issuer: 'https://auth.debo.life',
      })).rejects.toThrow(/consent is missing/);
      expect(insertCalls).toBe(0);
    });

    it('rejects consent rows containing malformed or unsupported stored scopes', async () => {
      const rawToken = 'debo_oat_malformed-consent';
      const tokenHash = await (await import('../src/hash')).sha256Hex(rawToken);
      const tokenRecord: any = {
        id: 'tok_malformed_consent', accessTokenHash: tokenHash, clientId: 'client_abc',
        userId: 'usr_user', workspaceId: 'wsp_main', scope: 'memory:read',
        expiresAt: new Date(Date.now() + 60_000), revokedAt: null,
      };
      const mockDb: any = {
        select: () => ({ from: (table: any) => ({ where: () => ({ limit: async () => {
          if (table === oauthTokens) return [tokenRecord];
          if (table === workspaceMembers) return [{ role: 'member' }];
          if (table === oauthConsents) return [{ grantedScopes: ['memory:read', null] }];
          return [];
        } }) }) }),
      };
      expect(await new OAuthTokenService(mockDb).verifyAccessToken(rawToken)).toBeNull();
    });

    it('rejects already-issued access tokens immediately after consent is revoked', async () => {
      const rawToken = 'debo_oat_revoked-consent';
      const tokenHash = await (await import('../src/hash')).sha256Hex(rawToken);
      const tokenRecord: any = {
        id: 'tok_revoked_consent', accessTokenHash: tokenHash, clientId: 'client_abc',
        userId: 'usr_user', workspaceId: 'wsp_main', scope: 'memory:read',
        expiresAt: new Date(Date.now() + 60_000), revokedAt: null,
      };
      const mockDb: any = {
        select: () => ({ from: (table: any) => ({ where: () => ({ limit: async () => {
          if (table === oauthTokens) return [tokenRecord];
          if (table === workspaceMembers) return [{ role: 'member' }];
          if (table === oauthConsents) return [];
          return [];
        } }) }) }),
      };
      expect(await new OAuthTokenService(mockDb).verifyAccessToken(rawToken)).toBeNull();
    });

    it('rejects concurrent refresh-token replay and refuses expired refresh tokens', async () => {
      const keys = await createSigningKeys();
      const refreshToken = 'debo_ort_test-refresh-token';
      const refreshHash = await (await import('../src/hash')).sha256Hex(refreshToken);
      const existing: any = {
        id: 'tok_old', clientId: 'client_abc', userId: 'usr_123', workspaceId: 'wsp_main',
        refreshTokenHash: refreshHash, scope: 'memory:read', expiresAt: new Date(Date.now() - 1000),
        refreshExpiresAt: new Date(Date.now() + 60000), revokedAt: null, createdAt: new Date(),
      };
      const inserted: any[] = [];
      const mockDb: any = {
        select: () => ({ from: (table: any) => ({ where: () => ({ limit: async () => {
          if (table === workspaceMembers) return [{ role: 'member' }];
          if (table === oauthTokens) return existing.revokedAt ? [] : [{ ...existing }];
          if (table === oauthConsents) return [{ grantedScopes: ['memory:read'] }];
          return [];
        } }) }) }),
        update: () => ({ set: (patch: any) => ({ where: () => ({ returning: async () => {
          if (existing.revokedAt || !existing.refreshExpiresAt || existing.refreshExpiresAt.getTime() <= Date.now()) return [];
          Object.assign(existing, patch);
          return [{ ...existing }];
        } }) }) }),
        insert: () => ({ values: async (data: any) => { inserted.push(data); return [data]; } }),
      };
      const service = new OAuthTokenService(mockDb);
      const attempts = await Promise.allSettled([
        service.refreshTokens({ refreshToken, clientId: 'client_abc', signingPrivateKeyPem: keys.privateKeyPem, signingPublicJwk: keys.publicJwk, issuer: 'https://auth.debo.life' }),
        service.refreshTokens({ refreshToken, clientId: 'client_abc', signingPrivateKeyPem: keys.privateKeyPem, signingPublicJwk: keys.publicJwk, issuer: 'https://auth.debo.life' }),
      ]);
      expect(attempts.filter(item => item.status === 'fulfilled')).toHaveLength(1);
      expect(attempts.filter(item => item.status === 'rejected')).toHaveLength(1);
      expect(inserted).toHaveLength(1);
      expect(inserted[0].accessToken).toBeUndefined();
      const expiredRecord = { ...existing, id: 'tok_expired', revokedAt: null, refreshExpiresAt: new Date(Date.now() - 1000) };
      const expiredDb: any = {
        select: () => ({ from: () => ({ where: () => ({ limit: async () => [expiredRecord] }) }) }),
        update: () => ({ set: () => ({ where: () => ({ returning: async () => { throw new Error('must not consume expired refresh'); } }) }) }),
        insert: () => ({ values: async () => { throw new Error('must not issue expired refresh'); } }),
      };
      await expect(new OAuthTokenService(expiredDb).refreshTokens({
        refreshToken, clientId: 'client_abc', signingPrivateKeyPem: keys.privateKeyPem,
        signingPublicJwk: keys.publicJwk, issuer: 'https://auth.debo.life',
      })).rejects.toThrow(/expired/);
    });
    it('rejects access tokens after workspace membership is revoked', async () => {
      const rawToken = 'debo_oat_membership-test';
      const tokenHash = await (await import('../src/hash')).sha256Hex(rawToken);
      const tokenRecord: any = { id: 'tok_member', accessTokenHash: tokenHash, clientId: 'client_abc',
        userId: 'usr_removed', workspaceId: 'wsp_main', scope: 'memory:read',
        expiresAt: new Date(Date.now() + 60000), revokedAt: null };
      let selectCount = 0;
      const mockDb: any = { select: () => ({ from: (table: any) => ({ where: () => ({ limit: async () => {
        if (table === oauthTokens) return [tokenRecord];
        if (table === workspaceMembers) return [];
        selectCount += 1; return [];
      } }) }) }) };
      expect(await new OAuthTokenService(mockDb).verifyAccessToken(rawToken)).toBeNull();
    });
    it('publishes a stable HTTPS issuer and RS256 discovery metadata', () => {
      expect(getOAuthIssuer('https://auth.debo.life')).toBe('https://auth.debo.life');
      expect(getOAuthIssuer('http://attacker.example')).toBeNull();
      const metadata = getOAuthDiscoveryMetadata('https://auth.debo.life');
      expect(metadata.issuer).toBe('https://auth.debo.life');
      expect(metadata.id_token_signing_alg_values_supported).toContain('RS256');
      expect(metadata.scopes_supported).toContain('openid');
    });
  });
  it('binds token revocation to the authenticated client and ignores unknown token types', async () => {
    let capturedWhere: unknown;
    let capturedPatch: Record<string, unknown> | undefined;
    let updateCalls = 0;
    const mockDb: any = {
      update(table: unknown) {
        expect(table).toBe(oauthTokens);
        return {
          set(patch: Record<string, unknown>) {
            capturedPatch = patch;
            return {
              where(condition: unknown) {
                updateCalls += 1;
                capturedWhere = condition;
                return Promise.resolve();
              },
            };
          },
        };
      },
    };

    function containsNestedValue(value: unknown, target: unknown, seen = new Set<object>()): boolean {
      if (value === target) return true;
      if (value === null || typeof value !== 'object' || seen.has(value as object)) return false;
      seen.add(value as object);
      return Object.values(value as Record<string, unknown>)
        .some(child => containsNestedValue(child, target, seen));
    }

    const service = new OAuthTokenService(mockDb);
    await expect(service.revokeToken('debo_oat_test-access-token', 'client_expected')).resolves.toBe(true);
    expect(capturedPatch?.revokedAt).toBeInstanceOf(Date);
    expect(containsNestedValue(capturedWhere, 'client_expected')).toBe(true);
    expect(containsNestedValue(capturedWhere, 'client_id')).toBe(true);

    await expect(service.revokeToken('debo_oac_not-a-token', 'client_expected')).resolves.toBe(false);
    expect(updateCalls).toBe(1);
  });

});
