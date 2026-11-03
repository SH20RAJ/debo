import { describe, expect, it } from 'bun:test';
import { PgDialect } from '../src';
import type { TenantContext } from '@debo/types';
import { JournalRepository } from '../src/journal';

describe('@debo/db JournalRepository', () => {
  const ctx: TenantContext = {
    workspaceId: 'wsp_tenant_1',
    userId: 'usr_user_1',
    role: 'member',
  };

  it('validates tenant context presence', async () => {
    // Mock db
    const mockDb: any = {};
    const repo = new JournalRepository(mockDb);

    await expect(
      repo.createEntry({ workspaceId: '', userId: '', role: 'member' }, {
        title: 'Test',
        contentJson: [],
        contentText: 'Test',
      }),
    ).rejects.toThrow('TenantContext must include workspaceId and userId');

    await expect(
      repo.getEntry({ workspaceId: '', userId: '', role: 'member' }, 'jrn_1'),
    ).rejects.toThrow('workspaceId is required');
    await expect(
      repo.getEntry({ workspaceId: ctx.workspaceId, userId: '', role: 'member' }, 'jrn_1'),
    ).rejects.toThrow('userId is required');

    await expect(
      repo.listEntries({ workspaceId: '', userId: '', role: 'member' }),
    ).rejects.toThrow('workspaceId is required');
    await expect(
      repo.listEntries({ workspaceId: ctx.workspaceId, userId: '', role: 'member' }),
    ).rejects.toThrow('userId is required');

    await expect(
      repo.deleteEntry({ workspaceId: '', userId: '', role: 'member' }, 'jrn_1'),
    ).rejects.toThrow('workspaceId is required');
    await expect(
      repo.deleteEntry({ workspaceId: ctx.workspaceId, userId: '', role: 'member' }, 'jrn_1'),
    ).rejects.toThrow('userId is required');
  });

  it('rejects malformed or mixed journal keyset cursors before querying the database', async () => {
    const repo = new JournalRepository({} as any);

    await expect(
      repo.listEntries(ctx, {
        cursor: { createdAt: 'not-a-timestamp', id: 'jrn_cursor' },
      }),
    ).rejects.toThrow('cursor must contain a valid createdAt timestamp and id');

    await expect(
      repo.listEntries(ctx, {
        cursor: { createdAt: '2026-10-25T00:00:00.000Z', id: 'jrn_cursor' },
        offset: 1,
      }),
    ).rejects.toThrow('cursor pagination cannot be combined with a non-zero offset');
  });

  it('builds tenant-scoped keyset queries with deterministic tie-breaking', async () => {
    let capturedWhere: unknown;
    let orderByArgs: unknown[] = [];
    let capturedLimit: number | undefined;
    let capturedOffset: number | undefined;
    const mockDb: any = {
      select: () => ({
        from: () => ({
          where: (condition: unknown) => ({
            orderBy: (...args: unknown[]) => ({
              limit: (limit: number) => ({
                offset: async (offset: number) => {
                  capturedWhere = condition;
                  orderByArgs = args;
                  capturedLimit = limit;
                  capturedOffset = offset;
                  return [];
                },
              }),
            }),
          }),
        }),
      }),
    };
    const repo = new JournalRepository(mockDb);

    await repo.listEntries(ctx, {
      limit: 25,
      createdBefore: '2026-10-26T00:00:00.000Z',
      cursor: { createdAt: '2026-10-25T00:00:00.000Z', id: 'jrn_cursor' },
    });

    expect(capturedWhere).toBeDefined();
    expect(orderByArgs).toHaveLength(2);
    expect(capturedLimit).toBe(25);
    expect(capturedOffset).toBe(0);
  });

  it('scopes every journal read and mutation to the canonical workspace and user', async () => {
    const row = {
      id: 'jrn_owned',
      workspaceId: ctx.workspaceId,
      userId: ctx.userId,
      title: 'Private entry',
      contentJson: [],
      contentText: 'Private',
      sourceId: null,
      tags: [],
      createdAt: new Date('2026-11-04T00:00:00.000Z'),
      updatedAt: new Date('2026-11-04T00:00:00.000Z'),
    };
    const conditions: unknown[] = [];
    const mockDb: any = {
      select: () => ({
        from: () => ({
          where: (condition: unknown) => {
            conditions.push(condition);
            return {
              limit: async () => [row],
              orderBy: () => ({
                limit: () => ({
                  offset: async () => [row],
                }),
              }),
            };
          },
        }),
      }),
      update: () => ({
        set: () => ({
          where: (condition: unknown) => {
            conditions.push(condition);
            return { returning: async () => [row] };
          },
        }),
      }),
      delete: () => ({
        where: (condition: unknown) => {
          conditions.push(condition);
          return { returning: async () => [{ id: row.id }] };
        },
      }),
    };
    const repo = new JournalRepository(mockDb);

    await repo.getEntry(ctx, row.id);
    await repo.listEntries(ctx);
    await repo.updateEntry(ctx, row.id, { title: 'Updated privately' });
    await repo.deleteEntry(ctx, row.id);

    // updateEntry performs an ownership-scoped lookup and repeats ownership
    // in the final UPDATE, so five predicates must be captured.
    expect(conditions).toHaveLength(5);
    for (const condition of conditions) {
      const query = new PgDialect().sqlToQuery(condition as never);
      expect(query.sql).toContain('"journal_entries"."workspace_id"');
      expect(query.sql).toContain('"journal_entries"."user_id"');
      expect(query.params).toContain(ctx.workspaceId);
      expect(query.params).toContain(ctx.userId);
    }
  });

  it('creates, retrieves, and maps journal entries correctly with mock db', async () => {
    const memoryStore: any[] = [];

    const mockDb: any = {
      insert: () => ({
        values: (val: any) => ({
          returning: async () => {
            memoryStore.push(val);
            return [val];
          },
        }),
      }),
      select: () => ({
        from: () => ({
          where: () => ({
            limit: (n: number) => {
              return memoryStore.slice(0, n);
            },
            orderBy: () => ({
              limit: (l: number) => ({
                offset: (o: number) => memoryStore.slice(o, o + l),
              }),
            }),
          }),
        }),
      }),
      update: () => ({
        set: (vals: any) => ({
          where: () => ({
            returning: async () => {
              const item = memoryStore[0];
              Object.assign(item, vals);
              return [item];
            },
          }),
        }),
      }),
      delete: () => ({
        where: () => ({
          returning: async () => {
            const popped = memoryStore.pop();
            return popped ? [{ id: popped.id }] : [];
          },
        }),
      }),
    };

    const repo = new JournalRepository(mockDb);

    const entry = await repo.createEntry(ctx, {
      title: 'First Morning Reflection',
      contentJson: [
        { id: 'b1', type: 'heading', props: { level: 1 }, content: 'Morning' },
        { id: 'b2', type: 'paragraph', content: 'Debo journal testing.' },
      ],
      contentText: 'Morning\nDebo journal testing.',
      tags: ['reflection', 'morning'],
    });

    expect(entry.id).toMatch(/^jrn_/);
    expect(entry.workspaceId).toBe('wsp_tenant_1');
    expect(entry.userId).toBe('usr_user_1');
    expect(entry.title).toBe('First Morning Reflection');
    expect(entry.tags).toEqual(['reflection', 'morning']);
    expect(entry.contentText).toContain('Debo journal testing');
  });
});
