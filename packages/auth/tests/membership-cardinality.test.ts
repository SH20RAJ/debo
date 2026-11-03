import { describe, expect, it } from 'bun:test';
import { findExactlyOneWorkspaceMembership } from '../src/membership';

function membershipDb(rows: Array<Record<string, unknown>>) {
  let requestedLimit = 0;
  const db = {
    select: () => ({
      from: () => ({
        where: () => ({
          limit: async (limit: number) => {
            requestedLimit = limit;
            return rows.slice(0, limit);
          },
        }),
      }),
    }),
  };

  return {
    db: db as never,
    get requestedLimit() {
      return requestedLimit;
    },
  };
}

describe('canonical workspace membership cardinality', () => {
  const workspaceId = 'wsp_cardinality';
  const userId = 'usr_cardinality';

  it('returns the role row only when exactly one membership exists', async () => {
    const member = { id: 'wmb_one', workspaceId, userId, role: 'member' };
    const fixture = membershipDb([member]);

    await expect(
      findExactlyOneWorkspaceMembership(fixture.db, workspaceId, userId),
    ).resolves.toEqual(member);
    expect(fixture.requestedLimit).toBe(2);
  });

  it('rejects missing and duplicate membership rows without choosing a role', async () => {
    const missing = membershipDb([]);
    const duplicate = membershipDb([
      { id: 'wmb_member', workspaceId, userId, role: 'member' },
      { id: 'wmb_owner', workspaceId, userId, role: 'owner' },
      { id: 'wmb_extra', workspaceId, userId, role: 'admin' },
    ]);

    await expect(
      findExactlyOneWorkspaceMembership(missing.db, workspaceId, userId),
    ).resolves.toBeNull();
    await expect(
      findExactlyOneWorkspaceMembership(duplicate.db, workspaceId, userId),
    ).resolves.toBeNull();
    expect(duplicate.requestedLimit).toBe(2);
  });

  it('rejects non-canonical identifiers before database access', async () => {
    const fixture = membershipDb([]);
    await expect(
      findExactlyOneWorkspaceMembership(fixture.db, ' wsp_cardinality', userId),
    ).resolves.toBeNull();
    expect(fixture.requestedLimit).toBe(0);
  });
});
