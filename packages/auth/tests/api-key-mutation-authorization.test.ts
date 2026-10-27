import { describe, expect, it } from 'bun:test';
import { sql } from 'drizzle-orm';
import { PgDialect } from 'drizzle-orm/pg-core';
import { ForbiddenError } from '@debo/types';
import { DeboApiKeyService } from '../src/api-keys';
import type { TenantContext } from '@debo/types';

const timestamp = new Date('2026-10-01T00:00:00.000Z');
const updatedRow = {
  id: 'key_test',
  name: 'Test key',
  start: 'debo_live_abcd...',
  prefix: 'debo_live_',
  workspaceId: 'wsp_test',
  referenceId: 'usr_admin',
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

function mutationDb(existingRow = true) {
  const dialect = new PgDialect();
  let updateWhere = '';
  let deleteWhere = '';
  const db = {
    select() {
      return {
        from() {
          return {
            where() {
              return { async limit() { return [{ plan: 'free' }]; } };
            },
          };
        },
      };
    },
    update() {
      return {
        set() {
          return {
            where(condition: unknown) {
              updateWhere = dialect.sqlToQuery(sql`UPDATE api_keys SET name = 'x' WHERE ${condition as never}`).sql;
              return { async returning() { return existingRow ? [updatedRow] : []; } };
            },
          };
        },
      };
    },
    delete() {
      return {
        where(condition: unknown) {
          deleteWhere = dialect.sqlToQuery(sql`DELETE FROM api_keys WHERE ${condition as never}`).sql;
          return { async returning() { return existingRow ? [{ id: 'key_test' }] : []; } };
        },
      };
    },
  };
  return { db: db as never, get updateWhere() { return updateWhere; }, get deleteWhere() { return deleteWhere; } };
}

const admin: TenantContext = { workspaceId: 'wsp_test', userId: 'usr_admin', role: 'admin' };
const member: TenantContext = { workspaceId: 'wsp_test', userId: 'usr_member', role: 'member' };

describe('API-key mutation authorization', () => {
  it('rejects create, update, and revoke for a non-admin before database mutation', async () => {
    const service = new DeboApiKeyService({} as never);
    await expect(service.createApiKey(member, { name: 'nope' })).rejects.toBeInstanceOf(ForbiddenError);
    await expect(service.updateApiKey(member, 'key_test', { name: 'nope' })).rejects.toBeInstanceOf(ForbiddenError);
    await expect(service.revokeApiKey(member, 'key_test')).rejects.toBeInstanceOf(ForbiddenError);
  });

  it('rejects invalid expiry values at the service boundary', async () => {
    const service = new DeboApiKeyService({} as never);
    for (const expiresInDays of [0, -1, 1.5, Number.NaN, 3651]) {
      await expect(service.createApiKey(admin, { name: 'test', expiresInDays })).rejects.toBeInstanceOf(ForbiddenError);
    }
  });

  it('repeats the current workspace-admin predicate in update and delete SQL', async () => {
    const fixture = mutationDb();
    const service = new DeboApiKeyService(fixture.db as never);
    await service.updateApiKey(admin, 'key_test', { name: 'renamed' });
    await service.revokeApiKey(admin, 'key_test');

    for (const query of [fixture.updateWhere, fixture.deleteWhere]) {
      expect(query).toContain('workspace_id');
      expect(query).toContain('workspaces');
      expect(query).toContain('owner_id');
      expect(query).toContain('workspace_members');
      expect(query.toLowerCase()).toContain('role in');
      expect(query).toContain('user_id');
    }
  });

  it('fails closed when asked to re-enable a key without an atomic quota reservation', async () => {
    const fixture = mutationDb(false);
    const service = new DeboApiKeyService(fixture.db as never);

    await expect(service.updateApiKey(admin, 'key_disabled', { enabled: true })).rejects.toThrow('ApiKey');
    expect(fixture.updateWhere).toMatch(/["]?api_keys["]?\.["]?enabled["]?\s*=/i);
  });

  it('does not reveal whether a key exists when the current admin predicate matches no row', async () => {
    const fixture = mutationDb(false);
    const service = new DeboApiKeyService(fixture.db as never);
    await expect(service.updateApiKey(admin, 'key_missing', { name: 'renamed' })).rejects.toThrow('ApiKey');
    await expect(service.revokeApiKey(admin, 'key_missing')).resolves.toBe(false);
  });
});
