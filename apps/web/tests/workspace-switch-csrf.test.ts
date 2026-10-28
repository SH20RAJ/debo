import { describe, expect, it } from 'bun:test';
import { isSameOriginRequest } from '../src/lib/csrf';

describe('same-origin mutation guard', () => {
  it('accepts an exact same-origin Origin header', () => {
    expect(isSameOriginRequest(new Request('https://web.debo.life/api/workspaces/switch', {
      method: 'POST',
      headers: { origin: 'https://web.debo.life' },
    }))).toBe(true);
  });

  it('uses a same-origin Referer only when Origin is absent', () => {
    expect(isSameOriginRequest(new Request('https://web.debo.life/api/workspaces/switch', {
      method: 'POST',
      headers: { referer: 'https://web.debo.life/app/settings?tab=workspaces' },
    }))).toBe(true);
  });

  it('rejects cross-origin, opaque, missing, and malformed origin context', () => {
    const requests = [
      new Request('https://web.debo.life/api/workspaces/switch', {
        method: 'POST',
        headers: { origin: 'https://attacker.example' },
      }),
      new Request('https://web.debo.life/api/workspaces/switch', {
        method: 'POST',
        headers: { origin: 'null', referer: 'https://web.debo.life/app' },
      }),
      new Request('https://web.debo.life/api/workspaces/switch', { method: 'POST' }),
      new Request('https://web.debo.life/api/workspaces/switch', {
        method: 'POST',
        headers: { origin: 'not-an-origin', referer: 'https://web.debo.life/app' },
      }),
      new Request('https://web.debo.life/api/workspaces/switch', {
        method: 'POST',
        headers: { origin: 'https://web.debo.life/path' },
      }),
    ];

    for (const request of requests) {
      expect(isSameOriginRequest(request)).toBe(false);
    }
  });
});

describe('workspace switch CSRF boundary', () => {
  it('rejects cross-origin cookie-authenticated mutations before service access', async () => {
    const { POST } = await import('../src/app/api/workspaces/switch/route');
    const response = await POST(new Request('https://web.debo.life/api/workspaces/switch', {
      method: 'POST',
      headers: {
        cookie: 'better-auth.session_token=session-token',
        origin: 'https://attacker.example',
        'content-type': 'application/json',
      },
      body: JSON.stringify({ targetWorkspaceId: 'wsp_target' }),
    }));

    expect(response.status).toBe(403);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(response.headers.get('x-content-type-options')).toBe('nosniff');
  });

  it('rejects cookie-authenticated mutations when Origin and Referer are both absent', async () => {
    const { POST } = await import('../src/app/api/workspaces/switch/route');
    const response = await POST(new Request('https://web.debo.life/api/workspaces/switch', {
      method: 'POST',
      headers: {
        cookie: 'better-auth.session_token=session-token',
        'content-type': 'application/json',
      },
      body: JSON.stringify({ targetWorkspaceId: 'wsp_target' }),
    }));

    expect(response.status).toBe(403);
  });
});
