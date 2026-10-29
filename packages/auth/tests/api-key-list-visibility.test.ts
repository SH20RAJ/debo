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

function listDb(rows: TestApiKeyRow[]) {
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
                  // Simulate the database predicate so the service's independent
                  // response filter is also exercised by the same fixture.
                  return whereSql.includes('reference_id')
                    ? rows.filter((candidate) => candidate.referenceId === 'usr_member')
                    : rows;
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
  const rows = [row('key_member', 'usr_member'), row('key_other', 'usr_other')];

  it('limits ordinary members to their own keys in SQL and in the returned records', async () => {
    const fixture = listDb(rows);
    const service = new DeboApiKeyService(fixture.db);
    const ctx: TenantContext = {
      workspaceId: 'wsp_test',
      userId: 'usr_member',
      role: 'member',
    };

    const result = await service.listApiKeys(ctx);

    expect(fixture.whereSql).toContain('workspace_id');
    expect(fixture.whereSql).toContain('reference_id');
    expect(result.map((key) => key.id)).toEqual(['key_member']);
  });

  it('allows workspace-wide enumeration only for owner/admin contexts', async () => {
    const fixture = listDb(rows);
    const service = new DeboApiKeyService(fixture.db);
    const ctx: TenantContext = {
      workspaceId: 'wsp_test',
      userId: 'usr_admin',
      role: 'admin',
    };

    const result = await service.listApiKeys(ctx);

    expect(fixture.whereSql).toContain('workspace_id');
    expect(fixture.whereSql).not.toContain('reference_id');
    expect(result.map((key) => key.id)).toEqual(['key_member', 'key_other']);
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
