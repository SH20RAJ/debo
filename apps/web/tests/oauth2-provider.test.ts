import { describe, expect, it } from 'bun:test';
import { GET as getOpenIdConfig } from '../src/app/.well-known/openid-configuration/route';
import { GET as getOAuthAuthServer } from '../src/app/.well-known/oauth-authorization-server/route';
import { GET as getJwks } from '../src/app/api/auth/oauth2/jwks/route';
import { POST as postToken } from '../src/app/api/auth/oauth2/token/route';
import { GET as getUserInfo } from '../src/app/api/auth/oauth2/userinfo/route';
import { POST as postRevoke } from '../src/app/api/auth/oauth2/revoke/route';

describe('OAuth 2.0 & OIDC Web Endpoints', () => {
  it('serves compliant OpenID Connect Discovery document', async () => {
    const previousKey = process.env.OAUTH_SIGNING_PUBLIC_JWK;
    const previousIssuer = process.env.OAUTH_ISSUER_URL;
    process.env.OAUTH_SIGNING_PUBLIC_JWK = JSON.stringify({ kty: 'RSA', kid: 'test-key', alg: 'RS256', use: 'sig', n: 'A'.repeat(342), e: 'AQAB' });
    process.env.OAUTH_ISSUER_URL = 'https://auth.debo.life';
    try {
      const req = new Request('https://auth.debo.life/.well-known/openid-configuration', {
        headers: { 'x-forwarded-host': 'attacker.example', 'x-forwarded-proto': 'http' },
      });
      const res = await getOpenIdConfig(req);
      expect(res.status).toBe(200);
      const json = await res.json();
      expect(json.issuer).toBe('https://auth.debo.life');
    expect(json.authorization_endpoint).toBe('https://auth.debo.life/api/auth/oauth2/authorize');
    expect(json.token_endpoint).toBe('https://auth.debo.life/api/auth/oauth2/token');
    expect(json.userinfo_endpoint).toBe('https://auth.debo.life/api/auth/oauth2/userinfo');
    expect(json.response_types_supported).toContain('code');
    expect(json.scopes_supported).toContain('openid');
    expect(json.scopes_supported).toContain('profile');
    expect(json.scopes_supported).toContain('email');
      expect(json.code_challenge_methods_supported).toContain('S256');
    } finally {
      if (previousKey === undefined) delete process.env.OAUTH_SIGNING_PUBLIC_JWK;
      else process.env.OAUTH_SIGNING_PUBLIC_JWK = previousKey;
      if (previousIssuer === undefined) delete process.env.OAUTH_ISSUER_URL;
      else process.env.OAUTH_ISSUER_URL = previousIssuer;
    }
  });

  it('serves compliant RFC 8414 OAuth Authorization Server document', async () => {
    const previousKey = process.env.OAUTH_SIGNING_PUBLIC_JWK;
    const previousIssuer = process.env.OAUTH_ISSUER_URL;
    process.env.OAUTH_SIGNING_PUBLIC_JWK = JSON.stringify({ kty: 'RSA', kid: 'test-key', alg: 'RS256', use: 'sig', n: 'A'.repeat(342), e: 'AQAB' });
    process.env.OAUTH_ISSUER_URL = 'https://auth.debo.life';
    try {
      const req = new Request('https://auth.debo.life/.well-known/oauth-authorization-server', {
        headers: { 'x-forwarded-host': 'attacker.example', 'x-forwarded-proto': 'http' },
      });
      const res = await getOAuthAuthServer(req);
      expect(res.status).toBe(200);
      const json = await res.json();
      expect(json.issuer).toBe('https://auth.debo.life');
      expect(json.token_endpoint).toBe('https://auth.debo.life/api/auth/oauth2/token');
    } finally {
      if (previousKey === undefined) delete process.env.OAUTH_SIGNING_PUBLIC_JWK;
      else process.env.OAUTH_SIGNING_PUBLIC_JWK = previousKey;
      if (previousIssuer === undefined) delete process.env.OAUTH_ISSUER_URL;
      else process.env.OAUTH_ISSUER_URL = previousIssuer;
    }
  });

  it('serves only configured public RS256 JWKS material', async () => {
    const previousKey = process.env.OAUTH_SIGNING_PUBLIC_JWK;
    process.env.OAUTH_SIGNING_PUBLIC_JWK = JSON.stringify({ kty: 'RSA', kid: 'test-key', alg: 'RS256', use: 'sig', n: 'A'.repeat(342), e: 'AQAB' });
    try {
      const res = await getJwks();
      expect(res.status).toBe(200);
      const json = await res.json();
      expect(json.keys).toHaveLength(1);
      expect(json.keys[0].alg).toBe('RS256');
      expect(json.keys[0].n).toBe('A'.repeat(342));
      expect(json.keys[0].d).toBeUndefined();
    } finally {
      if (previousKey === undefined) delete process.env.OAUTH_SIGNING_PUBLIC_JWK;
      else process.env.OAUTH_SIGNING_PUBLIC_JWK = previousKey;
    }
  });

  it('token endpoint fails closed securely when auth service is unconfigured or parameters are invalid', async () => {
    const reqNoGrant = new Request('https://auth.debo.life/api/auth/oauth2/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    });

    const resNoGrant = await postToken(reqNoGrant);
    // When DB is unconfigured, it fails closed with 503; if configured, with 400 invalid_request
    expect([400, 503]).toContain(resNoGrant.status);
    const jsonNoGrant = await resNoGrant.json();
    expect(['invalid_request', 'server_error']).toContain(jsonNoGrant.error);
  });


  it('rejects oversized OAuth token request bodies using actual streamed bytes', async () => {
    const req = new Request('https://auth.debo.life/api/auth/oauth2/token', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        'Content-Length': '1',
      },
      body: 'grant_type=refresh_token&client_id=client_test&refresh_token=' + 'x'.repeat(16_384),
    });
    const res = await postToken(req);
    expect(res.status).toBe(413);
    expect((await res.json()).error).toBe('invalid_request');
    expect(res.headers.get('cache-control')).toBe('no-store');
  });

  it('rejects declared oversized OAuth token request bodies before parsing', async () => {
    const req = new Request('https://auth.debo.life/api/auth/oauth2/token', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        'Content-Length': '16385',
      },
      body: 'grant_type=refresh_token&client_id=client_test',
    });
    const res = await postToken(req);
    expect(res.status).toBe(413);
    expect((await res.json()).error).toBe('invalid_request');
  });

  it('rejects duplicate form parameters instead of silently selecting one value', async () => {
    const req = new Request('https://auth.debo.life/api/auth/oauth2/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: 'grant_type=authorization_code&grant_type=refresh_token&client_id=client_test',
    });
    const res = await postToken(req);
    expect(res.status).toBe(400);
    expect((await res.json()).error).toBe('invalid_request');
  });

  it('rejects mixed Basic and body client authentication before database access', async () => {
    const req = new Request('https://auth.debo.life/api/auth/oauth2/token', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        Authorization: 'Basic ' + Buffer.from('client_test:secret').toString('base64'),
      },
      body: 'grant_type=refresh_token&client_id=client_test&refresh_token=debo_ort_fake',
    });
    const res = await postToken(req);
    expect(res.status).toBe(401);
    expect((await res.json()).error).toBe('invalid_client');
  });

  it('rejects JSON token requests instead of accepting a non-standard alternate parser', async () => {
    const req = new Request('https://auth.debo.life/api/auth/oauth2/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ grant_type: 'refresh_token', client_id: 'client_test' }),
    });
    const res = await postToken(req);
    expect(res.status).toBe(400);
    expect((await res.json()).error).toBe('invalid_request');
  });

  it('userinfo endpoint fails closed without bearer token', async () => {
    const req = new Request('https://auth.debo.life/api/auth/oauth2/userinfo');
    const res = await getUserInfo(req);

    expect(res.status).toBe(401);
    const json = await res.json();
    expect(json.error).toBe('invalid_token');
  });

  it('enforces the actual streamed-byte limit for OAuth revocation when Content-Length underreports', async () => {
    const req = new Request('https://auth.debo.life/api/auth/oauth2/revoke', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        'Content-Length': '1',
      },
      body: 'token=debo_oat_fake&client_id=client_test&' + 'x'.repeat(16_384),
    });
    const res = await postRevoke(req);
    expect(res.status).toBe(413);
    expect((await res.json()).error).toBe('invalid_request');
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(res.headers.get('x-content-type-options')).toBe('nosniff');
  });

  it('rejects declared oversized OAuth revocation bodies before parsing', async () => {
    const req = new Request('https://auth.debo.life/api/auth/oauth2/revoke', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Content-Length': '16385',
      },
      body: '{"token":"ignored"}',
    });
    const res = await postRevoke(req);
    expect(res.status).toBe(413);
    expect((await res.json()).error).toBe('invalid_request');
  });

  it('rejects substring-only OAuth revocation media types', async () => {
    const req = new Request('https://auth.debo.life/api/auth/oauth2/revoke', {
      method: 'POST',
      headers: { 'Content-Type': 'application/jsonp' },
      body: '{}',
    });
    const res = await postRevoke(req);
    expect(res.status).toBe(400);
    expect((await res.json()).error).toBe('invalid_request');
  });

  it('rejects token revocation without OAuth client authentication', async () => {
    const req = new Request('https://auth.debo.life/api/auth/oauth2/revoke', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: 'debo_oat_nonexistent_token' }),
    });

    const res = await postRevoke(req);
    // When services are unconfigured this fails closed with 503; otherwise client_id is required.
    expect([401, 503]).toContain(res.status);
    if (res.status === 401) {
      const json = await res.json();
      expect(json.error).toBe('invalid_client');
      expect(res.headers.get('www-authenticate')).toContain('Basic');
    }
  });
});
