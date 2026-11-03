import { readFile } from 'node:fs/promises';
import { describe, expect, it } from 'bun:test';
import { sql } from 'drizzle-orm';
import { PgDialect } from 'drizzle-orm/pg-core';
import { DeboApiKeyService } from '../src/api-keys';
import type { TenantContext } from '@debo/types';

interface TestApiKeyRow {
  id: string;
  name: string;
  start: string;
  prefix: string;
  workspaceId: string;
  referenceId: string;
  scopes: string[];
  enabled: boolean;
  rateLimitMax: number;
  rateLimitTimeWindow: number;
  requestCount: number;
  lastUsedAt: Date | null;
  expiresAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

function row(id: string, referenceId: string): TestApiKeyRow {
  const timestamp = new Date('2026-10-01T00:00:00.000Z');
  return {
    id,
    name: id,
    start: 'debo_live_...',
    prefix: 'debo_live_',
    workspaceId: 'wsp_test',
    referenceId,
    scopes: ['memory.read'],
    enabled: true,
    rateLimitMax: 60,
    rateLimitTimeWindow: 60_000,
    requestCount: 0,
    lastUsedAt: null,
    expiresAt: null,
    createdAt: timestamp,
    updatedAt: timestamp,
  };
}

function listDb(
  rows: TestApiKeyRow[],
  options: { currentUserId: string; adminAuthorized: boolean },
) {
  let whereSql = '';
  const dialect = new PgDialect();
  const db = {
    select(fields?: unknown) {
      if (fields && typeof fields === 'object' && 'plan' in fields) {
        return {
          from() {
            return {
              where() {
                return {
                  async limit() {
                    return [{ plan: 'pro' }];
                  },
                };
              },
            };
          },
        };
      }
      return {
        from() {
          return {
            where(condition: unknown) {
              whereSql = dialect.sqlToQuery(sql`select * from api_keys where ${condition as any}`).sql;
              return {
                async orderBy() {
                  // Simulate the current-membership/admin predicates and the
                  // service's independent response filter.
                  return options.adminAuthorized
                    ? rows
                    : rows.filter((candidate) => candidate.referenceId === options.currentUserId);
                },
              };
            },
          };
        },
      };
    },
  };
  return {
    db: db as any,
    get whereSql() {
      return whereSql;
    },
  };
}

describe('API-key list visibility', () => {
  const rows = [
    row('key_member', 'usr_member'),
    row('key_other', 'usr_other'),
    row('key_admin', 'usr_admin'),
  ];

  it('limits ordinary members to their own keys in SQL and in the returned records', async () => {
    const fixture = listDb(rows, { currentUserId: 'usr_member', adminAuthorized: false });
    const service = new DeboApiKeyService(fixture.db);
    const ctx: TenantContext = {
      workspaceId: 'wsp_test',
      userId: 'usr_member',
      role: 'member',
    };

    const result = await service.listApiKeys(ctx);

    expect(fixture.whereSql).toContain('workspace_id');
    expect(fixture.whereSql).toContain('reference_id');
    expect(fixture.whereSql.toLowerCase()).toContain('select count(*)');
    expect(fixture.whereSql).toMatch(/\)\s*=\s*1/);
    expect(result.map((key) => key.id)).toEqual(['key_member']);
  });

  it('allows workspace-wide enumeration only for owner/admin contexts', async () => {
    const fixture = listDb(rows, { currentUserId: 'usr_admin', adminAuthorized: true });
    const service = new DeboApiKeyService(fixture.db);
    const ctx: TenantContext = {
      workspaceId: 'wsp_test',
      userId: 'usr_admin',
      role: 'admin',
    };

    const result = await service.listApiKeys(ctx);

    expect(fixture.whereSql).toContain('workspace_id');
    expect(fixture.whereSql).toContain('reference_id');
    expect(fixture.whereSql).toContain('owner_id');
    expect(fixture.whereSql.toLowerCase()).toContain("role in ('admin', 'owner')");
    expect(result.map((key) => key.id)).toEqual(['key_member', 'key_other', 'key_admin']);
  });

  it('does not trust a stale admin role after canonical membership is downgraded', async () => {
    const fixture = listDb(rows, { currentUserId: 'usr_admin', adminAuthorized: false });
    const service = new DeboApiKeyService(fixture.db);
    const ctx: TenantContext = {
      workspaceId: 'wsp_test',
      userId: 'usr_admin',
      role: 'admin',
    };

    const result = await service.listApiKeys(ctx);

    expect(fixture.whereSql).toContain('owner_id');
    expect(fixture.whereSql.toLowerCase()).toContain("role in ('admin', 'owner')");
    expect(result.map((key) => key.id)).toEqual(['key_admin']);
  });

  it('requires member-or-higher authorization before the HTTP list handler runs', async () => {
    const source = await readFile(
      new URL('../../../apps/web/src/app/api/auth/api-keys/route.ts', import.meta.url),
      'utf8',
    );
    const getHandler = source.split('export async function GET')[1]?.split('export async function POST')[0] ?? '';
    expect(getHandler).toContain("resolveTenantContext(request, { requiredRole: 'member' })");
  });
});
