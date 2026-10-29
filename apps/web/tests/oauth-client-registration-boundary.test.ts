import { afterAll, beforeEach, describe, expect, it, mock } from 'bun:test';
import * as actualAuth from '@/lib/auth';

const state = {
  serviceAvailable: true,
  authStatus: 0,
  listFails: false,
  role: 'owner' as 'owner' | 'admin' | 'member' | 'viewer' | 'guest',
  userId: 'usr_test',
  listCalls: [] as Array<{ workspaceId: string; ownerUserId?: string }>,
  registrations: [] as Array<Record<string, unknown>>,
  deletedClientIds: [] as string[],
  deleteCalls: [] as Array<{ clientId: string; workspaceId: string; actorUserId: string }>,
};

const mockClientService = {
  listClients: async (workspaceId: string, ownerUserId?: string) => {
    state.listCalls.push({ workspaceId, ownerUserId });
    if (state.listFails) throw new Error('database detail must not be returned');
    return [{
      id: 'client_test',
      name: 'Test application',
      description: null,
      logoUrl: null,
      websiteUrl: null,
      redirectUris: ['https://client.example/callback'],
      allowedScopes: ['openid', 'profile'],
      workspaceId,
      ownerUserId: ownerUserId ?? 'usr_test',
      isPublic: false,
      secretHash: 'never-return-this-hash',
      createdAt: new Date('2026-10-26T00:00:00.000Z'),
      updatedAt: new Date('2026-10-26T00:00:00.000Z'),
    }];
  },
  registerClient: async (params: Record<string, unknown>) => {
    state.registrations.push(params);
    return {
      client: {
        id: 'client_test',
        name: params.name,
        description: params.description ?? null,
        logoUrl: params.logoUrl ?? null,
        websiteUrl: params.websiteUrl ?? null,
        redirectUris: params.redirectUris,
        allowedScopes: params.allowedScopes ?? ['openid', 'profile', 'email'],
        workspaceId: params.workspaceId,
        ownerUserId: params.ownerUserId,
        isPublic: params.isPublic ?? false,
        secretHash: 'never-return-this-hash',
        createdAt: new Date('2026-10-26T00:00:00.000Z'),
        updatedAt: new Date('2026-10-26T00:00:00.000Z'),
      },
      clientSecret: params.isPublic === true ? undefined : 'debo_sec_one-time-secret',
    };
  },
  deleteClient: async (clientId: string, workspaceId: string, actorUserId: string) => {
    state.deletedClientIds.push(clientId);
    state.deleteCalls.push({ clientId, workspaceId, actorUserId });
    return true;
  },
};

mock.module('@/lib/auth', () => ({
  ...actualAuth,
  getOAuthClientService: () => state.serviceAvailable ? mockClientService : null,
  resolveTenantContext: async (
    _request: Request,
    options?: { requiredRole?: 'owner' | 'admin' | 'member' | 'viewer' | 'guest' },
  ) => {
    if (state.authStatus) {
      throw Object.assign(new Error('synthetic auth failure'), { statusCode: state.authStatus });
    }
    const hierarchy = { guest: 0, viewer: 0, member: 1, admin: 2, owner: 3 };
    if (options?.requiredRole && hierarchy[state.role] < hierarchy[options.requiredRole]) {
      throw Object.assign(new Error('insufficient role'), { statusCode: 403 });
    }
    return { workspaceId: 'wsp_test', userId: state.userId, role: state.role };
  },
}));

afterAll(() => {
  mock.module('@/lib/auth', () => actualAuth);
});

const { DELETE, GET, POST } = await import('../src/app/api/oauth/clients/route');

function resetState() {
  state.serviceAvailable = true;
  state.authStatus = 0;
  state.listFails = false;
  state.role = 'owner';
  state.userId = 'usr_test';
  state.listCalls.length = 0;
  state.registrations.length = 0;
  state.deletedClientIds.length = 0;
  state.deleteCalls.length = 0;
}

function postRequest(body: string, headers: Record<string, string> = {}) {
  return new Request('https://web.debo.life/api/oauth/clients', {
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

function validBody(overrides: Record<string, unknown> = {}) {
  return JSON.stringify({
    name: 'Test application',
    description: 'A test client',
    websiteUrl: 'https://client.example',
    redirectUris: ['https://client.example/callback'],
    allowedScopes: ['openid', 'profile'],
    isPublic: false,
    ...overrides,
  });
}

describe('OAuth developer client registration boundary', () => {
  beforeEach(resetState);

  it('uses private response headers and strips secret hashes from client lists', async () => {
    const response = await GET(new Request('https://web.debo.life/api/oauth/clients'));
    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(response.headers.get('pragma')).toBe('no-cache');
    expect(response.headers.get('x-content-type-options')).toBe('nosniff');
    const payload = await response.json();
    expect(payload.clients).toHaveLength(1);
    expect(payload.clients[0].secretHash).toBeUndefined();
  });

  it('limits client listing to members and scopes ordinary members to their own apps', async () => {
    state.role = 'member';
    state.userId = 'usr_member';

    const response = await GET(new Request('https://web.debo.life/api/oauth/clients'));
    expect(response.status).toBe(200);
    expect(state.listCalls).toEqual([{ workspaceId: 'wsp_test', ownerUserId: 'usr_member' }]);

    state.role = 'viewer';
    state.userId = 'usr_viewer';
    state.listCalls.length = 0;
    const denied = await GET(new Request('https://web.debo.life/api/oauth/clients'));
    expect(denied.status).toBe(403);
    expect(state.listCalls).toHaveLength(0);
  });

  it('returns a one-time client secret but never the stored secret hash', async () => {
    const response = await POST(postRequest(validBody()));
    expect(response.status).toBe(201);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(response.headers.get('x-content-type-options')).toBe('nosniff');
    const payload = await response.json();
    expect(payload.client.id).toBe('client_test');
    expect(payload.client.secretHash).toBeUndefined();
    expect(payload.clientSecret).toBe('debo_sec_one-time-secret');
    expect(state.registrations).toHaveLength(1);
    const registration = state.registrations[0];
    expect(registration?.workspaceId).toBe('wsp_test');
    expect(registration?.ownerUserId).toBe('usr_test');
  });

  it('rejects non-JSON content types before reading registration data', async () => {
    const response = await POST(postRequest(validBody(), { 'content-type': 'text/plain' }));
    expect(response.status).toBe(415);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(state.registrations).toHaveLength(0);
  });

  it('rejects declared oversized registration bodies', async () => {
    const response = await POST(postRequest('{}', { 'content-length': String(16 * 1024 + 1) }));
    expect(response.status).toBe(413);
    expect(response.headers.get('x-content-type-options')).toBe('nosniff');
    expect(state.registrations).toHaveLength(0);
  });

  it('counts actual streamed bytes when Content-Length is inaccurate', async () => {
    const oversized = validBody({ name: 'x'.repeat(17 * 1024) });
    const response = await POST(postRequest(oversized, { 'content-length': '1' }));
    expect(response.status).toBe(413);
    expect(state.registrations).toHaveLength(0);
  });

  it('rejects malformed JSON, arrays, unknown fields, and invalid field types', async () => {
    expect((await POST(postRequest('{'))).status).toBe(400);
    expect((await POST(postRequest('[]'))).status).toBe(400);
    expect((await POST(postRequest(validBody({ workspaceId: 'wsp_attacker' })))).status).toBe(400);
    expect((await POST(postRequest(validBody({ isPublic: 'true' })))).status).toBe(400);
    expect(state.registrations).toHaveLength(0);
  });

  it('rejects duplicate scopes, duplicate redirect URIs, and oversized names', async () => {
    expect((await POST(postRequest(validBody({ allowedScopes: ['openid', 'openid'] })))).status).toBe(400);
    expect((await POST(postRequest(validBody({ redirectUris: [
      'https://client.example/callback',
      'https://client.example/callback',
    ] })))).status).toBe(400);
    expect((await POST(postRequest(validBody({ name: 'x'.repeat(101) })))).status).toBe(400);
    expect(state.registrations).toHaveLength(0);
  });

  it('does not parse the body when authentication fails', async () => {
    state.authStatus = 401;
    const response = await POST(postRequest('{'));
    expect(response.status).toBe(401);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(state.registrations).toHaveLength(0);
  });

  it('does not expose database errors and keeps failed reads private', async () => {
    state.listFails = true;
    const response = await GET(new Request('https://web.debo.life/api/oauth/clients'));
    expect(response.status).toBe(503);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(await response.text()).not.toContain('database detail');
  });

  it('rejects repeated clientId query parameters and keeps delete responses private', async () => {
    const response = await DELETE(new Request(
      'https://web.debo.life/api/oauth/clients?clientId=client_test&clientId=client_other',
      { method: 'DELETE' },
    ));
    expect(response.status).toBe(400);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(response.headers.get('x-content-type-options')).toBe('nosniff');
    expect(state.deletedClientIds).toHaveLength(0);
  });

  it('passes the canonical actor to deletion and rejects non-admin roles before mutation', async () => {
    state.role = 'admin';
    state.userId = 'usr_admin';
    const deleted = await DELETE(new Request(
      'https://web.debo.life/api/oauth/clients?clientId=client_test',
      { method: 'DELETE' },
    ));
    expect(deleted.status).toBe(200);
    expect(state.deleteCalls).toEqual([{
      clientId: 'client_test',
      workspaceId: 'wsp_test',
      actorUserId: 'usr_admin',
    }]);

    state.role = 'member';
    state.deleteCalls.length = 0;
    const denied = await DELETE(new Request(
      'https://web.debo.life/api/oauth/clients?clientId=client_test',
      { method: 'DELETE' },
    ));
    expect(denied.status).toBe(403);
    expect(state.deleteCalls).toHaveLength(0);
  });

  it('returns 503 when the OAuth service is unavailable', async () => {
    state.serviceAvailable = false;
    const response = await GET(new Request('https://web.debo.life/api/oauth/clients'));
    expect(response.status).toBe(503);
    expect(response.headers.get('cache-control')).toBe('no-store');
  });
});
