import { describe, expect, it } from 'bun:test';
import { PgDialect } from 'drizzle-orm/pg-core';
import { ForbiddenError } from '@debo/types';
import { DeboApiKeyService } from '../src/api-keys';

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

describe('API-key creation authorization revalidation', () => {
  it('fails closed when the final INSERT SELECT no longer finds an authorized admin', async () => {
    const dialect = new PgDialect();
    let insertSql = '';
    const workspace = {
      id: 'wsp_create_race',
      name: 'Create race',
      slug: 'create-race',
      ownerId: 'usr_owner',
      plan: 'free',
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    const member = {
      id: 'wmb_create_race',
      workspaceId: workspace.id,
      userId: 'usr_admin',
      role: 'admin',
      createdAt: new Date(),
    };
    const db = {
      select: (fields?: Record<string, unknown>) => ({
        from: (table: unknown) => ({
          where: (_condition: unknown) => {
            const name = tableName(table);
            if (fields && 'count' in fields && name === 'api_keys') {
              return Promise.resolve([{ count: 0 }]);
            }
            return {
              limit: async () => {
                if (name === 'workspaces') return [workspace];
                if (name === 'workspace_members') return [member];
                return [];
              },
            };
          },
        }),
      }),
      execute: async (query: unknown) => {
        insertSql = dialect.sqlToQuery(query as never).sql;
        // Represents the database predicate returning no row after admin
        // membership was revoked between the preflight read and mutation.
        return { rows: [] };
      },
      insert: () => {
        throw new Error('Unconditional API-key insertion must not be used.');
      },
    };

    await expect(
      new DeboApiKeyService(db as never).createApiKey(
        { workspaceId: workspace.id, userId: 'usr_admin', role: 'admin' },
        { name: 'Racing key' },
      ),
    ).rejects.toBeInstanceOf(ForbiddenError);

    const query = insertSql.toLowerCase();
    expect(query).toContain('insert into api_keys');
    expect(query).toContain('from workspaces w');
    expect(query).toContain('w.plan =');
    expect(query).toContain('w.owner_id =');
    expect(query).toContain('workspace_members');
    expect(query).toContain("role in ('admin', 'owner')");
    expect(query).toContain('exists');
  });
});
