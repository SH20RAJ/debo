import { readFile } from 'node:fs/promises';
import { describe, expect, it } from 'bun:test';
import { PgDialect } from 'drizzle-orm/pg-core';
import { userSessions, workspaceMembers } from '@debo/db';
import {
  assertPlanFeature,
  assertPlanLimit,
  createDeboAuth,
  createMcpAuthResolver,
  createSignedToken,
  createTenantContext,
  DeboApiKeyService,
  DeboAuthMiddleware,
  DeboWorkspaceService,
  getPlanQuotas,
  hmacSha256Hex,
  isStrongAuthSecret,
  sha256Hex,
  timingSafeEqualStrings,
  verifySignedToken,
} from '../src/index';

describe('@debo/auth engine', () => {
  const TEST_SECRET = 'super-secret-mcp-cryptographic-key-12345';

  it('rejects missing or weak Better Auth secrets instead of using a static fallback', () => {
    const previousBetterAuthSecret = process.env.BETTER_AUTH_SECRET;
    const previousAuthSecret = process.env.AUTH_SECRET;

    try {
      delete process.env.BETTER_AUTH_SECRET;
      delete process.env.AUTH_SECRET;

      expect(() => createDeboAuth({} as any)).toThrow(
        /BETTER_AUTH_SECRET or AUTH_SECRET must be configured/,
      );
      expect(() => createDeboAuth({} as any, { secret: 'short' })).toThrow(
        /at least 32 UTF-8 bytes and no whitespace/,
      );
      expect(() => createDeboAuth({} as any, { secret: ' '.repeat(32) })).toThrow(
        /no whitespace/,
      );
      expect(() =>
        createDeboAuth({} as any, { secret: 'x'.repeat(16) + ' ' + 'y'.repeat(15) }),
      ).toThrow(/no whitespace/);
    } finally {
      if (previousBetterAuthSecret === undefined) {
        delete process.env.BETTER_AUTH_SECRET;
      } else {
        process.env.BETTER_AUTH_SECRET = previousBetterAuthSecret;
      }
      if (previousAuthSecret === undefined) {
        delete process.env.AUTH_SECRET;
      } else {
        process.env.AUTH_SECRET = previousAuthSecret;
      }
    }
  });

  it('applies the shared UTF-8 authentication-secret policy', () => {
    expect(isStrongAuthSecret('x'.repeat(32))).toBe(true);
    expect(isStrongAuthSecret('🔐'.repeat(8))).toBe(true);
    expect(isStrongAuthSecret('x'.repeat(31))).toBe(false);
    expect(isStrongAuthSecret(' '.repeat(32))).toBe(false);
    expect(isStrongAuthSecret('x'.repeat(16) + ' ' + 'y'.repeat(15))).toBe(false);
    expect(isStrongAuthSecret('x'.repeat(31) + '\n')).toBe(false);
  });

  it('creates deterministic TenantContext from valid identity', () => {
    const context = createTenantContext({
      userId: 'usr_123',
      email: 'alex@example.com',
      activeWorkspaceId: 'wsp_abc',
      role: 'admin',
    });

    expect(context.workspaceId).toBe('wsp_abc');
    expect(context.userId).toBe('usr_123');
    expect(context.role).toBe('admin');
  });

  it('rejects identity missing required workspace scoping', () => {
    expect(() => {
      createTenantContext({
        userId: 'usr_123',
        email: 'alex@example.com',
        activeWorkspaceId: '',
        role: 'admin',
      });
    }).toThrow('Malformed identity');
  });

  it('hashes string to SHA-256 hex correctly', async () => {
    const hash = await sha256Hex('debo_sec_live_key_999');
    expect(hash).toHaveLength(64);
    expect(hash).toMatch(/^[0-9a-f]{64}$/);
  });

  it('computes HMAC-SHA256 hex signature correctly', async () => {
    const sig1 = await hmacSha256Hex(TEST_SECRET, 'test-message-content');
    const sig2 = await hmacSha256Hex(TEST_SECRET, 'test-message-content');
    const sigDifferent = await hmacSha256Hex(TEST_SECRET, 'different-content');

    expect(sig1).toHaveLength(64);
    expect(sig1).toMatch(/^[0-9a-f]{64}$/);
    expect(sig1).toBe(sig2);
    expect(sig1).not.toBe(sigDifferent);
  });

  it('performs timing-safe string comparison', () => {
    expect(timingSafeEqualStrings('abc', 'abc')).toBe(true);
    expect(timingSafeEqualStrings('abc', 'abd')).toBe(false);
    expect(timingSafeEqualStrings('abc', 'ab')).toBe(false);
  });

  describe('Plan Quotas & Feature Gating', () => {
    it('matches the accepted ADR-0017 and normative plan quotas', () => {
      const free = getPlanQuotas('free');
      expect(free.maxWorkspaces).toBe(3);
      expect(free.maxMembersPerWorkspace).toBe(3);
      expect(free.maxApiKeysPerWorkspace).toBe(5);
      expect(free.apiKeyRateLimitRpm).toBe(100);
      expect(free.auditRetentionDays).toBe(30);
      expect(free.features.customConnectors).toBe(false);

      const pro = getPlanQuotas('pro');
      expect(pro.maxWorkspaces).toBe(15);
      expect(pro.maxMembersPerWorkspace).toBe(25);
      expect(pro.maxApiKeysPerWorkspace).toBe(25);
      expect(pro.apiKeyRateLimitRpm).toBe(600);
      expect(pro.auditRetentionDays).toBe(365);
      expect(pro.features.customConnectors).toBe(true);

      const enterprise = getPlanQuotas('enterprise');
      expect(enterprise.maxWorkspaces).toBe(Infinity);
      expect(enterprise.maxMembersPerWorkspace).toBe(Infinity);
      expect(enterprise.maxApiKeysPerWorkspace).toBe(Infinity);
      expect(enterprise.apiKeyRateLimitRpm).toBe(3000);
      expect(enterprise.auditRetentionDays).toBe(Infinity);
      expect(enterprise.features.sso).toBe(true);
      expect(enterprise.features.streamingAuditExport).toBe(true);
    });

    it('fails closed for unsupported or missing runtime plan values', () => {
      expect(() => getPlanQuotas('starter' as any)).toThrow(/unsupported plan/i);
      expect(() => assertPlanLimit('starter' as any, 'apiKeys', 0)).toThrow(/unsupported plan/i);
      // An explicit undefined from persisted state must not activate an implicit Free default.
      expect(() => getPlanQuotas(undefined as any)).toThrow(/unsupported plan/i);
      expect(() => assertPlanLimit(undefined as any, 'apiKeys', 0)).toThrow(/unsupported plan/i);
      expect(() => assertPlanFeature(undefined as any, 'customConnectors')).toThrow(/unsupported plan/i);
    });

    it('enforces plan limits correctly', () => {
      expect(() => assertPlanLimit('free', 'apiKeys', 4)).not.toThrow();
      expect(() => assertPlanLimit('free', 'apiKeys', 5)).toThrow(/limit reached for apiKeys/);
      expect(() => assertPlanLimit('free', 'workspaces', 2)).not.toThrow();
      expect(() => assertPlanLimit('free', 'workspaces', 3)).toThrow(/limit reached for workspaces/);
      expect(() => assertPlanLimit('pro', 'apiKeys', 24)).not.toThrow();
      expect(() => assertPlanLimit('pro', 'apiKeys', 25)).toThrow(/limit reached for apiKeys/);
      expect(() => assertPlanLimit('pro', 'workspaces', 14)).not.toThrow();
      expect(() => assertPlanLimit('pro', 'workspaces', 15)).toThrow(/limit reached for workspaces/);
    });

    it('enforces feature gating by plan', () => {
      expect(() => assertPlanFeature('free', 'customConnectors')).toThrow(
        /not available on the 'free' plan/,
      );
      expect(() => assertPlanFeature('pro', 'customConnectors')).not.toThrow();
      expect(() => assertPlanFeature('pro', 'sso')).toThrow(/not available on the 'pro' plan/);
      expect(() => assertPlanFeature('enterprise', 'sso')).not.toThrow();
    });
  });

  describe('DeboApiKeyService with In-Memory Mock DB', () => {
    // In-memory mock database
    const workspacesTable = [{ id: 'wsp_main', name: 'Main', plan: 'free', ownerId: 'usr_alice' }];
    const membersTable = [
      { id: 'wmb_1', workspaceId: 'wsp_main', userId: 'usr_alice', role: 'owner' },
      { id: 'wmb_2', workspaceId: 'wsp_main', userId: 'usr_bob', role: 'member' },
    ];
    const apiKeysTable: any[] = [];
    let rotationExecutionCount = 0;
    let rotationFixture: {
      oldId: string;
      replacement: Record<string, unknown>;
      row: Record<string, unknown>;
    } | null = null;

    const mockDb: any = {
      select: (fields?: any) => ({
        from: (table: any) => {
          const tableName =
            (table as any)?.[Symbol.for('drizzle:Name')] ||
            (table as any)?._?.name ||
            String(table);

          return {
            where: (condition: any) => {
              if (fields && fields.count) {
                return [{ count: apiKeysTable.length }];
              }
              const getItems = () => {
                if (tableName === 'workspaces') return workspacesTable;
                if (tableName === 'workspace_members') return membersTable;
                if (tableName === 'api_keys') return apiKeysTable;
                return [];
              };
              const membershipParams =
                tableName === 'workspace_members' && condition
                  ? (new PgDialect().sqlToQuery(condition).params as unknown[])
                  : [];
              return {
                limit: (n: number) => {
                  const items = getItems();
                  const scopedItems =
                    tableName === 'workspace_members' && membershipParams.length >= 2
                      ? items.filter(
                          (item: any) =>
                            item.workspaceId === membershipParams[0] &&
                            item.userId === membershipParams[1],
                        )
                      : items;
                  return scopedItems.slice(0, n);
                },
                orderBy: () => getItems(),
              };
            },
          };
        },
      }),
      execute: async (query: any) => {
        const rendered = new PgDialect().sqlToQuery(query);
        const normalizedSql = rendered.sql.toLowerCase();

        // Rotation uses one CTE statement. Keep this branch first because that
        // statement also contains INSERT INTO api_keys.
        if (normalizedSql.includes('with deleted as')) {
          rotationExecutionCount += 1;
          const fixture = rotationFixture;
          if (!fixture) return { rows: [] };
          const index = apiKeysTable.findIndex((key: any) => key.id === fixture.oldId);
          if (index < 0) return { rows: [] };
          const existing = apiKeysTable[index];
          if (
            existing?.enabled !== true ||
            (existing?.expiresAt instanceof Date && existing.expiresAt.getTime() <= Date.now())
          ) {
            return { rows: [] };
          }
          apiKeysTable.splice(index, 1);
          apiKeysTable.push({ ...fixture.replacement });
          return { rows: [{ ...fixture.row }] };
        }

        // Create is an INSERT ... SELECT with canonical admin/plan predicates.
        if (normalizedSql.includes('insert into api_keys')) {
          const params = rendered.params as unknown[];
          const now = new Date();
          const created: any = {
            id: params[0],
            name: params[1],
            start: params[2],
            prefix: 'debo_live_',
            key: params[3],
            keyHash: params[4],
            keyPrefix: 'debo_live_',
            referenceId: params[5],
            userId: params[6],
            workspaceId: params[11],
            configId: 'default',
            permissions: params[7],
            scopes: JSON.parse(String(params[8])),
            metadata: JSON.stringify({ workspaceId: params[11], plan: params[12] }),
            enabled: true,
            rateLimitEnabled: true,
            rateLimitTimeWindow: 60000,
            rateLimitMax: params[9],
            requestCount: 0,
            lastRequest: null,
            lastUsedAt: null,
            expiresAt: params[10],
            createdAt: now,
            updatedAt: now,
          };
          apiKeysTable.push(created);
          return {
            rows: [{
              id: created.id,
              name: created.name,
              start: created.start,
              prefix: created.prefix,
              workspaceId: created.workspaceId,
              userId: created.userId,
              scopes: created.scopes,
              enabled: created.enabled,
              rateLimitMax: created.rateLimitMax,
              rateLimitTimeWindow: created.rateLimitTimeWindow,
              requestCount: created.requestCount,
              lastUsedAt: created.lastUsedAt,
              expiresAt: created.expiresAt,
              createdAt: created.createdAt,
              updatedAt: created.updatedAt,
            }],
          };
        }
        return { rows: [] };
      },
      insert: () => ({
        values: (val: any) => ({
          returning: async () => {
            apiKeysTable.push({ ...val });
            return [{ ...val }];
          },
        }),
      }),
      delete: () => ({
        where: () => ({
          returning: async () => {
            const popped = apiKeysTable.pop();
            return popped ? [{ id: popped.id }] : [];
          },
        }),
      }),
      update: () => ({
        set: (vals: any) => ({
          where: () => ({
            returning: async () => {
              if (apiKeysTable[0]) {
                Object.assign(apiKeysTable[0], vals);
              }
              return [{ ...apiKeysTable[0] }];
            },
          }),
        }),
      }),
    };

    const apiKeyService = new DeboApiKeyService(mockDb);

    it('fails closed before API-key creation or rotation when the workspace plan is unsupported', async () => {
      const workspace = workspacesTable[0]!;
      const originalPlan = workspace.plan;
      workspace.plan = 'legacy-invalid-plan';
      apiKeysTable.length = 0;
      rotationExecutionCount = 0;
      rotationFixture = null;

      try {
        await expect(apiKeyService.createApiKey(
          { workspaceId: 'wsp_main', userId: 'usr_alice', role: 'owner' },
          { name: 'Must not be created' },
        )).rejects.toThrow(/unsupported plan/i);

        await expect(apiKeyService.rotateApiKey(
          { workspaceId: 'wsp_main', userId: 'usr_alice', role: 'owner' },
          'key_existing',
        )).rejects.toThrow(/unsupported plan/i);

        expect(apiKeysTable).toHaveLength(0);
        expect(rotationExecutionCount).toBe(0);
      } finally {
        workspace.plan = originalPlan;
      }
    });

    it('creates API key, returns secret once, and stores only SHA-256 hash', async () => {
      const res = await apiKeyService.createApiKey(
        { workspaceId: 'wsp_main', userId: 'usr_alice', role: 'owner' },
        { name: 'CLI Tool Key', scopes: ['memory.read', 'memory.write'] },
      );

      expect(res.secretKey).toMatch(/^debo_live_[0-9a-f]{48}$/);
      expect(res.keyRecord.id).toMatch(/^key_[0-7][0-9A-HJKMNP-TV-Z]{25}$/);
      expect(res.keyRecord.name).toBe('CLI Tool Key');
      expect(res.keyRecord.workspaceId).toBe('wsp_main');
      expect(res.keyRecord.userId).toBe('usr_alice');
      expect(res.keyRecord.scopes).toEqual(['memory.read', 'memory.write']);
      expect(res.keyRecord.enabled).toBe(true);

      // Verify DB contains hashed key, NOT the plaintext secret
      const stored = apiKeysTable[0];
      expect(stored.key).not.toBe(res.secretKey);
      expect(stored.key).toBe(await sha256Hex(res.secretKey));
    });

    it('defaults newly created API keys to read-only memory access', async () => {
      apiKeysTable.length = 0;
      const res = await apiKeyService.createApiKey(
        { workspaceId: 'wsp_main', userId: 'usr_alice', role: 'owner' },
        { name: 'Read-only default' },
      );
      expect(res.keyRecord.scopes).toEqual(['memory.read']);
    });

    it('lists API keys for workspace without exposing secret keys', async () => {
      const list = await apiKeyService.listApiKeys({
        workspaceId: 'wsp_main',
        userId: 'usr_alice',
        role: 'owner',
      });

      expect(list.length).toBeGreaterThan(0);
      const first = list[0]!;
      expect(first.id).toBeDefined();
      expect(first.start).toContain('debo_live_');
      // @ts-ignore
      expect(first.key).toBeUndefined();
      // @ts-ignore
      expect(first.secretKey).toBeUndefined();
    });

    it('verifies valid API key and returns deterministic TenantContext', async () => {
      const rawSecret = `debo_live_test_valid_key_${Math.random().toString(36).substring(2, 8)}`;
      const keyHash = await sha256Hex(rawSecret);

      apiKeysTable.length = 0;
      apiKeysTable.push({
        id: 'key_1',
        name: 'Test Key',
        key: keyHash,
        referenceId: 'usr_alice',
        workspaceId: 'wsp_main',
        scopes: ['memory.read', 'memory.write'],
        enabled: true,
        rateLimitEnabled: true,
        rateLimitMax: 100,
        rateLimitTimeWindow: 60000,
        requestCount: 0,
        createdAt: new Date(),
        updatedAt: new Date(),
      });

      const verified = await apiKeyService.verifyApiKey(rawSecret, 'memory.read');
      expect(verified.workspaceId).toBe('wsp_main');
      expect(verified.userId).toBe('usr_alice');
      expect(verified.role).toBe('owner');
      expect(verified.scopes).toContain('memory.read');
    });

    it('rejects API key with missing required scope', async () => {
      const rawSecret = `debo_live_scope_test_${Math.random().toString(36).substring(2, 8)}`;
      const keyHash = await sha256Hex(rawSecret);

      apiKeysTable.length = 0;
      apiKeysTable.push({
        id: 'key_scope',
        name: 'Scope Key',
        key: keyHash,
        referenceId: 'usr_bob',
        workspaceId: 'wsp_main',
        scopes: ['memory.read'],
        enabled: true,
        rateLimitEnabled: false,
        requestCount: 0,
        createdAt: new Date(),
        updatedAt: new Date(),
      });

      await expect(
        apiKeyService.verifyApiKey(rawSecret, 'workspace.delete'),
      ).rejects.toThrow(/missing required scope 'workspace\.delete'/);
    });

    it('rejects revoked or expired API keys', async () => {
      const rawSecret = `debo_live_revoked_${Math.random().toString(36).substring(2, 8)}`;
      const keyHash = await sha256Hex(rawSecret);

      apiKeysTable.length = 0;
      apiKeysTable.push({
        id: 'key_rev',
        name: 'Revoked Key',
        key: keyHash,
        referenceId: 'usr_alice',
        workspaceId: 'wsp_main',
        scopes: ['*'],
        enabled: false, // Revoked!
        requestCount: 0,
        createdAt: new Date(),
        updatedAt: new Date(),
      });

      await expect(apiKeyService.verifyApiKey(rawSecret)).rejects.toThrow(/revoked/);
    });

    it('enforces API key rate limiting', async () => {
      const rawSecret = `debo_live_ratelimit_${Math.random().toString(36).substring(2, 8)}`;
      const keyHash = await sha256Hex(rawSecret);

      apiKeysTable.length = 0;
      apiKeysTable.push({
        id: 'key_rl',
        name: 'Rate Limit Key',
        key: keyHash,
        referenceId: 'usr_alice',
        workspaceId: 'wsp_main',
        scopes: ['*'],
        enabled: true,
        rateLimitEnabled: true,
        rateLimitMax: 100,
        rateLimitTimeWindow: 60000,
        requestCount: 100, // At plan limit
        lastRequest: new Date(),
        createdAt: new Date(),
        updatedAt: new Date(),
      });

      await expect(apiKeyService.verifyApiKey(rawSecret)).rejects.toThrow(/rate limit exceeded/);
    });

    it('updates API key metadata (rename, update scopes)', async () => {
      apiKeysTable.length = 0;
      const initialKey = {
        id: 'key_to_update',
        name: 'Old Key Name',
        start: 'debo_live_12345...',
        prefix: 'debo_live_',
        key: 'hash_abc',
        referenceId: 'usr_alice',
        workspaceId: 'wsp_main',
        scopes: ['memory.read'],
        enabled: true,
        rateLimitMax: 100,
        rateLimitTimeWindow: 60000,
        requestCount: 0,
        createdAt: new Date(),
        updatedAt: new Date(),
      };
      apiKeysTable.push(initialKey);

      const updated = await apiKeyService.updateApiKey(
        { workspaceId: 'wsp_main', userId: 'usr_alice', role: 'owner' },
        'key_to_update',
        { name: 'Renamed Production Key', scopes: ['memory.read', 'memory.write'] },
      );

      expect(updated.name).toBe('Renamed Production Key');
      expect(updated.scopes).toEqual(['memory.read', 'memory.write']);
    });

    it('rotates an active API key atomically and preserves its existing expiry by default', async () => {
      apiKeysTable.length = 0;
      rotationExecutionCount = 0;
      const existingExpiry = new Date(Date.now() + 2 * 86400000);
      const keyToRotate = {
        id: 'key_to_rotate',
        name: 'Cursor Key',
        start: 'debo_live_old_sec...',
        prefix: 'debo_live_',
        key: 'old_hash',
        referenceId: 'usr_alice',
        workspaceId: 'wsp_main',
        scopes: ['memory.read', 'memory.write'],
        enabled: true,
        rateLimitMax: 100,
        rateLimitTimeWindow: 60000,
        requestCount: 5,
        expiresAt: existingExpiry,
        createdAt: new Date(),
        updatedAt: new Date(),
      };
      apiKeysTable.push(keyToRotate);
      rotationFixture = {
        oldId: 'key_to_rotate',
        replacement: {
          ...keyToRotate,
          id: 'key_rotated',
          key: 'rotated_hash',
          referenceId: 'usr_alice',
          userId: 'usr_alice',
          requestCount: 0,
          lastUsedAt: null,
          lastRequest: null,
          createdAt: new Date(),
          updatedAt: new Date(),
        },
        row: {
          id: 'key_rotated',
          name: 'Cursor Key',
          start: null,
          prefix: 'debo_live_',
          workspaceId: 'wsp_main',
          userId: 'usr_alice',
          scopes: ['memory.read', 'memory.write'],
          enabled: true,
          rateLimitMax: 60,
          rateLimitTimeWindow: 60000,
          requestCount: 0,
          lastUsedAt: null,
          expiresAt: existingExpiry,
          createdAt: new Date(),
          updatedAt: new Date(),
        },
      };

      const rotated = await new DeboApiKeyService(mockDb).rotateApiKey(
        { workspaceId: 'wsp_main', userId: 'usr_alice', role: 'owner' },
        'key_to_rotate',
      );

      expect(rotated.secretKey).toMatch(/^debo_live_[a-f0-9]{48}$/);
      expect(rotated.keyRecord.name).toBe('Cursor Key');
      expect(rotated.keyRecord.scopes).toEqual(['memory.read', 'memory.write']);
      expect(rotated.keyRecord.expiresAt).toBe(existingExpiry.toISOString());
      expect(rotationExecutionCount).toBe(1);
      expect(apiKeysTable.find((key: any) => key.id === 'key_to_rotate')).toBeUndefined();
      expect(apiKeysTable.find((key: any) => key.id === 'key_rotated')).toBeDefined();
      rotationFixture = null;
    });

    it('rejects invalid rotation expiry before database mutation', async () => {
      rotationExecutionCount = 0;
      rotationFixture = null;
      await expect(
        new DeboApiKeyService(mockDb).rotateApiKey(
          { workspaceId: 'wsp_main', userId: 'usr_alice', role: 'owner' },
          'key_to_rotate',
          0,
        ),
      ).rejects.toThrow(/expiresInDays must be an integer/);
      expect(rotationExecutionCount).toBe(0);
    });

    it('does not reactivate a disabled key during rotation', async () => {
      apiKeysTable.length = 0;
      rotationExecutionCount = 0;
      const disabledKey = {
        id: 'key_disabled_rotation',
        name: 'Disabled Key',
        workspaceId: 'wsp_main',
        referenceId: 'usr_alice',
        scopes: ['memory.read'],
        enabled: false,
        expiresAt: null,
      };
      apiKeysTable.push(disabledKey);
      rotationFixture = {
        oldId: disabledKey.id,
        replacement: { ...disabledKey, id: 'key_must_not_exist', enabled: true },
        row: {},
      };

      await expect(
        new DeboApiKeyService(mockDb).rotateApiKey(
          { workspaceId: 'wsp_main', userId: 'usr_alice', role: 'owner' },
          disabledKey.id,
        ),
      ).rejects.toThrow(/inactive, expired, missing/);
      expect(rotationExecutionCount).toBe(1);
      expect(apiKeysTable.find((key: any) => key.id === disabledKey.id)).toBeDefined();
      expect(apiKeysTable.find((key: any) => key.id === 'key_must_not_exist')).toBeUndefined();
      rotationFixture = null;
    });

    it('keeps rotation as one delete-plus-insert SQL statement', async () => {
      const source = await readFile(new URL('../src/api-keys.ts', import.meta.url), 'utf8');
      const rotateMethod = source.slice(
        source.indexOf('async rotateApiKey('),
        source.indexOf('async revokeApiKey('),
      );
      expect(rotateMethod).toContain('WITH deleted AS');
      expect(rotateMethod).toContain('INSERT INTO api_keys');
      expect(rotateMethod).toContain('k.enabled = true');
      expect(rotateMethod).toContain('k.expires_at > now()');
      expect(rotateMethod).toContain("scope_item.value NOT IN ('read', 'write', 'memory.read', 'memory.write')");
      expect(rotateMethod).toContain('THEN d.expires_at');
      expect(rotateMethod).not.toContain('this.revokeApiKey(');
      expect(rotateMethod).not.toContain('this.createApiKey(');
    });
  });

  describe('DeboWorkspaceService', () => {
    it('rejects unsupported workspace plans before querying or writing', async () => {
      const service = new DeboWorkspaceService({
        select: () => { throw new Error('database must not be queried'); },
      } as any);

      await expect(service.createWorkspace('usr_test', 'Invalid plan', 'starter' as any))
        .rejects.toThrow(/unsupported workspace plan/i);
    });

    it('rejects a missing persisted plan before member invitation continues', async () => {
      const invalidPlanDb: any = {
        select: () => ({
          from: () => ({
            where: () => ({
              limit: async () => [{ id: 'wsp_invalid', plan: undefined }],
            }),
          }),
        }),
      };
      const service = new DeboWorkspaceService(invalidPlanDb);

      await expect(service.inviteWorkspaceMember(
        { workspaceId: 'wsp_invalid', userId: 'usr_admin', role: 'owner' },
        'usr_target',
      )).rejects.toThrow(/unsupported plan/i);
    });

    const wsStore: any[] = [];
    const memberStore: any[] = [];

    const mockDb: any = {
      select: (fields?: any) => ({
        from: (table: any) => ({
          where: () => {
            if (fields && fields.count) return [{ count: wsStore.length }];
            return {
              limit: (n: number) => (table._?.name === 'workspaces' ? wsStore.slice(0, n) : memberStore.slice(0, n)),
            };
          },
          innerJoin: () => ({
            where: () => ({
              orderBy: () =>
                wsStore.map(ws => ({
                  ws,
                  member: { role: 'owner' },
                })),
            }),
          }),
        }),
      }),
      insert: () => ({
        values: (val: any) => ({
          returning: async () => {
            wsStore.push(val);
            return [val];
          },
        }),
      }),
      update: () => ({
        set: () => ({
          where: () => [],
        }),
      }),
    };

    const wsService = new DeboWorkspaceService(mockDb);

    it('creates workspace and binds owner', async () => {
      const ws = await wsService.createWorkspace('usr_test', 'Engineering Team', 'free');
      expect(ws.id).toMatch(/^wsp_/);
      expect(ws.name).toBe('Engineering Team');
      expect(ws.plan).toBe('free');
      expect(ws.ownerId).toBe('usr_test');
    });

    it('lists user workspaces', async () => {
      const list = await wsService.getUserWorkspaces('usr_test');
      expect(list.length).toBeGreaterThan(0);
      expect(list[0]?.workspace.name).toBe('Engineering Team');
      expect(list[0]?.role).toBe('owner');
    });
  });

  describe('DeboAuthMiddleware', () => {
    const createSessionFixture = (
      memberships: Array<{ workspaceId: string; userId: string; role: string }>,
      activeWorkspaceId: string | null = null,
    ) => {
      const session = {
        id: 'ses_mw',
        token: 'session-token',
        userId: 'usr_session',
        expiresAt: new Date(Date.now() + 60_000),
        activeWorkspaceId,
      };
      let membershipQueryLimit: number | null = null;
      let sessionUpdateCount = 0;
      const mockDb: any = {
        select: () => ({
          from: (table: any) => ({
            where: () => ({
              limit: async (limit: number) => {
                if (table === userSessions) return [session];
                if (table === workspaceMembers) {
                  membershipQueryLimit = limit;
                  const rows = activeWorkspaceId
                    ? memberships.filter((membership) => membership.workspaceId === activeWorkspaceId)
                    : memberships;
                  return rows.slice(0, limit);
                }
                return [];
              },
            }),
          }),
        }),
        update: (table: any) => ({
          set: (values: any) => ({
            where: async () => {
              if (table === userSessions) {
                sessionUpdateCount += 1;
                session.activeWorkspaceId = values.activeWorkspaceId;
              }
            },
          }),
        }),
      };
      return {
        middleware: new DeboAuthMiddleware(mockDb),
        request: new Request('http://localhost/api/test', {
          headers: { cookie: 'better-auth.session_token=session-token' },
        }),
        session,
        get membershipQueryLimit() { return membershipQueryLimit; },
        get sessionUpdateCount() { return sessionUpdateCount; },
      };
    };

    it('resolves session identity without requiring an active workspace', async () => {
      const fixture = createSessionFixture([], null);
      await expect(fixture.middleware.resolveSessionIdentity(fixture.request)).resolves.toEqual({
        sessionId: 'ses_mw',
        userId: 'usr_session',
        activeWorkspaceId: null,
      });
    });

    it('rejects cookie names that only contain the session-cookie name as a substring', async () => {
      const fixture = createSessionFixture([], null);
      const request = new Request('http://localhost/api/test', {
        headers: { cookie: 'evilbetter-auth.session_token=session-token' },
      });

      await expect(fixture.middleware.resolveSessionIdentity(request)).rejects.toThrow(
        'Authentication required: provide a valid session',
      );
    });

    it('accepts the secure-prefixed Better Auth session cookie', async () => {
      const fixture = createSessionFixture([], null);
      const request = new Request('http://localhost/api/test', {
        headers: { cookie: '__Secure-better-auth.session_token=session-token' },
      });

      await expect(fixture.middleware.resolveSessionIdentity(request)).resolves.toMatchObject({
        sessionId: 'ses_mw',
        userId: 'usr_session',
      });
    });

    it('falls back to session cookie when unsupported non-family Bearer token is provided', async () => {
      const fixture = createSessionFixture([], null);
      const request = new Request('http://localhost/api/test', {
        headers: {
          authorization: 'Bearer unsupported-external-token',
          cookie: 'better-auth.session_token=session-token',
        },
      });

      await expect(fixture.middleware.resolveSessionIdentity(request)).resolves.toMatchObject({
        sessionId: 'ses_mw',
        userId: 'usr_session',
      });
    });

    it('auto-selects and caches the only membership when active workspace is missing', async () => {
      const fixture = createSessionFixture([
        { workspaceId: 'wsp_personal', userId: 'usr_session', role: 'owner' },
      ]);
      const context = await fixture.middleware.resolveTenantContext(fixture.request);

      expect(context).toEqual({
        workspaceId: 'wsp_personal',
        userId: 'usr_session',
        role: 'owner',
      });
      expect(fixture.membershipQueryLimit).toBe(2);
      expect(fixture.sessionUpdateCount).toBe(1);
    });

    it('fails closed instead of choosing an arbitrary workspace when membership is ambiguous', async () => {
      const fixture = createSessionFixture([
        { workspaceId: 'wsp_personal', userId: 'usr_session', role: 'owner' },
        { workspaceId: 'wsp_team', userId: 'usr_session', role: 'viewer' },
      ]);

      await expect(fixture.middleware.resolveTenantContext(fixture.request)).rejects.toThrow(
        'Active workspace selection required',
      );
      expect(fixture.membershipQueryLimit).toBe(2);
      expect(fixture.sessionUpdateCount).toBe(0);
    });

    it('honors a valid explicit workspace when the user belongs to multiple workspaces', async () => {
      const fixture = createSessionFixture([
        { workspaceId: 'wsp_personal', userId: 'usr_session', role: 'owner' },
        { workspaceId: 'wsp_team', userId: 'usr_session', role: 'viewer' },
      ], 'wsp_team');
      const context = await fixture.middleware.resolveTenantContext(fixture.request);

      expect(context).toEqual({
        workspaceId: 'wsp_team',
        userId: 'usr_session',
        role: 'viewer',
      });
      expect(fixture.membershipQueryLimit).toBe(2);
      expect(fixture.sessionUpdateCount).toBe(0);
    });

    it('rejects duplicate rows for an explicitly selected workspace', async () => {
      const fixture = createSessionFixture([
        { workspaceId: 'wsp_team', userId: 'usr_session', role: 'member' },
        { workspaceId: 'wsp_team', userId: 'usr_session', role: 'admin' },
      ], 'wsp_team');

      await expect(fixture.middleware.resolveTenantContext(fixture.request)).rejects.toThrow(
        /membership is missing or ambiguous/i,
      );
      expect(fixture.membershipQueryLimit).toBe(2);
      expect(fixture.sessionUpdateCount).toBe(0);
    });

    it('resolves TenantContext from API key header', async () => {
      const rawSecret = 'debo_live_mw_test_key_12345';
      const keyHash = await sha256Hex(rawSecret);

      const mockDb: any = {
        select: () => ({
          from: (table: any) => {
            const tableName =
              (table as any)?.[Symbol.for('drizzle:Name')] ||
              (table as any)?._?.name ||
              String(table);
            return {
              where: () => ({
                limit: () => {
                  if (tableName === 'api_keys') {
                    return [
                      {
                        id: 'key_mw',
                        name: 'MW Key',
                        key: keyHash,
                        referenceId: 'usr_middleware',
                        workspaceId: 'wsp_mw',
                        scopes: ['memory.read'],
                        enabled: true,
                        rateLimitEnabled: false,
                        requestCount: 0,
                      },
                    ];
                  }
                  if (tableName === 'workspace_members') {
                    return [
                      {
                        id: 'wmb_mw',
                        workspaceId: 'wsp_mw',
                        userId: 'usr_middleware',
                        role: 'member',
                      },
                    ];
                  }
                  if (tableName === 'workspaces') {
                    return [
                      {
                        id: 'wsp_mw',
                        plan: 'pro',
                      },
                    ];
                  }
                  return [];
                },
              }),
            };
          },
        }),
        update: () => ({
          set: () => ({
            where: () => ({
              returning: async () => [{ id: 'key_mw' }],
            }),
          }),
        }),
      };

      const mw = new DeboAuthMiddleware(mockDb);

      const req = new Request('http://localhost/api/chat', {
        method: 'POST',
        headers: { 'x-api-key': rawSecret },
      });

      const ctx = await mw.resolveTenantContext(req);
      expect(ctx.workspaceId).toBe('wsp_mw');
      expect(ctx.userId).toBe('usr_middleware');
      expect(ctx.role).toBe('member');
    });

    it('rejects unauthenticated requests without key or session', async () => {
      const mockDb: any = {};
      const mw = new DeboAuthMiddleware(mockDb);
      const req = new Request('http://localhost/api/test');

      await expect(mw.resolveTenantContext(req)).rejects.toThrow(
        /Authentication required/,
      );
    });
  });

  describe('Signed HMAC Tokens & Composite MCP Auth', () => {
    it('creates and verifies cryptographically signed tokens', async () => {
      const token = await createSignedToken(
        {
          workspaceId: 'ws_alpha',
          userId: 'usr_charlie',
          role: 'admin',
        },
        TEST_SECRET,
      );

      expect(token.startsWith('debo_tok_')).toBe(true);

      const resolved = await verifySignedToken(token, TEST_SECRET);
      expect(resolved).not.toBeNull();
      expect(resolved?.workspaceId).toBe('ws_alpha');
      expect(resolved?.userId).toBe('usr_charlie');
      expect(resolved?.role).toBe('admin');
    });

    it('rejects forged tokens with tampered payloads', async () => {
      const token = await createSignedToken(
        {
          workspaceId: 'ws_alpha',
          userId: 'usr_charlie',
          role: 'admin',
        },
        TEST_SECRET,
      );

      const [prefixAndPayload, signature] = token.split('.');
      const tamperedPayload = Buffer.from(
        JSON.stringify({ workspaceId: 'ws_hacked', userId: 'usr_charlie', role: 'owner' }),
      ).toString('base64url');

      const forgedToken = `${prefixAndPayload?.split('_')[0]}_tok_${tamperedPayload}.${signature}`;

      const resolved = await verifySignedToken(forgedToken, TEST_SECRET);
      expect(resolved).toBeNull();
    });

    it('rejects signed identity claims when canonical membership lookup is unavailable', async () => {
      const mcpResolver = createMcpAuthResolver({ secret: TEST_SECRET });
      const signedTok = await createSignedToken(
        { workspaceId: 'ws_token', userId: 'usr_token', role: 'owner' },
        TEST_SECRET,
      );
      expect(await mcpResolver(`Bearer ${signedTok}`)).toBeNull();
    });

    it('re-resolves signed token role from canonical workspace membership', async () => {
      const mockDb: any = {
        select: () => ({
          from: () => ({
            where: () => ({
              limit: async () => [
                { workspaceId: 'ws_alpha', userId: 'usr_charlie', role: 'member' },
              ],
            }),
          }),
        }),
      };
      const token = await createSignedToken(
        { workspaceId: 'ws_alpha', userId: 'usr_charlie', role: 'owner' },
        TEST_SECRET,
      );
      const mcpResolver = createMcpAuthResolver({ secret: TEST_SECRET, db: mockDb });
      expect(await mcpResolver(`Bearer ${token}`)).toEqual({
        workspaceId: 'ws_alpha',
        userId: 'usr_charlie',
        role: 'member',
      });
    });

    it('rejects signed tokens when canonical membership is duplicated', async () => {
      let membershipLimit = 0;
      const mockDb: any = {
        select: () => ({
          from: () => ({
            where: () => ({
              limit: async (limit: number) => {
                membershipLimit = limit;
                return [
                  { workspaceId: 'ws_alpha', userId: 'usr_charlie', role: 'member' },
                  { workspaceId: 'ws_alpha', userId: 'usr_charlie', role: 'owner' },
                ].slice(0, limit);
              },
            }),
          }),
        }),
      };
      const token = await createSignedToken(
        { workspaceId: 'ws_alpha', userId: 'usr_charlie', role: 'owner' },
        TEST_SECRET,
      );
      const mcpResolver = createMcpAuthResolver({ secret: TEST_SECRET, db: mockDb });

      expect(await mcpResolver(`Bearer ${token}`)).toBeNull();
      expect(membershipLimit).toBe(2);
    });

    it('accepts viewer as canonical read-only membership for signed MCP identities', async () => {
      const mockDb: any = {
        select: () => ({
          from: () => ({
            where: () => ({
              limit: async () => [
                { workspaceId: 'ws_viewer', userId: 'usr_viewer', role: 'viewer' },
              ],
            }),
          }),
        }),
      };
      const token = await createSignedToken(
        { workspaceId: 'ws_viewer', userId: 'usr_viewer', role: 'viewer' },
        TEST_SECRET,
      );
      const mcpResolver = createMcpAuthResolver({ secret: TEST_SECRET, db: mockDb });

      expect(await mcpResolver(`Bearer ${token}`)).toEqual({
        workspaceId: 'ws_viewer',
        userId: 'usr_viewer',
        role: 'viewer',
      });
    });

    it('rejects signed tokens for users without current workspace membership', async () => {
      const mockDb: any = {
        select: () => ({
          from: () => ({
            where: () => ({
              limit: async () => [],
            }),
          }),
        }),
      };
      const token = await createSignedToken(
        { workspaceId: 'ws_missing', userId: 'usr_missing', role: 'owner' },
        TEST_SECRET,
      );
      const mcpResolver = createMcpAuthResolver({ secret: TEST_SECRET, db: mockDb });
      expect(await mcpResolver(`Bearer ${token}`)).toBeNull();
    });

    it('MCP resolver strictly rejects forgeable caller-chosen strings', async () => {
      const mcpResolver = createMcpAuthResolver({
        secret: TEST_SECRET,
        lookupCanonicalIdentity: async (candidate) =>
          candidate.workspaceId === 'ws_token' && candidate.userId === 'usr_token'
            ? { ...candidate, role: 'member' }
            : null,
      });

      const signedTok = await createSignedToken(
        { workspaceId: 'ws_token', userId: 'usr_token', role: 'member' },
        TEST_SECRET,
      );
      const res1 = await mcpResolver(`Bearer ${signedTok}`);
      expect(res1?.workspaceId).toBe('ws_token');

      const resForge = await mcpResolver('Bearer key_ws100_usr200');
      expect(resForge).toBeNull();
      expect(await mcpResolver(null)).toBeNull();
    });
  });
});
