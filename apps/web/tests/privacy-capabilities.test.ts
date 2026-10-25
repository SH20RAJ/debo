import { readFile } from 'node:fs/promises';
import { describe, expect, it } from 'bun:test';
import type { JournalEntry, TenantContext } from '@debo/types';
import {
  buildJournalExportData,
  collectAllJournalEntries,
  createPrivacyPurgeUnavailableResponse,
} from '../src/lib/privacy-capabilities';

const context: TenantContext = {
  workspaceId: 'wsp_test',
  userId: 'usr_test',
  role: 'owner',
};

function makeEntry(index: number): JournalEntry {
  return {
    id: `jrn_${index}`,
    workspaceId: context.workspaceId,
    userId: context.userId,
    title: `Entry ${index}`,
    contentJson: [],
    contentText: `content ${index}`,
    tags: [],
    createdAt: '2026-10-25T00:00:00.000Z',
    updatedAt: '2026-10-25T00:00:00.000Z',
  };
}

describe('privacy lifecycle safety', () => {
  it('exports every journal page instead of silently stopping at the repository default limit', async () => {
    const rows = Array.from({ length: 237 }, (_, index) => makeEntry(index));
    const offsets: number[] = [];
    const repository = {
      async listEntries(_context: TenantContext, options: { limit?: number; offset?: number } = {}) {
        const limit = options.limit ?? 50;
        const offset = options.offset ?? 0;
        offsets.push(offset);
        return rows.slice(offset, offset + limit);
      },
    };

    const entries = await collectAllJournalEntries(repository, context, 100);

    expect(entries).toHaveLength(237);
    expect(offsets).toEqual([0, 100, 200, 300]);
  });

  it('labels the journal export as partial and lists excluded data stores', () => {
    const payload = buildJournalExportData(
      context,
      [makeEntry(1)],
      new Date('2026-10-25T00:00:00.000Z'),
    );

    expect(payload.exportScope.completeness).toBe('partial');
    expect(payload.exportScope.includedData).toEqual(['journal_entries']);
    expect(payload.exportScope.excludedDataStores).toContain('Cloudflare R2 raw source files');
    expect(payload.exportScope.excludedDataStores).toContain('Supermemory vector/index records');
    expect(payload.entries[0]?.sourceId).toBeNull();
  });

  it('refuses partial purge without reporting success or deleted counts', async () => {
    const response = createPrivacyPurgeUnavailableResponse();
    const body = (await response.json()) as Record<string, unknown>;

    expect(response.status).toBe(501);
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    expect(body.code).toBe('PRIVACY_PURGE_UNAVAILABLE');
    expect(body.complete).toBe(false);
    expect(body.success).toBeUndefined();
    expect(body.deletedEntries).toBeUndefined();
    expect(body.error).toContain('No records were deleted');
  });

  it('wires the purge route to the fail-closed response without a partial delete loop', async () => {
    const route = await readFile(
      new URL('../src/app/api/privacy/purge/route.ts', import.meta.url),
      'utf8',
    );

    expect(route).toContain('createPrivacyPurgeUnavailableResponse');
    expect(route).toContain("requiredRole: 'owner'");
    expect(route).not.toContain('getJournalRepository');
    expect(route).not.toContain('deleteEntry(');
  });

  it('wires the export route to complete pagination and explicit partial-scope metadata', async () => {
    const route = await readFile(
      new URL('../src/app/api/privacy/export/route.ts', import.meta.url),
      'utf8',
    );

    expect(route).toContain('collectAllJournalEntries');
    expect(route).toContain('buildJournalExportData');
    expect(route).toContain("'Cache-Control': 'no-store'");
  });

  it('keeps in-memory journal pagination compatible with the database repository', async () => {
    const source = await readFile(new URL('../src/lib/db.ts', import.meta.url), 'utf8');

    expect(source).toContain('return entries.slice(offset, offset + limit)');
  });
});
