import { describe, expect, it } from 'bun:test';
import { isDisabledBetterAuthApiKeyPluginRoute } from '../src/lib/auth-plugin-route-policy';

describe('Better Auth API-key plugin route containment', () => {
  it('blocks every built-in API-key management endpoint before auth dispatch', async () => {
    const { GET, POST } = await import('../src/app/api/auth/[...all]/route');
    const paths = [
      '/api/auth/api-key/create',
      '/api/auth/api-key/get?id=key_123',
      '/api/auth/api-key/list',
      '/api/auth/api-key/update',
      '/api/auth/api-key/delete',
      '/api/auth/api-key/verify',
      '/api/auth/api-key/delete-all-expired-api-keys',
      '/api/auth/%61pi-key/create',
      '/api/auth/%2561pi-key/create',
      '/api/auth/%252561pi-key/create',
      '/api/auth/%2Fapi-key/create',
      '/api/auth/%252Fapi-key/create',
      '/api/auth/%5Capi-key/create',
      '/api/auth/%255Capi-key/create',
    ];

    for (const path of paths) {
      const getResponse = await GET(new Request(`https://web.debo.life${path}`));
      expect(getResponse.status).toBe(404);
      expect(getResponse.headers.get('cache-control')).toBe('no-store');
      expect(getResponse.headers.get('pragma')).toBe('no-cache');
      expect(getResponse.headers.get('x-content-type-options')).toBe('nosniff');
    }

    const postResponse = await POST(new Request(
      'https://web.debo.life/api/auth/api-key/delete',
      { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{"keyId":"key_123"}' },
    ));
    expect(postResponse.status).toBe(404);
    expect(postResponse.headers.get('cache-control')).toBe('no-store');
  });

  it('does not classify Debo-owned plural routes or unrelated Better Auth routes as plugin routes', () => {
    expect(isDisabledBetterAuthApiKeyPluginRoute('https://web.debo.life/api/auth/api-keys')).toBe(false);
    expect(isDisabledBetterAuthApiKeyPluginRoute('https://web.debo.life/api/auth/api-keys/key_123')).toBe(false);
    expect(isDisabledBetterAuthApiKeyPluginRoute('https://web.debo.life/api/auth/sign-in/email')).toBe(false);
    expect(isDisabledBetterAuthApiKeyPluginRoute('https://web.debo.life/api/auth/oauth2/token')).toBe(false);
  });

  it('fails closed for malformed URLs and malformed path encoding', () => {
    expect(isDisabledBetterAuthApiKeyPluginRoute('not a URL')).toBe(true);
    expect(isDisabledBetterAuthApiKeyPluginRoute('https://web.debo.life/api/auth/%ZZ/create')).toBe(true);
  });
});
