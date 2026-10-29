import { afterAll, beforeEach, describe, expect, it, mock } from 'bun:test';
import * as actualAuth from '@/lib/auth';

const state = {
  authFails: false,
  serviceAvailable: true,
  serviceFails: false,
  calls: [] as Array<[string, string, string]>,
};

const mockConsentService = {
  revokeConsent: async (userId: string, clientId: string, workspaceId: string) => {
    state.calls.push([userId, clientId, workspaceId]);
    if (state.serviceFails) throw new Error('database detail must not escape');
    return true;
  },
};

mock.module('@/lib/auth', () => ({
  ...actualAuth,
  getOAuthConsentService: () => state.serviceAvailable ? mockConsentService : null,
  resolveBrowserSessionTenantContext: async (_request: Request) => {
    if (state.authFails) throw new Error('session rejected');
    return { userId: 'usr_test', workspaceId: 'wsp_test', role: 'member' as const };
  },
}));

afterAll(() => {
  mock.module('@/lib/auth', () => actualAuth);
});

const { DELETE } = await import('../src/app/api/oauth/consents/route');

function resetState() {
  state.authFails = false;
  state.serviceAvailable = true;
  state.serviceFails = false;
  state.calls.length = 0;
}

function request(url = 'https://web.debo.life/api/oauth/consents?clientId=client_test') {
  return new Request(url, {
    method: 'DELETE',
    headers: {
      origin: new URL(url).origin,
      cookie: 'better-auth.session_token=session-value',
    },
  });
}

describe('OAuth consent revocation boundary', () => {
  beforeEach(resetState);

  it('requires an interactive browser session before revoking anything', async () => {
    state.authFails = true;
    const response = await DELETE(request());
    expect(response.status).toBe(401);
    expect(state.calls).toHaveLength(0);
    expect(response.headers.get('cache-control')).toBe('no-store');
  });

  it('rejects duplicate, missing and malformed client IDs', async () => {
    expect((await DELETE(request('https://web.debo.life/api/oauth/consents'))).status).toBe(400);
    expect((await DELETE(request('https://web.debo.life/api/oauth/consents?clientId=client_a&clientId=client_b'))).status).toBe(400);
    expect((await DELETE(request('https://web.debo.life/api/oauth/consents?clientId=client_%2F..'))).status).toBe(400);
    expect(state.calls).toHaveLength(0);
  });

  it('uses only the canonical session identity and returns private success', async () => {
    const response = await DELETE(request());
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ success: true });
    expect(state.calls).toEqual([['usr_test', 'client_test', 'wsp_test']]);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(response.headers.get('pragma')).toBe('no-cache');
    expect(response.headers.get('x-content-type-options')).toBe('nosniff');
  });

  it('fails closed when the service is unavailable or fails internally', async () => {
    state.serviceAvailable = false;
    expect((await DELETE(request())).status).toBe(503);
    state.serviceAvailable = true;
    state.serviceFails = true;
    const response = await DELETE(request());
    expect(response.status).toBe(503);
    expect(await response.text()).not.toContain('database detail');
    expect(response.headers.get('cache-control')).toBe('no-store');
  });
});
