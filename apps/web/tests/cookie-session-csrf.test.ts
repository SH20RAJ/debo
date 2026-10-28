import { describe, expect, it } from 'bun:test';
import { isSameOriginRequest, rejectCrossOriginSessionMutation } from '../src/lib/csrf';

const SESSION_COOKIE = 'better-auth.session_token=csrf-test-session';

function request(path: string, method = 'POST', extraHeaders: Record<string, string> = {}): Request {
  return new Request(`https://web.debo.life${path}`, {
    method,
    headers: {
      cookie: SESSION_COOKIE,
      origin: 'https://attacker.example',
      'content-type': 'application/json',
      ...extraHeaders,
    },
    ...(method === 'GET' || method === 'HEAD' ? {} : { body: '{}' }),
  });
}

describe('cookie-session CSRF boundary', () => {
  it('rejects a cross-origin session mutation before application work', () => {
    const response = rejectCrossOriginSessionMutation(request('/api/example'));
    expect(response?.status).toBe(403);
    expect(response?.headers.get('cache-control')).toBe('no-store');
    expect(response?.headers.get('x-content-type-options')).toBe('nosniff');
  });

  it('allows a same-origin session mutation through to normal authentication and authorization', () => {
    const response = rejectCrossOriginSessionMutation(request('/api/example', 'POST', {
      origin: 'https://web.debo.life',
    }));
    expect(response).toBeNull();
  });

  it('uses a same-origin Referer only when Origin is absent', () => {
    const req = new Request('https://web.debo.life/api/example', {
      method: 'POST',
      headers: {
        cookie: SESSION_COOKIE,
        referer: 'https://web.debo.life/settings',
      },
      body: '{}',
    });
    expect(isSameOriginRequest(req)).toBe(true);
  });

  it('rejects a cross-origin Referer when Origin is absent', () => {
    const req = new Request('https://web.debo.life/api/example', {
      method: 'POST',
      headers: {
        cookie: SESSION_COOKIE,
        referer: 'https://attacker.example/forged',
      },
      body: '{}',
    });
    expect(isSameOriginRequest(req)).toBe(false);
  });

  it('rejects a malformed Referer when Origin is absent', () => {
    const req = new Request('https://web.debo.life/api/example', {
      method: 'POST',
      headers: {
        cookie: SESSION_COOKIE,
        referer: 'https://[',
      },
      body: '{}',
    });
    expect(isSameOriginRequest(req)).toBe(false);
  });

  it('rejects opaque Origin even when Referer is same-origin', () => {
    const req = new Request('https://web.debo.life/api/example', {
      method: 'POST',
      headers: {
        cookie: SESSION_COOKIE,
        origin: 'null',
        referer: 'https://web.debo.life/settings',
      },
      body: '{}',
    });
    expect(isSameOriginRequest(req)).toBe(false);
  });

  it('rejects malformed Origin and missing Origin/Referer context', () => {
    const malformed = new Request('https://web.debo.life/api/example', {
      method: 'POST',
      headers: { cookie: SESSION_COOKIE, origin: 'https://[' },
      body: '{}',
    });
    const missing = new Request('https://web.debo.life/api/example', {
      method: 'POST',
      headers: { cookie: SESSION_COOKIE },
      body: '{}',
    });
    expect(isSameOriginRequest(malformed)).toBe(false);
    expect(isSameOriginRequest(missing)).toBe(false);
  });

  it('does not let an empty Authorization header suppress cookie-origin validation', () => {
    const response = rejectCrossOriginSessionMutation(request('/api/example', 'POST', {
      authorization: '',
    }));
    expect(response?.status).toBe(403);
  });

  it('does not let an empty x-api-key header suppress cookie-origin validation', () => {
    const response = rejectCrossOriginSessionMutation(request('/api/example', 'POST', {
      'x-api-key': '',
    }));
    expect(response?.status).toBe(403);
  });

  it('does not let whitespace-only credential headers suppress cookie-origin validation', () => {
    const authorization = rejectCrossOriginSessionMutation(request('/api/example', 'POST', {
      authorization: '   ',
    }));
    const apiKey = rejectCrossOriginSessionMutation(request('/api/example', 'POST', {
      'x-api-key': '   ',
    }));
    expect(authorization?.status).toBe(403);
    expect(apiKey?.status).toBe(403);
  });
  it('keeps unsupported Authorization values inside cookie-origin validation when auth falls back to the session', () => {
    const bearer = rejectCrossOriginSessionMutation(request('/api/example', 'POST', {
      authorization: 'Bearer explicit-client-credential',
    }));
    const basic = rejectCrossOriginSessionMutation(request('/api/example', 'POST', {
      authorization: 'Basic explicit-client-credential',
    }));
    const lowercaseBearer = rejectCrossOriginSessionMutation(request('/api/example', 'POST', {
      authorization: 'bearer debo_live_test',
    }));

    expect(bearer?.status).toBe(403);
    expect(basic?.status).toBe(403);
    expect(lowercaseBearer?.status).toBe(403);
  });

  it('does not apply the cookie-origin guard to recognized explicit credential paths', () => {
    const firstPartyKey = rejectCrossOriginSessionMutation(request('/api/example', 'POST', {
      authorization: 'Bearer debo_live_test',
    }));
    const oauthToken = rejectCrossOriginSessionMutation(request('/api/example', 'POST', {
      authorization: 'Bearer debo_oat_test',
    }));
    const apiKeyHeader = rejectCrossOriginSessionMutation(request('/api/example', 'POST', {
      'x-api-key': 'debo_live_test',
    }));

    expect(firstPartyKey).toBeNull();
    expect(oauthToken).toBeNull();
    expect(apiKeyHeader).toBeNull();
  });
});

type MutationRoute = {
  name: string;
  path: string;
  method: string;
  run: (request: Request) => Promise<Response>;
};

const mutationRoutes: MutationRoute[] = [
  {
    name: 'workspace creation',
    path: '/api/workspaces',
    method: 'POST',
    run: async (req) => (await import('../src/app/api/workspaces/route')).POST(req),
  },
  {
    name: 'journal creation',
    path: '/api/journal',
    method: 'POST',
    run: async (req) => (await import('../src/app/api/journal/route')).POST(req),
  },
  {
    name: 'journal update',
    path: '/api/journal/jrn_test',
    method: 'PUT',
    run: async (req) => (await import('../src/app/api/journal/[id]/route')).PUT(req, {
      params: Promise.resolve({ id: 'jrn_test' }),
    }),
  },
  {
    name: 'journal deletion remains guarded while unavailable',
    path: '/api/journal/jrn_test',
    method: 'DELETE',
    run: async (req) => (await import('../src/app/api/journal/[id]/route')).DELETE(req),
  },
  {
    name: 'API-key creation',
    path: '/api/auth/api-keys',
    method: 'POST',
    run: async (req) => (await import('../src/app/api/auth/api-keys/route')).POST(req),
  },
  {
    name: 'API-key revocation',
    path: '/api/auth/api-keys/key_test',
    method: 'DELETE',
    run: async (req) => (await import('../src/app/api/auth/api-keys/[id]/route')).DELETE(req, {
      params: Promise.resolve({ id: 'key_test' }),
    }),
  },
  {
    name: 'API-key update',
    path: '/api/auth/api-keys/key_test',
    method: 'PATCH',
    run: async (req) => (await import('../src/app/api/auth/api-keys/[id]/route')).PATCH(req, {
      params: Promise.resolve({ id: 'key_test' }),
    }),
  },
  {
    name: 'API-key rotation',
    path: '/api/auth/api-keys/key_test',
    method: 'POST',
    run: async (req) => (await import('../src/app/api/auth/api-keys/[id]/route')).POST(req, {
      params: Promise.resolve({ id: 'key_test' }),
    }),
  },
  {
    name: 'agent UI action',
    path: '/api/agent/ui-actions',
    method: 'POST',
    run: async (req) => (await import('../src/app/api/agent/ui-actions/route')).POST(req),
  },
  {
    name: 'chat request',
    path: '/api/chat',
    method: 'POST',
    run: async (req) => (await import('../src/app/api/chat/route')).POST(req),
  },
  {
    name: 'OAuth client registration',
    path: '/api/oauth/clients',
    method: 'POST',
    run: async (req) => (await import('../src/app/api/oauth/clients/route')).POST(req),
  },
  {
    name: 'OAuth client deletion',
    path: '/api/oauth/clients?clientId=client_test',
    method: 'DELETE',
    run: async (req) => (await import('../src/app/api/oauth/clients/route')).DELETE(req),
  },
  {
    name: 'OAuth consent revocation',
    path: '/api/oauth/consents?clientId=client_test',
    method: 'DELETE',
    run: async (req) => (await import('../src/app/api/oauth/consents/route')).DELETE(req),
  },
  {
    name: 'privacy purge remains guarded while unavailable',
    path: '/api/privacy/purge',
    method: 'POST',
    run: async (req) => (await import('../src/app/api/privacy/purge/route')).POST(req),
  },
  {
    name: 'OAuth consent submission',
    path: '/api/auth/oauth2/authorize',
    method: 'POST',
    run: async (req) => (await import('../src/app/api/auth/oauth2/authorize/route')).POST(req),
  },
  {
    name: 'workspace switching',
    path: '/api/workspaces/switch',
    method: 'POST',
    run: async (req) => (await import('../src/app/api/workspaces/switch/route')).POST(req),
  },
];

describe('cookie-authenticated mutation routes', () => {
  for (const route of mutationRoutes) {
    it(`rejects cross-origin cookie mutations for ${route.name}`, async () => {
      const response = await route.run(request(route.path, route.method));
      expect(response.status).toBe(403);
      expect(response.headers.get('cache-control')).toBe('no-store');
      expect(response.headers.get('x-content-type-options')).toBe('nosniff');
    });
  }
});
