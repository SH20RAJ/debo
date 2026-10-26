import { types as utilTypes } from 'node:util';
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

const MAX_EXPORT_JSON_DEPTH = 64;
const MAX_EXPORT_JSON_NODES = 20_000;

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  if (
    value === null ||
    typeof value !== 'object' ||
    utilTypes.isProxy(value) ||
    Array.isArray(value)
  ) return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function readOwnDataProperty(record: object, key: string): unknown {
  const descriptor = Object.getOwnPropertyDescriptor(record, key);
  if (
    !descriptor ||
    !descriptor.enumerable ||
    !Object.prototype.hasOwnProperty.call(descriptor, 'value')
  ) {
    throw new Error('Journal export entry contains a missing or accessor-backed field.');
  }
  return descriptor.value;
}

function snapshotRepositoryPage(value: unknown, pageSize: number): unknown[] {
  // Array.isArray is non-trapping, but a Proxy array can still trap every later
  // reflective operation. Reject it before reading length, descriptors, or iteration.
  if (!Array.isArray(value) || utilTypes.isProxy(value)) {
    throw new Error('Journal export repository returned an invalid page.');
  }
  if (Object.getPrototypeOf(value) !== Array.prototype) {
    throw new Error('Journal export repository returned a custom-prototype page.');
  }

  const keys = Reflect.ownKeys(value);
  if (keys.some(key => typeof key !== 'string')) {
    throw new Error('Journal export repository returned a page with symbol properties.');
  }
  const length = Object.getOwnPropertyDescriptor(value, 'length')?.value;
  if (
    !Number.isSafeInteger(length) ||
    length < 0 ||
    length > pageSize ||
    keys.length !== length + 1
  ) {
    throw new Error('Journal export repository returned an invalid page.');
  }

  const snapshot: unknown[] = [];
  for (let index = 0; index < length; index += 1) {
    const descriptor = Object.getOwnPropertyDescriptor(value, String(index));
    if (
      !descriptor ||
      !descriptor.enumerable ||
      !Object.prototype.hasOwnProperty.call(descriptor, 'value')
    ) {
      throw new Error('Journal export repository returned a sparse or accessor-backed page.');
    }
    snapshot.push(descriptor.value);
  }
  return snapshot;
}

function snapshotJournalEntry(entry: JournalEntry): JournalEntry {
  if (!isPlainRecord(entry)) {
    throw new Error('Journal export repository returned a non-record entry.');
  }

  const id = readOwnDataProperty(entry, 'id');
  const workspaceId = readOwnDataProperty(entry, 'workspaceId');
  const userId = readOwnDataProperty(entry, 'userId');
  const title = readOwnDataProperty(entry, 'title');
  const contentJson = readOwnDataProperty(entry, 'contentJson');
  const contentText = readOwnDataProperty(entry, 'contentText');
  const tags = readOwnDataProperty(entry, 'tags');
  const createdAt = readOwnDataProperty(entry, 'createdAt');
  const updatedAt = readOwnDataProperty(entry, 'updatedAt');
  const sourceDescriptor = Object.getOwnPropertyDescriptor(entry, 'sourceId');
  let sourceId: unknown;

  if (sourceDescriptor) {
    if (
      !sourceDescriptor.enumerable ||
      !Object.prototype.hasOwnProperty.call(sourceDescriptor, 'value')
    ) {
      throw new Error('Journal export entry contains an accessor-backed source ID.');
    }
    sourceId = sourceDescriptor.value;
  }

  if (
    typeof id !== 'string' ||
    typeof workspaceId !== 'string' ||
    typeof userId !== 'string' ||
    typeof title !== 'string' ||
    !Array.isArray(contentJson) ||
    typeof contentText !== 'string' ||
    !Array.isArray(tags) ||
    typeof createdAt !== 'string' ||
    typeof updatedAt !== 'string' ||
    (sourceId !== undefined && sourceId !== null && typeof sourceId !== 'string')
  ) {
    throw new Error('Journal export repository returned an invalid entry shape.');
  }

  return {
    id,
    workspaceId,
    userId,
    title,
    contentJson,
    contentText,
    sourceId: sourceId == null ? undefined : sourceId,
    tags,
    createdAt,
    updatedAt,
  };
}

function jsonStringByteLength(
  value: string,
  budget: number,
  maxEntries: number,
  maxSerializedBytes: number,
): number {
  let bytes = 2; // JSON quotes.
  if (bytes > budget) throw new PrivacyExportLimitError(maxEntries, maxSerializedBytes);
  for (let index = 0; index < value.length; index += 1) {
    const code = value.charCodeAt(index);
    if (
      code === 0x22 ||
      code === 0x5c ||
      code === 0x08 ||
      code === 0x09 ||
      code === 0x0a ||
      code === 0x0c ||
      code === 0x0d
    ) {
      bytes += 2;
    } else if (code < 0x20) {
      bytes += 6; // \\u00XX
    } else if (code >= 0xd800 && code <= 0xdbff) {
      const next = value.charCodeAt(index + 1);
      if (next >= 0xdc00 && next <= 0xdfff) {
        bytes += 4;
        index += 1;
      } else {
        bytes += 6; // JSON.stringify escapes lone surrogates.
      }
    } else if (code >= 0xdc00 && code <= 0xdfff) {
      bytes += 6;
    } else if (code <= 0x7f) {
      bytes += 1;
    } else if (code <= 0x7ff) {
      bytes += 2;
    } else {
      bytes += 3;
    }

    if (bytes > budget) throw new PrivacyExportLimitError(maxEntries, maxSerializedBytes);
  }
  return bytes;
}

/**
 * Preflight JSON size without constructing a serialized copy. Repository values are
 * expected to be JSONB/plain JSON, but this boundary rejects accessors, toJSON hooks,
 * cycles, sparse arrays, custom prototypes, symbols and non-JSON values defensively.
 */
function estimateBoundedJsonBytes(
  value: unknown,
  budget: number,
  maxEntries: number,
  maxSerializedBytes: number,
): number {
  const ancestors = new Set<object>();
  let nodes = 0;
  const limitError = () => new PrivacyExportLimitError(maxEntries, maxSerializedBytes);
  const add = (current: number, addition: number): number => {
    if (
      !Number.isSafeInteger(addition) ||
      addition < 0 ||
      addition > budget ||
      current > budget - addition
    ) {
      throw limitError();
    }
    return current + addition;
  };

  const visit = (current: unknown, depth: number): number => {
    nodes += 1;
    if (depth > MAX_EXPORT_JSON_DEPTH || nodes > MAX_EXPORT_JSON_NODES) throw limitError();
    if (current === null) return 4;
    if (typeof current === 'string') {
      return jsonStringByteLength(current, budget, maxEntries, maxSerializedBytes);
    }
    if (typeof current === 'boolean') return current ? 4 : 5;
    if (typeof current === 'number') {
      if (!Number.isFinite(current)) throw new Error('Journal export contains a non-finite number.');
      return String(current).length;
    }
    if (typeof current !== 'object') {
      throw new Error('Journal export contains a non-JSON value.');
    }
    // Node's isProxy check does not invoke traps; run it before Reflect/descriptor access.
    if (utilTypes.isProxy(current)) {
      throw new Error('Journal export contains a Proxy value.');
    }
    if (ancestors.has(current)) throw new Error('Journal export contains a cyclic value.');
    ancestors.add(current);

    try {
      const keys = Reflect.ownKeys(current);
      if (keys.some(key => typeof key !== 'string')) {
        throw new Error('Journal export contains symbol properties.');
      }
      if (keys.length > MAX_EXPORT_JSON_NODES + 1) throw limitError();

      if (Array.isArray(current)) {
        if (Object.getPrototypeOf(current) !== Array.prototype) {
          throw new Error('Journal export contains a custom-prototype array.');
        }
        const lengthDescriptor = Object.getOwnPropertyDescriptor(current, 'length');
        const length = lengthDescriptor?.value;
        if (!Number.isSafeInteger(length) || length < 0) {
          throw new Error('Journal export contains an invalid array length.');
        }
        if (length > MAX_EXPORT_JSON_NODES || keys.length !== length + 1) {
          throw limitError();
        }

        let bytes = 2;
        for (let index = 0; index < length; index += 1) {
          const descriptor = Object.getOwnPropertyDescriptor(current, String(index));
          if (
            !descriptor ||
            !descriptor.enumerable ||
            !Object.prototype.hasOwnProperty.call(descriptor, 'value')
          ) {
            throw new Error('Journal export contains a sparse array or accessor.');
          }
          if (index > 0) bytes = add(bytes, 1);
          bytes = add(bytes, visit(descriptor.value, depth + 1));
        }
        return bytes;
      }

      if (!isPlainRecord(current)) {
        throw new Error('Journal export contains a custom-prototype object.');
      }

      let bytes = 2;
      let index = 0;
      for (const key of keys as string[]) {
        const descriptor = Object.getOwnPropertyDescriptor(current, key);
        if (
          !descriptor ||
          !descriptor.enumerable ||
          !Object.prototype.hasOwnProperty.call(descriptor, 'value')
        ) {
          throw new Error('Journal export contains a non-enumerable field or accessor.');
        }
        if (index > 0) bytes = add(bytes, 1);
        bytes = add(bytes, jsonStringByteLength(key, budget, maxEntries, maxSerializedBytes));
        bytes = add(bytes, 1); // Colon.
        bytes = add(bytes, visit(descriptor.value, depth + 1));
        index += 1;
      }
      return bytes;
    } finally {
      ancestors.delete(current);
    }
  };

  return visit(value, 0);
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
  const createdBeforeMs = Date.parse(createdBefore);
  if (!Number.isFinite(createdBeforeMs)) {
    throw new RangeError('createdBefore must be a valid timestamp');
  }

  const entries: JournalEntry[] = [];
  const seenIds = new Set<string>();
  const encoder = new TextEncoder();
  // Reserve space for the JSON envelope and array delimiters.
  let serializedBytes = 0;
  let cursor: JournalEntryCursor | undefined;

  for (;;) {
    const rawPage = await repository.listEntries(context, {
      limit: pageSize,
      createdBefore,
      cursor,
    });
    const page = snapshotRepositoryPage(rawPage, pageSize);

    if (page.length === 0) {
      if (serializedBytes + 2_048 + 2 > maxSerializedBytes) {
        throw new PrivacyExportLimitError(maxEntries, maxSerializedBytes);
      }
      return entries;
    }

    let previous = cursor;
    for (const untrustedEntry of page) {
      const entry = snapshotJournalEntry(untrustedEntry);
      if (!entry.id.trim()) {
        throw new Error('Journal export repository returned an invalid entry.');
      }
      if (entry.workspaceId !== context.workspaceId) {
        throw new Error('Journal export returned a record outside the authorized workspace.');
      }
      const entryTime = Date.parse(entry.createdAt);
      if (!Number.isFinite(entryTime)) {
        throw new Error('Journal export repository returned an invalid createdAt timestamp.');
      }
      if (entryTime >= createdBeforeMs) {
        throw new Error('Journal export repository returned an entry at or after the export cutoff.');
      }
      if (!Number.isFinite(Date.parse(entry.updatedAt))) {
        throw new Error('Journal export repository returned an invalid updatedAt timestamp.');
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
      const commaBytes = entries.length === 0 ? 0 : 1;
      const envelopeReserve = 2_048;
      const remainingBudget = maxSerializedBytes - serializedBytes - commaBytes - envelopeReserve;
      if (entries.length >= maxEntries || remainingBudget < 1) {
        throw new PrivacyExportLimitError(maxEntries, maxSerializedBytes);
      }

      // Preflight before JSON.stringify so a single oversized or hostile record cannot
      // allocate an unbounded serialized copy or invoke accessor/toJSON code.
      const entryBytes = estimateBoundedJsonBytes(
        exportEntry,
        remainingBudget,
        maxEntries,
        maxSerializedBytes,
      );
      const serializedEntry = JSON.stringify(exportEntry);
      if (typeof serializedEntry !== 'string') {
        throw new Error('Journal export entry could not be serialized.');
      }
      const actualBytes = encoder.encode(serializedEntry).byteLength;
      if (actualBytes !== entryBytes) {
        throw new Error('Journal export JSON byte estimate did not match serialization.');
      }
      if (serializedBytes + entryBytes + commaBytes + envelopeReserve > maxSerializedBytes) {
        throw new PrivacyExportLimitError(maxEntries, maxSerializedBytes);
      }

      // Store a detached JSON snapshot: repository mutations between pages cannot alter
      // records after their tenant, cutoff and size checks have completed.
      const snapshot = JSON.parse(serializedEntry) as JournalEntry;
      seenIds.add(snapshot.id);
      entries.push(snapshot);
      serializedBytes += entryBytes + commaBytes;
      previous = { createdAt: snapshot.createdAt, id: snapshot.id };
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

export function withPrivacyResponseHeaders(response: Response): Response {
  const headers = new Headers(response.headers);
  headers.set('Cache-Control', 'no-store');
  headers.set('Pragma', 'no-cache');
  headers.set('X-Content-Type-Options', 'nosniff');
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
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
      headers: {
        'Cache-Control': 'no-store',
        Pragma: 'no-cache',
        'X-Content-Type-Options': 'nosniff',
      },
    },
  );
}
