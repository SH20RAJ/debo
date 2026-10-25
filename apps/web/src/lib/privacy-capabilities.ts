import type { JournalEntry, TenantContext } from '@debo/types';

export interface JournalEntryCursor {
  createdAt: string;
  id: string;
}

export interface JournalEntryReader {
  listEntries(
    context: TenantContext,
    options?: {
      limit?: number;
      offset?: number;
      createdBefore?: string;
      cursor?: JournalEntryCursor;
    },
  ): Promise<JournalEntry[]>;
}

export const JOURNAL_EXPORT_LIMITS = Object.freeze({
  maxEntries: 10_000,
  maxSerializedBytes: 15 * 1024 * 1024,
});

export class PrivacyExportLimitError extends Error {
  readonly code = 'PRIVACY_EXPORT_LIMIT_EXCEEDED';

  constructor(
    readonly maxEntries: number,
    readonly maxSerializedBytes: number,
  ) {
    super('Journal export exceeds the safe synchronous export limit.');
    this.name = 'PrivacyExportLimitError';
  }
}

function isStrictlyBeforeCursor(entry: JournalEntry, cursor: JournalEntryCursor): boolean {
  const entryTime = Date.parse(entry.createdAt);
  const cursorTime = Date.parse(cursor.createdAt);
  return (
    entryTime < cursorTime ||
    (entryTime === cursorTime && entry.id < cursor.id)
  );
}

/**
 * Read a bounded, tenant-checked journal export using keyset pagination.
 * The creation-time cutoff prevents later inserts from shifting subsequent pages.
 * Concurrent edits/deletes are not a transactionally consistent database snapshot.
 */
export async function collectAllJournalEntries(
  repository: JournalEntryReader,
  context: TenantContext,
  pageSize = 25,
  options: {
    createdBefore?: string;
    maxEntries?: number;
    maxSerializedBytes?: number;
  } = {},
): Promise<JournalEntry[]> {
  if (!Number.isSafeInteger(pageSize) || pageSize < 1 || pageSize > 500) {
    throw new RangeError('pageSize must be a positive safe integer no greater than 500');
  }

  const maxEntries = options.maxEntries ?? JOURNAL_EXPORT_LIMITS.maxEntries;
  const maxSerializedBytes =
    options.maxSerializedBytes ?? JOURNAL_EXPORT_LIMITS.maxSerializedBytes;
  if (!Number.isSafeInteger(maxEntries) || maxEntries < 1) {
    throw new RangeError('maxEntries must be a positive safe integer');
  }
  if (!Number.isSafeInteger(maxSerializedBytes) || maxSerializedBytes < 1) {
    throw new RangeError('maxSerializedBytes must be a positive safe integer');
  }

  const createdBefore = options.createdBefore ?? new Date().toISOString();
  if (!Number.isFinite(Date.parse(createdBefore))) {
    throw new RangeError('createdBefore must be a valid timestamp');
  }

  const entries: JournalEntry[] = [];
  const seenIds = new Set<string>();
  const encoder = new TextEncoder();
  // Reserve space for the JSON envelope and array delimiters.
  let serializedBytes = 0;
  let cursor: JournalEntryCursor | undefined;

  for (;;) {
    const page = await repository.listEntries(context, {
      limit: pageSize,
      createdBefore,
      cursor,
    });

    if (!Array.isArray(page) || page.length > pageSize) {
      throw new Error('Journal export repository returned an invalid page.');
    }
    if (page.length === 0) {
      if (serializedBytes + 2_048 + 2 > maxSerializedBytes) {
        throw new PrivacyExportLimitError(maxEntries, maxSerializedBytes);
      }
      return entries;
    }

    let previous = cursor;
    for (const entry of page) {
      if (!entry || typeof entry.id !== 'string' || !entry.id.trim()) {
        throw new Error('Journal export repository returned an invalid entry.');
      }
      if (entry.workspaceId !== context.workspaceId) {
        throw new Error('Journal export returned a record outside the authorized workspace.');
      }
      if (!Number.isFinite(Date.parse(entry.createdAt))) {
        throw new Error('Journal export repository returned an invalid createdAt timestamp.');
      }
      if (previous && !isStrictlyBeforeCursor(entry, previous)) {
        throw new Error('Journal export pagination was not stable; retry the export.');
      }
      if (seenIds.has(entry.id)) {
        throw new Error('Journal export pagination was not stable; retry the export.');
      }

      const exportEntry = {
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
      };
      const entryBytes = encoder.encode(JSON.stringify(exportEntry)).byteLength;
      const commaBytes = entries.length === 0 ? 0 : 1;
      const envelopeReserve = 2_048;
      if (
        entries.length >= maxEntries ||
        serializedBytes + entryBytes + commaBytes + envelopeReserve > maxSerializedBytes
      ) {
        throw new PrivacyExportLimitError(maxEntries, maxSerializedBytes);
      }

      seenIds.add(entry.id);
      entries.push(entry);
      serializedBytes += entryBytes + commaBytes;
      previous = { createdAt: entry.createdAt, id: entry.id };
    }

    if (page.length < pageSize) return entries;
    if (!previous) throw new Error('Journal export cursor did not advance.');
    cursor = previous;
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
  exportStartedAt = exportedAt.toISOString(),
) {
  return {
    exportVersion: '1.2',
    exportedAt: exportedAt.toISOString(),
    exportStartedAt,
    exportScope: {
      completeness: 'partial' as const,
      dataConsistency: 'best_effort_keyset' as const,
      includedData: ['journal_entries'] as const,
      excludedDataStores: EXCLUDED_DATA_STORES,
      consistencyNotes: [
        'Journal entries created at or after exportStartedAt are excluded.',
        'Concurrent edits and deletions are not transactionally snapshotted.',
      ] as const,
      limits: JOURNAL_EXPORT_LIMITS,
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

export function createPrivacyExportLimitResponse(error: PrivacyExportLimitError): Response {
  return Response.json(
    {
      error:
        'Journal export exceeds the safe synchronous limit. No partial export was generated.',
      code: error.code,
      complete: false,
      limits: {
        maxEntries: error.maxEntries,
        maxSerializedBytes: error.maxSerializedBytes,
      },
    },
    {
      status: 413,
      headers: {
        'Cache-Control': 'no-store',
        Pragma: 'no-cache',
        'X-Content-Type-Options': 'nosniff',
      },
    },
  );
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
