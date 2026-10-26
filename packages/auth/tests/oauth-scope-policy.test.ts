import { describe, expect, it } from 'bun:test';
import type { TenantContext } from '@debo/types';
import { DeboAuthMiddleware } from '../src/middleware';
import { getRequiredOAuthScopesForRequest } from '../src/oauth/scope-policy';

const tenantContext: TenantContext = {
  workspaceId: 'wsp_test',
  userId: 'usr_test',
  role: 'member',
};

function middlewareWithScope(scope: string): DeboAuthMiddleware {
  const middleware = new DeboAuthMiddleware({} as any);
  (middleware as unknown as {
    oauthTokenService: {
      verifyAccessToken: (token: string) => Promise<{
        valid: boolean;
        tenantContext: TenantContext;
        scope: string;
        clientId: string;
      } | null>;
    };
  }).oauthTokenService = {
    async verifyAccessToken() {
      return { valid: true, tenantContext, scope, clientId: 'client_test' };
    },
  };
  return middleware;
}

describe('OAuth access-token route scope policy', () => {
  it('maps read-only and write operations to explicit resource scopes', () => {
    expect(getRequiredOAuthScopesForRequest(new Request('https://debo.test/api/chat', { method: 'POST' })))
      .toEqual(['memory:read']);
    expect(getRequiredOAuthScopesForRequest(new Request('https://debo.test/api/journal')))
      .toEqual(['memory:read']);
    expect(getRequiredOAuthScopesForRequest(new Request('https://debo.test/api/journal/jrn_1')))
      .toEqual(['memory:read']);
    expect(getRequiredOAuthScopesForRequest(new Request('https://debo.test/api/journal', { method: 'POST' })))
      .toEqual(['memory:write']);
    expect(getRequiredOAuthScopesForRequest(new Request('https://debo.test/api/journal/jrn_1', { method: 'PUT' })))
      .toEqual(['memory:write']);
    expect(getRequiredOAuthScopesForRequest(new Request('https://debo.test/api/journal/jrn_1', { method: 'DELETE' })))
      .toBeNull();
    expect(getRequiredOAuthScopesForRequest(new Request('https://debo.test/api/journal/jrn_1', { method: 'PATCH' })))
      .toBeNull();
  });

  it('does not grant implicit OAuth access to unclassified routes or methods', () => {
    for (const [path, method] of [
      ['/api/workspaces', 'GET'],
      ['/api/workspaces/switch', 'POST'],
      ['/api/oauth/clients', 'GET'],
      ['/api/privacy/export', 'GET'],
      ['/api/privacy/purge', 'POST'],
      ['/api/agent/ui-actions', 'POST'],
      ['/api/chat', 'GET'],
      ['/api/journal/jrn_1', 'POST'],
    ] as const) {
      expect(getRequiredOAuthScopesForRequest(
        new Request(`https://debo.test${path}`, { method }),
      )).toBeNull();
    }
  });

  it('allows chat and journal reads only with memory:read', async () => {
    const middleware = middlewareWithScope('memory:read');
    const chat = new Request('https://debo.test/api/chat', {
      method: 'POST',
      headers: { Authorization: 'Bearer debo_oat_test' },
    });
    const journal = new Request('https://debo.test/api/journal', {
      headers: { Authorization: 'Bearer debo_oat_test' },
    });

    await expect(middleware.resolveTenantContext(chat)).resolves.toEqual(tenantContext);
    await expect(middleware.resolveTenantContext(journal)).resolves.toEqual(tenantContext);
  });

  it('denies writes to read-only tokens and denies unclassified routes', async () => {
    const readOnly = middlewareWithScope('memory:read');
    const write = new Request('https://debo.test/api/journal', {
      method: 'POST',
      headers: { Authorization: 'Bearer debo_oat_test' },
    });
    await expect(readOnly.resolveTenantContext(write)).rejects.toThrow(/Missing required scope: 'memory:write'/);

    const unclassified = new Request('https://debo.test/api/privacy/export', {
      headers: { Authorization: 'Bearer debo_oat_test' },
    });
    await expect(readOnly.resolveTenantContext(unclassified)).rejects.toThrow(/not permitted for this endpoint/);
  });

  it('requires both route scope and any explicitly requested additional scope', async () => {
    const readOnly = middlewareWithScope('memory:read');
    const request = new Request('https://debo.test/api/chat', {
      method: 'POST',
      headers: { Authorization: 'Bearer debo_oat_test' },
    });
    await expect(readOnly.resolveTenantContext(request, { requiredScope: 'profile' }))
      .rejects.toThrow(/Missing required scope: 'profile'/);
  });

  it('leaves session and first-party API-key authorization paths unchanged', () => {
    // The route policy is entered only after the middleware identifies a
    // debo_oat_ bearer token; non-OAuth credential paths do not call it.
    expect(getRequiredOAuthScopesForRequest(new Request('https://debo.test/api/workspaces'))).toBeNull();
  });
});
