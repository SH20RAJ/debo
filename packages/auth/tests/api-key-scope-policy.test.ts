import { describe, expect, it } from 'bun:test';
import {
  apiKeyScopeAllows,
  DeboApiKeyService,
  DeboAuthMiddleware,
  getRequiredApiKeyScopeForRequest,
  normalizeApiKeyScopeList,
  normalizeStoredApiKeyScopes,
} from '../src/index';
import type { TenantContext } from '@debo/types';

const tenantContext: TenantContext = {
  workspaceId: 'wsp_test',
  userId: 'usr_test',
  role: 'member',
};

function request(path: string, method = 'GET'): Request {
  return new Request(`https://debo.test${path}`, {
    method,
    headers: { 'x-api-key': 'debo_live_test_key' },
  });
}

function middlewareWithScopes(scopes: string[]) {
  const middleware = new DeboAuthMiddleware({} as any);
  let verifyCalls = 0;
  (middleware as unknown as {
    apiKeyService: {
      verifyApiKey: (
        rawKey: string,
        requiredScope?: string,
      ) => Promise<TenantContext & { scopes: string[] }>;
    };
  }).apiKeyService = {
    async verifyApiKey(_rawKey, requiredScope) {
      verifyCalls += 1;
      if (requiredScope && !apiKeyScopeAllows(scopes, requiredScope)) {
        throw new Error(`API key missing required scope '${requiredScope}'.`);
      }
      return { ...tenantContext, scopes };
    },
  };
  return { middleware, get verifyCalls() { return verifyCalls; } };
}

describe('first-party API-key scope policy', () => {
  it('maps only reviewed memory HTTP methods to explicit capabilities', () => {
    expect(getRequiredApiKeyScopeForRequest(request('/api/chat', 'POST'))).toBe('memory.read');
    expect(getRequiredApiKeyScopeForRequest(request('/api/journal'))).toBe('memory.read');
    expect(getRequiredApiKeyScopeForRequest(request('/api/journal/jrn_1', 'HEAD'))).toBe('memory.read');
    expect(getRequiredApiKeyScopeForRequest(request('/api/journal', 'POST'))).toBe('memory.write');
    expect(getRequiredApiKeyScopeForRequest(request('/api/journal/jrn_1', 'PATCH'))).toBeNull();
    expect(getRequiredApiKeyScopeForRequest(request('/api/journal/jrn_1', 'DELETE'))).toBeNull();
    expect(getRequiredApiKeyScopeForRequest(request('/api/agent/ui-actions', 'POST'))).toBe('memory.read');
  });

  it('denies key management, administration, privacy and unclassified routes by default', () => {
    for (const [path, method] of [
      ['/api/auth/api-keys', 'GET'],
      ['/api/auth/api-keys', 'POST'],
      ['/api/auth/api-keys/key_1', 'PATCH'],
      ['/api/workspaces', 'GET'],
      ['/api/workspaces', 'POST'],
      ['/api/workspaces/switch', 'POST'],
      ['/api/oauth/clients', 'POST'],
      ['/api/privacy/export', 'GET'],
      ['/api/privacy/purge', 'POST'],
      ['/api/chat', 'GET'],
      ['/api/journal/jrn_1', 'POST'],
      ['/api/not-reviewed', 'GET'],
    ] as const) {
      expect(getRequiredApiKeyScopeForRequest(request(path, method))).toBeNull();
    }
  });

  it('keeps read and write scopes separate and never treats wildcard as authority', () => {
    expect(apiKeyScopeAllows(['read'], 'memory.read')).toBe(true);
    expect(apiKeyScopeAllows(['memory.read'], 'read')).toBe(true);
    expect(apiKeyScopeAllows(['read'], 'memory.write')).toBe(false);
    expect(apiKeyScopeAllows(['write'], 'memory.write')).toBe(true);
    expect(apiKeyScopeAllows(['memory.write'], 'write')).toBe(true);
    expect(apiKeyScopeAllows(['write'], 'memory.read')).toBe(false);
    expect(apiKeyScopeAllows(['*'], 'memory.read')).toBe(false);
    expect(apiKeyScopeAllows(['workspace.delete'], 'memory.write')).toBe(false);
  });

  it('allows only the supported scope allowlist for new keys', () => {
    expect(normalizeApiKeyScopeList(['memory.read', 'memory.write'])).toEqual([
      'memory.read',
      'memory.write',
    ]);
    expect(normalizeApiKeyScopeList(['memory.read', 'memory.read'])).toBeNull();
    expect(normalizeApiKeyScopeList(['workspace.delete'])).toBeNull();
    expect(normalizeApiKeyScopeList(['*'])).toBeNull();
    expect(normalizeApiKeyScopeList([])).toBeNull();
    expect(normalizeApiKeyScopeList([], true)).toEqual([]);
  });

  it('filters unsupported legacy scope names and rejects malformed stored scope arrays', () => {
    expect(normalizeStoredApiKeyScopes(['memory.read', 'source.upload'])).toEqual(['memory.read']);
    expect(normalizeStoredApiKeyScopes(['*'])).toEqual([]);
    expect(normalizeStoredApiKeyScopes(['memory.read', 1])).toBeNull();
    expect(normalizeStoredApiKeyScopes(['memory.read', 'memory.read'])).toBeNull();
  });

  it('enforces route scope before returning API-key identity', async () => {
    const readOnly = middlewareWithScopes(['memory.read']);
    await expect(readOnly.middleware.resolveTenantContext(request('/api/chat', 'POST')))
      .resolves.toEqual(tenantContext);
    await expect(readOnly.middleware.resolveTenantContext(request('/api/journal', 'POST')))
      .rejects.toThrow(/missing required scope 'memory.write'/);
  });

  it('rejects API-key management routes before credential verification', async () => {
    const scoped = middlewareWithScopes(['read', 'write']);
    await expect(scoped.middleware.resolveTenantContext(request('/api/auth/api-keys', 'POST')))
      .rejects.toThrow(/API keys are not permitted/);
    expect(scoped.verifyCalls).toBe(0);
  });

  it('requires route scope and any explicit additional scope', async () => {
    const readOnly = middlewareWithScopes(['memory.read']);
    await expect(
      readOnly.middleware.resolveTenantContext(request('/api/chat', 'POST'), {
        requiredScope: 'memory.write',
      }),
    ).rejects.toThrow(/missing required scope 'memory.write'/);
  });

  it('rejects unsupported scopes at the service boundary before database access', async () => {
    const service = new DeboApiKeyService({} as any);
    const adminContext = { ...tenantContext, role: 'admin' as const };
    await expect(service.createApiKey(adminContext, {
      name: 'invalid',
      scopes: ['workspace.delete'],
    })).rejects.toThrow(/supported values/);
    await expect(service.updateApiKey(adminContext, 'key_test', {
      scopes: ['*'],
    })).rejects.toThrow(/supported values/);
  });
});
