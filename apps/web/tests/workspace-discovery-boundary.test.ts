import { describe, expect, it } from 'bun:test';

describe('GET /api/workspaces session-only boundary', () => {
  it('returns no-store headers on missing-session errors', async () => {
    const { GET } = await import('../src/app/api/workspaces/route');
    const response = await GET(new Request('https://web.debo.life/api/workspaces'));
    expect(response.status).toBe(401);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(response.headers.get('pragma')).toBe('no-cache');
    expect(response.headers.get('x-content-type-options')).toBe('nosniff');
  });

  it('rejects machine credentials even when a browser cookie is present', async () => {
    const { GET } = await import('../src/app/api/workspaces/route');
    for (const headers of [
      {
        cookie: 'better-auth.session_token=session-value',
        'x-api-key': 'debo_live_machine',
      },
      {
        cookie: 'better-auth.session_token=session-value',
        authorization: 'bearer debo_oat_machine',
      },
    ]) {
      const response = await GET(new Request('https://web.debo.life/api/workspaces', { headers }));
      expect(response.status).toBe(401);
      expect(response.headers.get('cache-control')).toBe('no-store');
      expect(response.headers.get('pragma')).toBe('no-cache');
      expect(response.headers.get('x-content-type-options')).toBe('nosniff');
    }
  });
});
