import { afterAll, describe, expect, it, mock } from 'bun:test';
import * as actualAuth from '@/lib/auth';

const counters = { createdCodes: 0, grantedConsents: 0, hasConsent: false };
const testClient = {
  id: 'client_test',
  redirectUris: ['https://client.example/callback'],
  allowedScopes: ['openid', 'profile', 'email'],
};
const clientService = {
  getClient: async (clientId: string) => clientId === testClient.id ? testClient : null,
  validateRedirectUri: (client: typeof testClient, uri: string) => client.redirectUris.includes(uri),
  validateRequestedScopes: (client: typeof testClient, scopes: string[]) =>
    scopes.length > 0 && new Set(scopes).size === scopes.length &&
    scopes.every((scope) => client.allowedScopes.includes(scope)),
};
const codeService = {
  createAuthorizationCode: async () => {
    counters.createdCodes += 1;
    return 'debo_oac_test-code';
  },
};
const consentService = {
  hasConsent: async () => counters.hasConsent,
  grantConsent: async () => { counters.grantedConsents += 1; },
};

mock.module('@/lib/auth', () => ({
  ...actualAuth,
  getOAuthClientService: () => clientService,
  getOAuthCodeService: () => codeService,
  getOAuthConsentService: () => consentService,
  resolveBrowserSessionTenantContext: async (request: Request) => {
    const cookie = request.headers.get('cookie') || '';
    if (!/(?:^|;\s*)(?:(?:__Secure-|__Host-))?better-auth\.session_token=[^;]+/.test(cookie) ||
        request.headers.has('authorization') || request.headers.has('x-api-key')) {
      throw new Error('Interactive browser session required');
    }
    return { workspaceId: 'wsp_test', userId: 'usr_test', role: 'owner' as const };
  },
}));

afterAll(() => {
  mock.module('@/lib/auth', () => actualAuth);
});

const { GET, POST } = await import('../src/app/api/auth/oauth2/authorize/route');

function authorizationUrl(extra = '', overrides: Record<string, string | undefined> = {}): string {
  const params: Record<string, string> = {
    client_id: 'client_test',
    redirect_uri: 'https://client.example/callback',
    response_type: 'code',
    scope: 'openid',
    state: 'state-test',
    code_challenge: 'A'.repeat(43),
    code_challenge_method: 'S256',
  };
  for (const [key, val] of Object.entries(overrides)) {
    if (val === undefined) {
      delete params[key];
    } else {
      params[key] = val;
    }
  }
  return 'https://web.debo.life/api/auth/oauth2/authorize?' + new URLSearchParams(params).toString() + extra;
}

function postRequest(body: BodyInit, headers: Record<string, string> = {}): Request {
  return new Request('https://web.debo.life/api/auth/oauth2/authorize', {
    method: 'POST',
    headers: {
      origin: 'https://web.debo.life',
      cookie: 'better-auth.session_token=session-value',
      'content-type': 'application/json',
      ...headers,
    },
    body,
  });
}

function validConsentBody(overrides: Record<string, unknown> = {}) {
  const data = {
    clientId: 'client_test',
    redirectUri: 'https://client.example/callback',
    scope: 'openid',
    state: 'state-test',
    codeChallenge: 'A'.repeat(43),
    codeChallengeMethod: 'S256',
    action: 'approve',
    ...overrides,
  };
  for (const [key, val] of Object.entries(overrides)) {
    if (val === undefined) {
      delete (data as Record<string, unknown>)[key];
    }
  }
  return JSON.stringify(data);
}

function reset() {
  counters.createdCodes = 0;
  counters.grantedConsents = 0;
  counters.hasConsent = false;
}

describe('OAuth authorization browser boundary', () => {
  it('does not issue authorization codes to API-key-only callers', async () => {
    reset();
    const response = await GET(new Request(authorizationUrl(), {
      headers: { Authorization: 'Bearer debo_live_machine-key' },
    }));
    expect(response.status).toBe(307);
    expect(new URL(response.headers.get('location')!).pathname).toBe('/login');
    expect(counters.createdCodes).toBe(0);
  });

  it('rejects consent POSTs without an interactive browser session', async () => {
    reset();
    const response = await POST(new Request('https://web.debo.life/api/auth/oauth2/authorize', {
      method: 'POST',
      headers: {
        origin: 'https://web.debo.life',
        Authorization: 'Bearer debo_live_machine-key',
        'content-type': 'application/json',
      },
      body: validConsentBody(),
    }));
    expect(response.status).toBe(401);
    expect(counters.grantedConsents).toBe(0);
    expect(counters.createdCodes).toBe(0);
  });

  it('rejects duplicate authorization query parameters', async () => {
    reset();
    const response = await GET(new Request(authorizationUrl('&client_id=client_test'), {
      headers: { cookie: 'better-auth.session_token=session-value' },
    }));
    expect(response.status).toBe(400);
    expect(response.headers.get('cache-control')).toBe('no-store');
  });

  it('rejects non-JSON consent requests', async () => {
    reset();
    const response = await POST(postRequest(validConsentBody(), { 'content-type': 'text/plain' }));
    expect(response.status).toBe(415);
    expect(response.headers.get('x-content-type-options')).toBe('nosniff');
  });

  it('rejects declared oversized consent bodies', async () => {
    reset();
    const response = await POST(postRequest('{}', { 'content-length': String(16 * 1024 + 1) }));
    expect(response.status).toBe(413);
    expect(response.headers.get('cache-control')).toBe('no-store');
  });

  it('enforces the streamed byte limit when Content-Length is inaccurate', async () => {
    reset();
    const oversized = JSON.stringify({ ...JSON.parse(validConsentBody()), state: 's'.repeat(17 * 1024) });
    const response = await POST(postRequest(oversized, { 'content-length': '1' }));
    expect(response.status).toBe(413);
  });

  it('records consent and returns the redirect with private response headers', async () => {
    reset();
    const response = await POST(postRequest(validConsentBody()));
    expect(response.status).toBe(200);
    expect(counters.grantedConsents).toBe(1);
    expect(counters.createdCodes).toBe(1);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(response.headers.get('x-content-type-options')).toBe('nosniff');
    expect((await response.json()).redirectUrl).toContain('code=debo_oac_test-code');
  });

  it('does not cache authorization-code redirects when prior consent exists', async () => {
    reset();
    counters.hasConsent = true;
    const response = await GET(new Request(authorizationUrl(), {
      headers: { cookie: 'better-auth.session_token=session-value' },
    }));
    expect(response.status).toBe(307);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(new URL(response.headers.get('location')!).searchParams.get('code')).toBe('debo_oac_test-code');
  });

  it('rejects authorization GET when state parameter is missing or empty', async () => {
    reset();
    const missingStateRes = await GET(new Request(authorizationUrl('', { state: undefined }), {
      headers: { cookie: 'better-auth.session_token=session-value' },
    }));
    expect(missingStateRes.status).toBe(400);
    expect(missingStateRes.headers.get('cache-control')).toBe('no-store');
    const missingJson = await missingStateRes.json();
    expect(missingJson.error).toBe('invalid_request');

    const emptyStateRes = await GET(new Request(authorizationUrl('', { state: '' }), {
      headers: { cookie: 'better-auth.session_token=session-value' },
    }));
    expect(emptyStateRes.status).toBe(400);
    expect(emptyStateRes.headers.get('cache-control')).toBe('no-store');
    const emptyJson = await emptyStateRes.json();
    expect(emptyJson.error).toBe('invalid_request');
  });

  it('rejects authorization GET with duplicate state parameter', async () => {
    reset();
    const response = await GET(new Request(authorizationUrl('&state=second-state'), {
      headers: { cookie: 'better-auth.session_token=session-value' },
    }));
    expect(response.status).toBe(400);
    expect(response.headers.get('cache-control')).toBe('no-store');
    const json = await response.json();
    expect(json.error).toBe('invalid_request');
    expect(json.error_description).toContain('Duplicate authorization parameters');
  });

  it('rejects consent POST when state is missing or empty', async () => {
    reset();
    const missingRes = await POST(postRequest(validConsentBody({ state: undefined })));
    expect(missingRes.status).toBe(400);
    expect(missingRes.headers.get('cache-control')).toBe('no-store');
    const missingJson = await missingRes.json();
    expect(missingJson.error).toBe('invalid_request');

    const emptyRes = await POST(postRequest(validConsentBody({ state: '' })));
    expect(emptyRes.status).toBe(400);
    expect(emptyRes.headers.get('cache-control')).toBe('no-store');
    const emptyJson = await emptyRes.json();
    expect(emptyJson.error).toBe('invalid_request');
  });

  it('preserves exact state parameter on pre-consented GET redirect', async () => {
    reset();
    counters.hasConsent = true;
    const testState = 'opaque-client-state_xyz123';
    const response = await GET(new Request(authorizationUrl('', { state: testState }), {
      headers: { cookie: 'better-auth.session_token=session-value' },
    }));
    expect(response.status).toBe(307);
    expect(response.headers.get('cache-control')).toBe('no-store');
    const redirectUrl = new URL(response.headers.get('location')!);
    expect(redirectUrl.searchParams.get('state')).toBe(testState);
    expect(redirectUrl.searchParams.get('code')).toBe('debo_oac_test-code');
  });

  it('preserves exact state parameter on consent POST approve redirect', async () => {
    reset();
    const testState = 'custom-approve-state_abc456';
    const response = await POST(postRequest(validConsentBody({ state: testState })));
    expect(response.status).toBe(200);
    expect(counters.grantedConsents).toBe(1);
    expect(counters.createdCodes).toBe(1);
    const json = await response.json();
    const redirectUrl = new URL(json.redirectUrl);
    expect(redirectUrl.searchParams.get('state')).toBe(testState);
    expect(redirectUrl.searchParams.get('code')).toBe('debo_oac_test-code');
  });

  it('preserves exact state parameter on consent POST deny redirect', async () => {
    reset();
    const testState = 'custom-deny-state_def789';
    const response = await POST(postRequest(validConsentBody({ action: 'deny', state: testState })));
    expect(response.status).toBe(200);
    expect(counters.grantedConsents).toBe(0);
    expect(counters.createdCodes).toBe(0);
    const json = await response.json();
    const redirectUrl = new URL(json.redirectUrl);
    expect(redirectUrl.searchParams.get('state')).toBe(testState);
    expect(redirectUrl.searchParams.get('error')).toBe('access_denied');
  });
});
