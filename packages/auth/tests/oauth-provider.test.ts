import { describe, expect, it } from 'bun:test';
import {
  base64UrlDecode,
  base64UrlEncode,
  generateRandomToken,
  getJwksMetadata,
  getOAuthDiscoveryMetadata,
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

  describe('OAuth Authorization Code Service', () => {
    it('creates and consumes single-use authorization code with PKCE', async () => {
      const storage = new Map<string, any>();
      const mockDb: any = {
        insert: () => ({
          values: async (data: any) => {
            storage.set(data.code, { ...data });
            return [data];
          },
        }),
        select: () => ({
          from: () => ({
            where: () => ({
              limit: async () => {
                const item = Array.from(storage.values())[0];
                return item ? [item] : [];
              },
            }),
          }),
        }),
        update: () => ({
          set: (data: any) => ({
            where: async () => {
              const item = Array.from(storage.values())[0];
              if (item) {
                Object.assign(item, data);
              }
            },
          }),
        }),
      };

      const codeService = new OAuthCodeService(mockDb);

      const verifier = 'my-pkce-verifier-string-1234567890';
      const hashBuffer = await crypto.subtle.digest(
        'SHA-256',
        new TextEncoder().encode(verifier),
      );
      const challenge = base64UrlEncode(new Uint8Array(hashBuffer));

      const code = await codeService.createAuthorizationCode({
        clientId: 'client_123',
        userId: 'usr_user',
        workspaceId: 'wsp_main',
        redirectUri: 'https://myapp.com/callback',
        scope: 'openid profile email',
        codeChallenge: challenge,
        codeChallengeMethod: 'S256',
      });

      expect(code.startsWith('debo_oac_')).toBe(true);

      // Successfully consume with correct verifier
      const consumed = await codeService.consumeAuthorizationCode({
        code,
        clientId: 'client_123',
        redirectUri: 'https://myapp.com/callback',
        codeVerifier: verifier,
      });

      expect(consumed.code).toBe(code);
      expect(storage.get(code)?.usedAt).not.toBeNull();

      // Consuming again must throw replay error
      expect(
        codeService.consumeAuthorizationCode({
          code,
          clientId: 'client_123',
          redirectUri: 'https://myapp.com/callback',
          codeVerifier: verifier,
        }),
      ).rejects.toThrow(/replay detected/);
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
  });

  describe('OAuth Token Service & Discovery Metadata', () => {
    it('issues Access Token, Refresh Token and signed OIDC ID Token', async () => {
      const tokensInserted: any[] = [];
      const mockDb: any = {
        insert: () => ({
          values: async (data: any) => {
            tokensInserted.push(data);
            return [data];
          },
        }),
        select: () => ({
          from: () => ({
            where: () => ({
              limit: async () => [
                {
                  id: 'usr_123',
                  email: 'dev@example.com',
                  name: 'Debo Developer',
                  emailVerified: true,
                },
              ],
            }),
          }),
        }),
      };

      const tokenService = new OAuthTokenService(mockDb);
      const res = await tokenService.issueTokens({
        clientId: 'client_abc',
        userId: 'usr_123',
        workspaceId: 'wsp_main',
        scope: 'openid profile email offline_access',
        jwtSecret: TEST_JWT_SECRET,
        issuer: 'https://auth.debo.life',
      });

      expect(res.access_token.startsWith('debo_oat_')).toBe(true);
      expect(res.refresh_token?.startsWith('debo_ort_')).toBe(true);
      expect(res.id_token).toBeDefined();

      const decodedIdToken = await verifyJwt<any>(res.id_token!, TEST_JWT_SECRET);
      expect(decodedIdToken?.sub).toBe('usr_123');
      expect(decodedIdToken?.email).toBe('dev@example.com');
      expect(decodedIdToken?.name).toBe('Debo Developer');
      expect(decodedIdToken?.workspace_id).toBe('wsp_main');
      expect(decodedIdToken?.iss).toBe('https://auth.debo.life');
      expect(decodedIdToken?.aud).toBe('client_abc');
    });

    it('generates compliant discovery metadata and JWKS', () => {
      const meta = getOAuthDiscoveryMetadata('https://auth.debo.life');
      expect(meta.issuer).toBe('https://auth.debo.life');
      expect(meta.authorization_endpoint).toBe('https://auth.debo.life/api/auth/oauth2/authorize');
      expect(meta.token_endpoint).toBe('https://auth.debo.life/api/auth/oauth2/token');
      expect(meta.userinfo_endpoint).toBe('https://auth.debo.life/api/auth/oauth2/userinfo');
      expect(meta.response_types_supported).toContain('code');
      expect(meta.scopes_supported).toContain('openid');

      const jwks = getJwksMetadata();
      expect(jwks.keys.length).toBeGreaterThan(0);
      expect(jwks.keys[0]?.alg).toBe('HS256');
    });
  });
});
