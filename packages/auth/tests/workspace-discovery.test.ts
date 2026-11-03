import { describe, expect, it } from 'bun:test';
import type { SQL } from 'drizzle-orm';
import { PgDialect } from 'drizzle-orm/pg-core';
import { workspaceMembers, workspaces } from '@debo/db';
import type { DeboDatabase } from '@debo/db';
import { ConflictError } from '@debo/types';
import { DeboWorkspaceService } from '../src/workspace';

function makeMembership(workspaceId: string, userId: string, role = 'member') {
  const createdAt = new Date('2026-11-03T00:00:00.000Z');
  return {
    ws: {
      id: workspaceId,
      name: `Workspace ${workspaceId}`,
      slug: `workspace-${workspaceId}`,
      ownerId: userId,
      plan: 'free',
      createdAt,
      updatedAt: createdAt,
    },
    member: {
      id: `wmb-${workspaceId}`,
      workspaceId,
      userId,
      role,
      createdAt,
    },
  };
}

function createFixture(rows: Array<ReturnType<typeof makeMembership>>) {
  let predicate: SQL<unknown> | undefined;
  const db = {
    select: () => ({
      from: (table: unknown) => ({
        innerJoin: (joinedTable: unknown) => ({
          where: (condition: SQL<unknown>) => ({
            orderBy: async () => {
              if (table !== workspaceMembers || joinedTable !== workspaces) {
                throw new Error('Unexpected workspace discovery query');
              }
              predicate = condition;
              return rows;
            },
          }),
        }),
      }),
    }),
  };

  return {
    service: new DeboWorkspaceService(db as unknown as DeboDatabase),
    get predicate() {
      return predicate;
    },
  };
}

describe('DeboWorkspaceService.getUserWorkspaces', () => {
  it('lists only the verified user memberships without requiring an active workspace', async () => {
    const fixture = createFixture([
      makeMembership('wsp_personal', 'usr_verified', 'owner'),
      makeMembership('wsp_team', 'usr_verified', 'member'),
    ]);

    const result = await fixture.service.getUserWorkspaces('usr_verified');
    expect(result.map(item => [item.workspace.id, item.role])).toEqual([
      ['wsp_personal', 'owner'],
      ['wsp_team', 'member'],
    ]);

    const rendered = new PgDialect().sqlToQuery(fixture.predicate!);
    expect(rendered.sql.toLowerCase()).toContain('"workspace_members"."user_id"');
    expect(rendered.params).toContain('usr_verified');
  });

  it('returns an empty list for a verified user with no memberships', async () => {
    const fixture = createFixture([]);
    await expect(fixture.service.getUserWorkspaces('usr_without_memberships')).resolves.toEqual([]);
  });

  it('rejects duplicate or inconsistent membership rows instead of deduplicating them', async () => {
    const fixture = createFixture([
      makeMembership('wsp_duplicate', 'usr_verified', 'member'),
      makeMembership('wsp_duplicate', 'usr_verified', 'owner'),
    ]);

    await expect(
      fixture.service.getUserWorkspaces('usr_verified'),
    ).rejects.toBeInstanceOf(ConflictError);
  });
});
