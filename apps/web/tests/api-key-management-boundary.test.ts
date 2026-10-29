import { afterAll, beforeEach, describe, expect, it, mock } from 'bun:test';
import * as actualAuth from '@/lib/auth';

const state = {
  serviceAvailable: true,
  authStatus: 0,
  listFails: false,
  created: [] as Array<{ name: string; scopes?: string[]; expiresInDays?: number }>,
  updated: [] as Array<{
    id: string;
    input: { name?: string; enabled?: boolean; scopes?: string[] };
  }>,
  revoked: [] as string[],
  rotated: [] as Array<{ id: string; expiresInDays?: number }>,
};

const keyRecord = {
  id: 'key_test',
  name: 'Test key',
  start: 'debo_live_abc...',
  prefix: 'debo_live_',
  workspaceId: 'wsp_test',
  userId: 'usr_test',
  scopes: ['memory.read'],
  enabled: true,
  rateLimitMax: 100,
  rateLimitTimeWindow: 60000,
  requestCount: 0,
  createdAt: '2026-10-26T00:00:00.000Z',
  updatedAt: '2026-10-26T00:00:00.000Z',
};

const mockService = {
  listApiKeys: async (_ctx: unknown) => {
    if (state.listFails) throw new Error('private database detail must not be returned');
    return [keyRecord];
  },
  createApiKey: async (
    _ctx: unknown,
    input: { name: string; scopes?: string[]; expiresInDays?: number },
  ) => {
    state.created.push(input);
    return { keyRecord, secretKey: 'debo_live_one-time-secret' };
  },
  updateApiKey: async (
    _ctx: unknown,
    id: string,
    input: { name?: string; enabled?: boolean; scopes?: string[] },
  ) => {
    state.updated.push({ id, input });
    return keyRecord;
  },
  revokeApiKey: async (_ctx: unknown, id: string) => {
    state.revoked.push(id);
    return true;
  },
  rotateApiKey: async (_ctx: unknown, id: string, expiresInDays?: number) => {
    state.rotated.push({ id, expiresInDays });
    return { keyRecord, secretKey: 'debo_live_rotated-secret' };
  },
};

mock.module('@/lib/auth', () => ({
  ...actualAuth,
  getApiKeyService: () => state.serviceAvailable ? mockService : null,
  resolveTenantContext: async (_request: Request, _options?: unknown) => {
    if (state.authStatus) {
      const message = state.authStatus === 403 ? 'Forbidden' : 'Authentication required';
      throw Object.assign(new Error(message), { statusCode: state.authStatus });
    }
    return { workspaceId: 'wsp_test', userId: 'usr_test', role: 'owner' as const };
  },
}));

afterAll(() => {
  mock.module('@/lib/auth', () => actualAuth);
});

const { GET: listKeys, POST: createKey } = await import('../src/app/api/auth/api-keys/route');
const { DELETE: revokeKey, PATCH: updateKey, POST: rotateKey } =
  await import('../src/app/api/auth/api-keys/[id]/route');

function resetState() {
  state.serviceAvailable = true;
  state.authStatus = 0;
  state.listFails = false;
  state.created.length = 0;
  state.updated.length = 0;
  state.revoked.length = 0;
  state.rotated.length = 0;
}

function expectPrivate(response: Response) {
  expect(response.headers.get('cache-control')).toBe('no-store');
  expect(response.headers.get('pragma')).toBe('no-cache');
  expect(response.headers.get('x-content-type-options')).toBe('nosniff');
}

function jsonRequest(
  url: string,
  method: string,
  body: string,
  headers: Record<string, string> = {},
) {
  return new Request(url, {
    method,
    headers: {
      origin: new URL(url).origin,
      cookie: 'better-auth.session_token=session-value',
      'content-type': 'application/json',
      ...headers,
    },
    body,
  });
}

function createBody(overrides: Record<string, unknown> = {}) {
  return JSON.stringify({
    name: 'CLI key',
    scopes: ['memory.read', 'memory.write'],
    expiresInDays: 30,
    ...overrides,
  });
}

describe('first-party API key management boundary', () => {
  beforeEach(resetState);

  it('marks key-list responses private and does not return plaintext secrets', async () => {
    const response = await listKeys(new Request('https://web.debo.life/api/auth/api-keys'));
    expect(response.status).toBe(200);
    expectPrivate(response);
    const payload = await response.json();
    expect(payload.keys).toHaveLength(1);
    expect(payload.keys[0].secretKey).toBeUndefined();
  });

  it('returns a one-time key only from successful creation and marks it private', async () => {
    const response = await createKey(jsonRequest(
      'https://web.debo.life/api/auth/api-keys',
      'POST',
      createBody(),
    ));
    expect(response.status).toBe(201);
    expectPrivate(response);
    expect((await response.json()).secretKey).toBe('debo_live_one-time-secret');
    expect(state.created).toHaveLength(1);
    expect(state.created[0]?.name).toBe('CLI key');
  });

  it('rejects non-JSON and declared or actual oversized bodies before mutation', async () => {
    const wrongType = await createKey(jsonRequest(
      'https://web.debo.life/api/auth/api-keys',
      'POST',
      createBody(),
      { 'content-type': 'text/plain' },
    ));
    expect(wrongType.status).toBe(415);

    const declared = await createKey(jsonRequest(
      'https://web.debo.life/api/auth/api-keys',
      'POST',
      '{}',
      { 'content-length': String(16 * 1024 + 1) },
    ));
    expect(declared.status).toBe(413);

    const actual = await createKey(jsonRequest(
      'https://web.debo.life/api/auth/api-keys',
      'POST',
      createBody({ name: 'x'.repeat(17 * 1024) }),
      { 'content-length': '1' },
    ));
    expect(actual.status).toBe(413);
    expectPrivate(actual);
    expect(state.created).toHaveLength(0);
  });

  it('rejects malformed, non-object, unknown-field, and invalid-type bodies', async () => {
    expect((await createKey(jsonRequest(
      'https://web.debo.life/api/auth/api-keys', 'POST', '{',
    ))).status).toBe(400);
    expect((await createKey(jsonRequest(
      'https://web.debo.life/api/auth/api-keys', 'POST', '[]',
    ))).status).toBe(400);
    expect((await createKey(jsonRequest(
      'https://web.debo.life/api/auth/api-keys',
      'POST',
      createBody({ workspaceId: 'wsp_attacker' }),
    ))).status).toBe(400);
    expect((await createKey(jsonRequest(
      'https://web.debo.life/api/auth/api-keys', 'POST', createBody({ scopes: ['memory.read', 1] }),
    ))).status).toBe(400);
    expect((await createKey(jsonRequest(
      'https://web.debo.life/api/auth/api-keys', 'POST', createBody({ expiresInDays: '30' }),
    ))).status).toBe(400);
    expect(state.created).toHaveLength(0);
  });

  it('rejects duplicate scopes, oversized names, and out-of-range expiry', async () => {
    expect((await createKey(jsonRequest(
      'https://web.debo.life/api/auth/api-keys',
      'POST',
      createBody({ scopes: ['memory.read', 'memory.read'] }),
    ))).status).toBe(400);
    expect((await createKey(jsonRequest(
      'https://web.debo.life/api/auth/api-keys',
      'POST',
      createBody({ scopes: ['memory.read', 'workspace.delete'] }),
    ))).status).toBe(400);
    expect((await createKey(jsonRequest(
      'https://web.debo.life/api/auth/api-keys', 'POST', createBody({ name: 'x'.repeat(101) }),
    ))).status).toBe(400);
    expect((await createKey(jsonRequest(
      'https://web.debo.life/api/auth/api-keys', 'POST', createBody({ expiresInDays: 3651 }),
    ))).status).toBe(400);
    expect(state.created).toHaveLength(0);
  });

  it('rejects invalid update types and unknown fields before changing a key', async () => {
    const invalidEnabled = await updateKey(
      jsonRequest(
        'https://web.debo.life/api/auth/api-keys/key_test',
        'PATCH',
        JSON.stringify({ enabled: 'false' }),
      ),
      { params: Promise.resolve({ id: 'key_test' }) },
    );
    const unknownField = await updateKey(
      jsonRequest(
        'https://web.debo.life/api/auth/api-keys/key_test',
        'PATCH',
        JSON.stringify({ workspaceId: 'wsp_attacker' }),
      ),
      { params: Promise.resolve({ id: 'key_test' }) },
    );
    expect(invalidEnabled.status).toBe(400);
    expect(unknownField.status).toBe(400);
    expect(state.updated).toHaveLength(0);
    expectPrivate(invalidEnabled);
  });

  it('does not rotate a key when the request JSON is malformed', async () => {
    const response = await rotateKey(
      jsonRequest('https://web.debo.life/api/auth/api-keys/key_test', 'POST', '{'),
      { params: Promise.resolve({ id: 'key_test' }) },
    );
    expect(response.status).toBe(400);
    expectPrivate(response);
    expect(state.rotated).toHaveLength(0);
  });

  it('permits an empty rotation object but rejects unknown rotation fields', async () => {
    const invalid = await rotateKey(
      jsonRequest(
        'https://web.debo.life/api/auth/api-keys/key_test',
        'POST',
        JSON.stringify({ workspaceId: 'wsp_attacker' }),
      ),
      { params: Promise.resolve({ id: 'key_test' }) },
    );
    expect(invalid.status).toBe(400);
    expect(state.rotated).toHaveLength(0);

    const valid = await rotateKey(
      jsonRequest('https://web.debo.life/api/auth/api-keys/key_test', 'POST', '{}'),
      { params: Promise.resolve({ id: 'key_test' }) },
    );
    expect(valid.status).toBe(200);
    expectPrivate(valid);
    expect((await valid.json()).secretKey).toBe('debo_live_rotated-secret');
    expect(state.rotated).toHaveLength(1);
  });

  it('authenticates before parsing mutation bodies', async () => {
    state.authStatus = 401;
    const response = await createKey(jsonRequest(
      'https://web.debo.life/api/auth/api-keys', 'POST', '{',
    ));
    expect(response.status).toBe(401);
    expectPrivate(response);
    expect(state.created).toHaveLength(0);
  });

  it('returns private 503s when the service is unavailable', async () => {
    state.serviceAvailable = false;
    const response = await listKeys(new Request('https://web.debo.life/api/auth/api-keys'));
    expect(response.status).toBe(503);
    expectPrivate(response);
  });

  it('does not leak database details in error responses', async () => {
    state.listFails = true;
    const originalError = console.error;
    console.error = () => {};
    try {
      const response = await listKeys(new Request('https://web.debo.life/api/auth/api-keys'));
      expect(response.status).toBe(500);
      expectPrivate(response);
      expect(await response.text()).not.toContain('private database detail');
    } finally {
      console.error = originalError;
    }
  });

  it('keeps revoke responses private and validates bounded identifiers', async () => {
    const invalid = await revokeKey(
      new Request(
        'https://web.debo.life/api/auth/api-keys/' + 'x'.repeat(129),
        { method: 'DELETE' },
      ),
      { params: Promise.resolve({ id: 'x'.repeat(129) }) },
    );
    expect(invalid.status).toBe(400);
    expect(state.revoked).toHaveLength(0);

    const valid = await revokeKey(
      new Request('https://web.debo.life/api/auth/api-keys/key_test', { method: 'DELETE' }),
      { params: Promise.resolve({ id: 'key_test' }) },
    );
    expect(valid.status).toBe(200);
    expectPrivate(valid);
    expect(state.revoked).toEqual(['key_test']);
  });
});
