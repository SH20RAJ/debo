import type { JournalEntry, TenantContext } from '@debo/types';

export interface JournalEntryReader {
  listEntries(
    context: TenantContext,
    options?: { limit?: number; offset?: number },
  ): Promise<JournalEntry[]>;
}

/**
 * Read every journal page. The in-memory repository implements the same
 * pagination contract as the PostgreSQL repository so this loop always makes
 * progress in development and production.
 */
export async function collectAllJournalEntries(
  repository: JournalEntryReader,
  context: TenantContext,
  pageSize = 100,
): Promise<JournalEntry[]> {
  if (!Number.isSafeInteger(pageSize) || pageSize < 1) {
    throw new RangeError('pageSize must be a positive safe integer');
  }

  const entries: JournalEntry[] = [];
  const seenIds = new Set<string>();

  for (let offset = 0; ; offset += pageSize) {
    const page = await repository.listEntries(context, { limit: pageSize, offset });

    for (const entry of page) {
      if (seenIds.has(entry.id)) {
        throw new Error('Journal export pagination was not stable; retry the export.');
      }
      seenIds.add(entry.id);
      entries.push(entry);
    }

    if (page.length < pageSize) {
      return entries;
    }
  }
}

const EXCLUDED_DATA_STORES = [
  'Cloudflare R2 raw source files',
  'non-journal PostgreSQL records, audit logs, and workflow records',
  'Supermemory vector/index records',
  'connected-provider data',
] as const;

/**
 * The current endpoint is intentionally a journal-only export, not a claim of
 * complete workspace portability under the privacy specification.
 */
export function buildJournalExportData(
  context: TenantContext,
  entries: JournalEntry[],
  exportedAt = new Date(),
) {
  return {
    exportVersion: '1.1',
    exportedAt: exportedAt.toISOString(),
    exportScope: {
      completeness: 'partial' as const,
      includedData: ['journal_entries'] as const,
      excludedDataStores: EXCLUDED_DATA_STORES,
    },
    workspaceId: context.workspaceId,
    userId: context.userId,
    totalEntries: entries.length,
    entries: entries.map(entry => ({
      id: entry.id,
      workspaceId: entry.workspaceId,
      userId: entry.userId,
      title: entry.title,
      contentText: entry.contentText,
      contentJson: entry.contentJson,
      sourceId: entry.sourceId ?? null,
      tags: entry.tags,
      createdAt: entry.createdAt,
      updatedAt: entry.updatedAt,
    })),
  };
}

/**
 * A partial purge is more dangerous than an unavailable purge: deleting only
 * journals would leave copies in other canonical and derived data stores.
 */
export function createPrivacyPurgeUnavailableResponse(): Response {
  return Response.json(
    {
      error:
        'Full workspace purge is not implemented across all data stores. No records were deleted.',
      code: 'PRIVACY_PURGE_UNAVAILABLE',
      complete: false,
    },
    {
      status: 501,
      headers: { 'Cache-Control': 'no-store' },
    },
  );
}
