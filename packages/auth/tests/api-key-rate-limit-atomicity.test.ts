import { describe, expect, it } from 'bun:test';
import { sql, type SQL } from 'drizzle-orm';
import { PgDialect } from 'drizzle-orm/pg-core';
import { ForbiddenError } from '@debo/types';
import { DeboApiKeyService, sha256Hex } from '../src/index';

const dialect = new PgDialect();

interface ApiKeyRow {
  id: string;
  name: string;
  key: string;
  referenceId: string;
  workspaceId: string;
  scopes: string[];
  enabled: boolean;
  rateLimitEnabled: boolean;
  rateLimitMax: number;
  rateLimitTimeWindow: number;
  requestCount: number;
  lastRequest: Date | null;
  lastUsedAt: Date | null;
  expiresAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

function tableName(table: unknown): string {
  if (typeof table !== 'object' || table === null) return String(table);
  const record = table as Record<PropertyKey, unknown>;
  const directName = record[Symbol.for('drizzle:Name')];
  if (typeof directName === 'string') return directName;
  const metadata = record._;
  if (typeof metadata === 'object' && metadata !== null) {
    const name = (metadata as Record<string, unknown>).name;
    if (typeof name === 'string') return name;
  }
  return String(table);
}

function makeFixture(options: {
  denyAsConcurrentLimit?: boolean;
  initialCount?: number;
  lastRequest?: Date | null;
  workspacePlan?: 'free' | 'pro' | 'enterprise';
  storedRateLimitMax?: number;
  duplicateMemberships?: boolean;
} = {}) {
  const rawKey = 'debo_live_atomic_rate_limit_test_key';
  const workspacePlan = options.workspacePlan ?? 'free';
  const planRateLimit = workspacePlan === 'free' ? 100 : workspacePlan === 'pro' ? 600 : 3000;
  const row: ApiKeyRow = {
    id: 'key_atomic',
    name: 'Atomic key',
    key: '',
    referenceId: 'usr_member',
    workspaceId: 'wsp_atomic',
    scopes: ['memory.read'],
    enabled: true,
    rateLimitEnabled: true,
    rateLimitMax: options.storedRateLimitMax ?? 2,
    rateLimitTimeWindow: 60_000,
    requestCount: options.initialCount ?? 0,
    lastRequest: options.lastRequest ?? null,
    lastUsedAt: null,
    expiresAt: null,
    createdAt: new Date(),
    updatedAt: new Date(),
  };
  const member = { id: 'wmb_atomic', workspaceId: 'wsp_atomic', userId: 'usr_member', role: 'member' };
  const memberships = options.duplicateMemberships
    ? [member, { ...member, id: 'wmb_atomic_duplicate', role: 'owner' }]
    : [member];
  let admissionSql = '';
  let admissionParams: unknown[] = [];
  let counterExpression = '';
  const db = {
    select: () => ({
      from: (table: unknown) => ({
        where: (_condition: unknown) => ({
          limit: async (limit: number) => {
            const name = tableName(table);
            if (name === 'api_keys') return [{ ...row }];
            if (name === 'workspace_members') return memberships.slice(0, limit);
            if (name === 'workspaces') return [{ id: 'wsp_atomic', plan: workspacePlan }];
            return [];
          },
        }),
      }),
    }),
    update: () => ({
      set: (values: { requestCount: SQL<unknown>; lastRequest: Date; lastUsedAt: Date }) => ({
        where: (condition: SQL<unknown>) => ({
          returning: async () => {
            const rendered = dialect.sqlToQuery(
              sql`UPDATE api_keys SET request_count = ${values.requestCount} WHERE ${condition}`,
            );
            admissionSql = rendered.sql;
            admissionParams = rendered.params;
            counterExpression = dialect.sqlToQuery(sql`${values.requestCount}`).sql;
            if (options.duplicateMemberships) {
              return [];
            }
            if (options.denyAsConcurrentLimit) {
              row.requestCount = planRateLimit;
              row.lastRequest = new Date();
              return [];
            }
            const now = new Date();
            const windowStart = new Date(now.getTime() - row.rateLimitTimeWindow);
            row.requestCount = !row.lastRequest || row.lastRequest < windowStart ? 1 : row.requestCount + 1;
            row.lastRequest = now;
            row.lastUsedAt = now;
            return [{ id: row.id }];
          },
        }),
      }),
    }),
  };

  return {
    rawKey,
    row,
    db: db as never,
    get admissionSql() { return admissionSql; },
    get admissionParams() { return admissionParams; },
    get counterExpression() { return counterExpression; },
  };
}

describe('API-key rate-limit atomicity', () => {
  it('uses a conditional database reservation bound to key status, expiry, membership and quota', async () => {
    const fixture = makeFixture();
    fixture.row.key = await sha256Hex(fixture.rawKey);
    const context = await new DeboApiKeyService(fixture.db).verifyApiKey(fixture.rawKey);

    expect(context).toMatchObject({ workspaceId: 'wsp_atomic', userId: 'usr_member', role: 'member' });
    expect(fixture.counterExpression).toMatch(/CASE\s+WHEN/i);
    expect(fixture.counterExpression).toContain('request_count');
    const query = fixture.admissionSql.toLowerCase();
    expect(query).toContain('request_count');
    expect(query).toContain('rate_limit_enabled');
    expect(query).toContain('workspaces');
    expect(query).toContain('plan');
    expect(fixture.admissionParams).toContain('free');
    expect(fixture.admissionParams).toContain(100);
    expect(query).toContain('expires_at');
    expect(query).toContain('enabled');
    expect(query).toContain('workspace_members');
    expect(query).toContain('exists');
  });

  it('rejects API-key authentication when canonical membership rows are duplicated', async () => {
    const fixture = makeFixture({ duplicateMemberships: true });
    fixture.row.key = await sha256Hex(fixture.rawKey);

    await expect(new DeboApiKeyService(fixture.db).verifyApiKey(fixture.rawKey))
      .rejects.toBeInstanceOf(ForbiddenError);
    expect(fixture.admissionSql.toLowerCase()).toContain('select count(*)');
    expect(fixture.admissionSql).toMatch(/\)\s*=\s*1/);
  });

  it('rejects when a concurrent request consumes the final slot after preflight', async () => {
    const fixture = makeFixture({
      initialCount: 99,
      lastRequest: new Date(Date.now() - 1_000),
      denyAsConcurrentLimit: true,
    });
    fixture.row.key = await sha256Hex(fixture.rawKey);

    await expect(new DeboApiKeyService(fixture.db).verifyApiKey(fixture.rawKey))
      .rejects.toThrow(/rate limit exceeded/i);
    expect(fixture.admissionSql.toLowerCase()).toContain('request_count');
    expect(fixture.admissionSql.toLowerCase()).toContain('workspaces');
    expect(fixture.admissionSql.toLowerCase()).toContain('plan');
    expect(fixture.admissionParams).toContain(100);
  });

  it('enforces the downgraded workspace plan instead of a stale stored Enterprise RPM', async () => {
    const fixture = makeFixture({
      workspacePlan: 'free',
      storedRateLimitMax: 3000,
      initialCount: 100,
      lastRequest: new Date(),
    });
    fixture.row.key = await sha256Hex(fixture.rawKey);

    await expect(new DeboApiKeyService(fixture.db).verifyApiKey(fixture.rawKey))
      .rejects.toThrow(/100 requests per minute/i);
    expect(fixture.admissionSql).toBe('');
  });

  it('uses the upgraded workspace plan instead of a stale stored Free RPM', async () => {
    const fixture = makeFixture({
      workspacePlan: 'enterprise',
      storedRateLimitMax: 100,
      initialCount: 100,
      lastRequest: new Date(),
    });
    fixture.row.key = await sha256Hex(fixture.rawKey);

    const context = await new DeboApiKeyService(fixture.db).verifyApiKey(fixture.rawKey);

    expect(context.workspaceId).toBe('wsp_atomic');
    expect(fixture.admissionParams).toContain('enterprise');
    expect(fixture.admissionParams).toContain(3000);
  });
});
