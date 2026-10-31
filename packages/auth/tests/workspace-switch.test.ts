import { describe, expect, it } from 'bun:test';
import type { SQL } from 'drizzle-orm';
import { PgDialect } from 'drizzle-orm/pg-core';
import { userSessions, workspaceMembers } from '@debo/db';
import type { DeboDatabase } from '@debo/db';
import { ConflictError, ForbiddenError, UnauthorizedError } from '@debo/types';
import { DeboWorkspaceService } from '../src/workspace';

interface FixtureOptions {
  members: Array<{ role: string }>;
  updatedRows: Array<{ id: string }>;
}

function createFixture(options: FixtureOptions) {
  let updatePredicate: SQL<unknown> | undefined;
  let updateValues: Record<string, unknown> | undefined;
  let updateCalled = false;

  const db = {
    select: (_fields?: unknown) => ({
      from: (table: unknown) => ({
        where: (_predicate: SQL<unknown>) => ({
          limit: async (limit: number) => {
            if (table !== workspaceMembers) return [];
            return options.members.slice(0, limit);
          },
        }),
      }),
    }),
    update: (table: unknown) => ({
      set: (values: Record<string, unknown>) => ({
        where: (predicate: SQL<unknown>) => ({
          returning: async () => {
            if (table !== userSessions) throw new Error('Unexpected table update');
            updateCalled = true;
            updatePredicate = predicate;
            updateValues = values;
            return options.updatedRows;
          },
        }),
      }),
    }),
  };

  return {
    service: new DeboWorkspaceService(db as unknown as DeboDatabase),
    get updateCalled() {
      return updateCalled;
    },
    get updatePredicate() {
      return updatePredicate;
    },
    get updateValues() {
      return updateValues;
    },
  };
}

describe('DeboWorkspaceService.switchActiveWorkspace', () => {
  it(
    'rechecks an unexpired session and exactly one current membership in the final UPDATE',
    async () => {
      const fixture = createFixture({
        members: [{ role: 'member' }],
        updatedRows: [{ id: 'ses_current' }],
      });

      await expect(
        fixture.service.switchActiveWorkspace('ses_current', 'usr_current', 'wsp_target'),
      ).resolves.toEqual({
        workspaceId: 'wsp_target',
        userId: 'usr_current',
        role: 'member',
      });

      expect(fixture.updateCalled).toBe(true);
      expect(fixture.updateValues?.activeWorkspaceId).toBe('wsp_target');
      expect(fixture.updateValues?.updatedAt).toBeInstanceOf(Date);

      const rendered = new PgDialect().sqlToQuery(fixture.updatePredicate!);
      const normalizedSql = rendered.sql.toLowerCase();
      expect(normalizedSql).toContain('"user_sessions"."expires_at" > now()');
      expect(normalizedSql).toContain('select count(*)');
      expect(normalizedSql).toContain('"workspace_members"');
      expect(normalizedSql).toContain('= 1');
      expect(rendered.params).toContain('wsp_target');
      expect(rendered.params).toContain('usr_current');
    },
  );

  it(
    'fails closed when the session or membership disappears before the UPDATE returns a row',
    async () => {
      const fixture = createFixture({
        members: [{ role: 'member' }],
        updatedRows: [],
      });

      await expect(
        fixture.service.switchActiveWorkspace('ses_revoked', 'usr_current', 'wsp_target'),
      ).rejects.toBeInstanceOf(UnauthorizedError);
      expect(fixture.updateCalled).toBe(true);
    },
  );

  it('rejects missing target membership before attempting a session mutation', async () => {
    const fixture = createFixture({ members: [], updatedRows: [{ id: 'ses_current' }] });

    await expect(
      fixture.service.switchActiveWorkspace('ses_current', 'usr_current', 'wsp_target'),
    ).rejects.toBeInstanceOf(ForbiddenError);
    expect(fixture.updateCalled).toBe(false);
  });

  it('rejects ambiguous duplicate membership rows instead of choosing LIMIT 1', async () => {
    const fixture = createFixture({
      members: [{ role: 'member' }, { role: 'admin' }],
      updatedRows: [{ id: 'ses_current' }],
    });

    await expect(
      fixture.service.switchActiveWorkspace('ses_current', 'usr_current', 'wsp_target'),
    ).rejects.toBeInstanceOf(ConflictError);
    expect(fixture.updateCalled).toBe(false);
  });
});
