import { describe, expect, it } from 'bun:test';
import { sql } from '@debo/db';
import { ForbiddenError, ValidationError } from '@debo/types';
import { PgDialect } from 'drizzle-orm/pg-core';
import { NeonAgentCheckpointer } from '../src/neon-checkpointer';
import { createInitialAgentState } from '../src/state';

function fixtureDb(responses: unknown[][]) {
  const dialect = new PgDialect();
  const whereSql: string[] = [];
  const orderings: string[][] = [];
  const db = {
    select() {
      return {
        from(_table: unknown) {
          return {
            where(condition: unknown) {
              whereSql.push(dialect.sqlToQuery(sql`SELECT 1 WHERE ${condition as never}`).sql);
              return {
                async limit(_count: number) {
                  return responses.shift() ?? [];
                },
                orderBy(...orders: unknown[]) {
                  orderings.push(orders.map(order => dialect.sqlToQuery(sql`SELECT 1 ORDER BY ${order as never}`).sql));
                  return {
                    async limit(_count: number) {
                      return responses.shift() ?? [];
                    },
                  };
                },
              };
            },
          };
        },
      };
    },
  };
  return { db: db as never, whereSql, orderings };
}

function withInjectedDb(db: unknown): NeonAgentCheckpointer {
  // This seam exists only in unit tests; production always constructs from a
  // validated Neon URL and never accepts a request-provided database object.
  const adapter = Object.create(NeonAgentCheckpointer.prototype) as NeonAgentCheckpointer;
  Object.defineProperty(adapter, 'db', { value: db, enumerable: false });
  return adapter;
}

function checkpointRow(state: ReturnType<typeof createInitialAgentState>) {
  return {
    checkpointId: 'chk_fixture',
    threadId: state.threadId,
    workspaceId: state.workspaceId,
    userId: state.userId,
    step: state.stepCount,
    state,
    createdAt: new Date('2026-10-27T00:00:00.000Z'),
  };
}

describe('NeonAgentCheckpointer query boundaries', () => {
  it('scopes latest reads by workspace, user, thread, and a current membership predicate', async () => {
    const state = createInitialAgentState({
      threadId: 'th_thread_a',
      workspaceId: 'wsp_alpha',
      userId: 'usr_alice',
      query: 'Remember this note',
    });
    const fake = fixtureDb([[{ id: 'wsp_alpha' }], [checkpointRow(state)]]);
    const adapter = withInjectedDb(fake.db);

    const result = await adapter.getLatest('wsp_alpha', 'usr_alice', 'th_thread_a');

    expect(result?.threadId).toBe('th_thread_a');
    expect(result?.workspaceId).toBe('wsp_alpha');
    expect(result?.userId).toBe('usr_alice');
    expect(fake.whereSql).toHaveLength(2);

    const membershipSql = fake.whereSql[0]!.toLowerCase();
    expect(membershipSql).toContain('workspaces');
    expect(membershipSql).toContain('owner_id');
    expect(membershipSql).toContain('workspace_members');
    expect(membershipSql).toContain('user_id');

    const checkpointSql = fake.whereSql[1]!.toLowerCase();
    expect(checkpointSql).toContain('workspace_id');
    expect(checkpointSql).toContain('user_id');
    expect(checkpointSql).toContain('thread_id');
    expect(checkpointSql).toContain('workspaces');
    expect(checkpointSql).toContain('workspace_members');

    const ordering = fake.orderings[0]!.join(' ').toLowerCase();
    expect(ordering).toContain('created_at desc');
    expect(ordering).not.toContain('step desc');
  });

  it('does not query checkpoint rows when current membership no longer exists', async () => {
    const fake = fixtureDb([[]]);
    const adapter = withInjectedDb(fake.db);

    await expect(adapter.getLatest('wsp_alpha', 'usr_removed', 'th_thread_a'))
      .rejects.toBeInstanceOf(ForbiddenError);
    expect(fake.whereSql).toHaveLength(1);
    expect(fake.whereSql[0]!.toLowerCase()).toContain('workspace_members');
  });

  it('rejects a persisted snapshot whose indexed tenant does not match its state', async () => {
    const state = createInitialAgentState({
      threadId: 'th_thread_a',
      workspaceId: 'wsp_other',
      userId: 'usr_alice',
      query: 'Wrong tenant state',
    });
    const row = checkpointRow(state);
    row.workspaceId = 'wsp_alpha';

    const fake = fixtureDb([[{ id: 'wsp_alpha' }], [row]]);
    const adapter = withInjectedDb(fake.db);
    await expect(adapter.getLatest('wsp_alpha', 'usr_alice', 'th_thread_a'))
      .rejects.toBeInstanceOf(ValidationError);
  });
});
