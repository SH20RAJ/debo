import { readFile } from 'node:fs/promises';
import { describe, expect, it } from 'bun:test';
import type { JournalEntry, TenantContext } from '@debo/types';
import {
  buildJournalExportData,
  collectAllJournalEntries,
  createPrivacyExportLimitResponse,
  createPrivacyPurgeUnavailableResponse,
  PrivacyExportLimitError,
  withPrivacyResponseHeaders,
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

function makeCursorRepository(
  rows: JournalEntry[],
  onList?: (options: {
    limit?: number;
    createdBefore?: string;
    cursor?: { createdAt: string; id: string };
  }) => void,
) {
  return {
    async listEntries(
      _context: TenantContext,
      options: {
        limit?: number;
        offset?: number;
        createdBefore?: string;
        cursor?: { createdAt: string; id: string };
      } = {},
    ) {
      onList?.(options);
      const cutoff = Date.parse(options.createdBefore ?? '9999-12-31T23:59:59.999Z');
      let page = rows.filter(entry => Date.parse(entry.createdAt) < cutoff);
      page.sort(
        (a, b) =>
          Date.parse(b.createdAt) - Date.parse(a.createdAt) || b.id.localeCompare(a.id),
      );
      if (options.cursor) {
        const cursorTime = Date.parse(options.cursor.createdAt);
        page = page.filter(entry => {
          const entryTime = Date.parse(entry.createdAt);
          return (
            entryTime < cursorTime ||
            (entryTime === cursorTime && entry.id < options.cursor!.id)
          );
        });
      } else if (options.offset) {
        page = page.slice(options.offset);
      }
      return page.slice(0, options.limit ?? 50);
    },
  };
}

describe('privacy lifecycle safety', () => {
  it('exports every journal page with a stable tenant-scoped keyset cursor', async () => {
    const rows = Array.from({ length: 237 }, (_, index) => makeEntry(index));
    const cursorIds: Array<string | null> = [];
    const repository = makeCursorRepository(rows, options => {
      cursorIds.push(options.cursor?.id ?? null);
    });

    const entries = await collectAllJournalEntries(repository, context, 100, {
      createdBefore: '2026-10-26T00:00:00.000Z',
      maxEntries: 300,
    });

    expect(entries).toHaveLength(237);
    expect(cursorIds).toHaveLength(3);
    expect(cursorIds[0]).toBeNull();
    expect(cursorIds[1]).toBe(entries[99]?.id);
    expect(cursorIds[2]).toBe(entries[199]?.id);
  });

  it('excludes entries inserted after the export cutoff without offset-shifting pages', async () => {
    const rows = Array.from({ length: 30 }, (_, index) => makeEntry(index));
    let inserted = false;
    const repository = makeCursorRepository(rows, options => {
      if (options.cursor && !inserted) {
        rows.push({
          ...makeEntry(999),
          createdAt: '2026-10-26T00:00:01.000Z',
        });
        inserted = true;
      }
    });

    const entries = await collectAllJournalEntries(repository, context, 10, {
      createdBefore: '2026-10-26T00:00:00.000Z',
      maxEntries: 100,
    });

    expect(entries).toHaveLength(30);
    expect(entries.some(entry => entry.id === 'jrn_999')).toBe(false);
  });

  it('excludes records at the exclusive export cutoff', async () => {
    const row = {
      ...makeEntry(1),
      createdAt: '2026-10-26T00:00:00.000Z',
    };
    const repository = makeCursorRepository([row]);

    const entries = await collectAllJournalEntries(repository, context, 25, {
      createdBefore: '2026-10-26T00:00:00.000Z',
    });

    expect(entries).toHaveLength(0);
  });

  it('rejects a repository page that contains another workspace record', async () => {
    const foreign = { ...makeEntry(1), workspaceId: 'wsp_other' };
    const repository = makeCursorRepository([foreign]);

    await expect(
      collectAllJournalEntries(repository, context, 25, {
        createdBefore: '2026-10-26T00:00:00.000Z',
      }),
    ).rejects.toThrow('outside the authorized workspace');
  });

  it('fails the whole export when the entry-count limit is exceeded', async () => {
    const repository = makeCursorRepository(
      Array.from({ length: 4 }, (_, index) => makeEntry(index)),
    );

    await expect(
      collectAllJournalEntries(repository, context, 2, {
        createdBefore: '2026-10-26T00:00:00.000Z',
        maxEntries: 3,
        maxSerializedBytes: 10_000,
      }),
    ).rejects.toBeInstanceOf(PrivacyExportLimitError);
  });

  it('fails the whole export when the serialized-byte limit is exceeded', async () => {
    const largeEntry = { ...makeEntry(1), contentText: 'x'.repeat(5_000) };
    const repository = makeCursorRepository([largeEntry]);

    await expect(
      collectAllJournalEntries(repository, context, 25, {
        createdBefore: '2026-10-26T00:00:00.000Z',
        maxEntries: 10,
        maxSerializedBytes: 3_000,
      }),
    ).rejects.toBeInstanceOf(PrivacyExportLimitError);
  });

  it('labels the journal export as partial and lists excluded data stores', () => {
    const payload = buildJournalExportData(
      context,
      [makeEntry(1)],
      new Date('2026-10-25T00:00:00.000Z'),
      '2026-10-24T00:00:00.000Z',
    );

    expect(payload.exportVersion).toBe('1.2');
    expect(payload.exportStartedAt).toBe('2026-10-24T00:00:00.000Z');
    expect(payload.exportScope.dataConsistency).toBe('best_effort_keyset');
    expect(payload.exportScope.completeness).toBe('partial');
    expect(payload.exportScope.includedData).toEqual(['journal_entries']);
    expect(payload.exportScope.excludedDataStores).toContain('Cloudflare R2 raw source files');
    expect(payload.exportScope.excludedDataStores).toContain('Supermemory vector/index records');
    expect(payload.entries[0]?.sourceId).toBeNull();
  });

  it('returns a non-cacheable 413 without a partial export when limits are exceeded', async () => {
    const response = createPrivacyExportLimitResponse(new PrivacyExportLimitError(10, 3_000));
    const body = (await response.json()) as Record<string, unknown>;

    expect(response.status).toBe(413);
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    expect(response.headers.get('X-Content-Type-Options')).toBe('nosniff');
    expect(body.code).toBe('PRIVACY_EXPORT_LIMIT_EXCEEDED');
    expect(body.complete).toBe(false);
    expect(body.success).toBeUndefined();
    expect(body.entries).toBeUndefined();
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
    expect(route).toContain('PrivacyExportLimitError');
    expect(route).toContain('createPrivacyExportLimitResponse');
    expect(route).toContain("headers.set('Cache-Control', 'no-store')");
    expect(route).toContain('EXPORT_PAGE_SIZE = 25');
    expect(route).toContain("'Cache-Control': 'no-store'");
  });

  it('keeps in-memory journal pagination compatible with the database repository', async () => {
    const source = await readFile(new URL('../src/lib/db.ts', import.meta.url), 'utf8');

    expect(source).toContain('return entries.slice(offset, offset + limit)');
  });
  it('rejects repository rows at or after the export cutoff even if the adapter ignores it', async () => {
    const atCutoff = {
      ...makeEntry(1),
      createdAt: '2026-10-26T00:00:00.000Z',
    };
    const repository = {
      async listEntries() {
        return [atCutoff];
      },
    };

    await expect(
      collectAllJournalEntries(repository, context, 25, {
        createdBefore: '2026-10-26T00:00:00.000Z',
      }),
    ).rejects.toThrow('at or after the export cutoff');
  });

  it('rejects toJSON hooks in stored JSON before serialization can invoke them', async () => {
    let invoked = false;
    const hostile = Object.defineProperty({}, 'toJSON', {
      enumerable: true,
      value: () => {
        invoked = true;
        return { secret: 'unexpected' };
      },
    });
    const repository = makeCursorRepository([
      { ...makeEntry(1), contentJson: [hostile] },
    ]);

    await expect(
      collectAllJournalEntries(repository, context, 25, {
        createdBefore: '2026-10-26T00:00:00.000Z',
      }),
    ).rejects.toThrow();
    expect(invoked).toBe(false);
  });

  it('rejects nested accessors without invoking them during export preflight', async () => {
    let invoked = false;
    const hostile: Record<string, unknown> = {};
    Object.defineProperty(hostile, 'secret', {
      enumerable: true,
      get() {
        invoked = true;
        return 'unexpected';
      },
    });
    const repository = makeCursorRepository([
      { ...makeEntry(1), contentJson: [hostile] },
    ]);

    await expect(
      collectAllJournalEntries(repository, context, 25, {
        createdBefore: '2026-10-26T00:00:00.000Z',
      }),
    ).rejects.toThrow();
    expect(invoked).toBe(false);
  });

  it('detaches collected rows so later repository mutations cannot bypass prior checks', async () => {
    const first = makeEntry(2);
    const second = makeEntry(1);
    const repository = makeCursorRepository([first, second], options => {
      if (options.cursor) {
        first.contentText = 'x'.repeat(5_000);
        first.workspaceId = 'wsp_other';
      }
    });

    const entries = await collectAllJournalEntries(repository, context, 1, {
      createdBefore: '2026-10-26T00:00:00.000Z',
      maxEntries: 10,
      maxSerializedBytes: 10_000,
    });
    const exportedFirst = entries.find(entry => entry.id === first.id);

    expect(exportedFirst?.workspaceId).toBe(context.workspaceId);
    expect(exportedFirst?.contentText).toBe('content 2');
  });


  it('rejects a proxied repository page before invoking traps or iterators', async () => {
    let trapCalls = 0;
    const page = new Proxy([makeEntry(1)], {
      get(_target, prop) {
        if (prop === 'then') return undefined;
        trapCalls += 1;
        throw new Error('unexpected proxy get trap');
      },
      ownKeys() {
        trapCalls += 1;
        throw new Error('unexpected proxy ownKeys trap');
      },
      getOwnPropertyDescriptor() {
        trapCalls += 1;
        throw new Error('unexpected proxy descriptor trap');
      },
    });
    const repository = {
      async listEntries() {
        return page as unknown as JournalEntry[];
      },
    };

    await expect(
      collectAllJournalEntries(repository, context, 25, {
        createdBefore: '2026-10-26T00:00:00.000Z',
      }),
    ).rejects.toThrow('invalid page');
    expect(trapCalls).toBe(0);
  });

  it('rejects proxied rows and nested JSON before reflective traps execute', async () => {
    let trapCalls = 0;
    const proxiedRow = new Proxy(makeEntry(1), {
      getPrototypeOf() {
        trapCalls += 1;
        throw new Error('unexpected row prototype trap');
      },
      ownKeys() {
        trapCalls += 1;
        throw new Error('unexpected row ownKeys trap');
      },
    });
    const rowRepository = {
      async listEntries() {
        return [proxiedRow] as unknown as JournalEntry[];
      },
    };

    await expect(
      collectAllJournalEntries(rowRepository, context, 25, {
        createdBefore: '2026-10-26T00:00:00.000Z',
      }),
    ).rejects.toThrow('non-record entry');
    expect(trapCalls).toBe(0);

    const nestedProxy = new Proxy({ secret: 'unexpected' }, {
      ownKeys() {
        trapCalls += 1;
        throw new Error('unexpected nested ownKeys trap');
      },
      getPrototypeOf() {
        trapCalls += 1;
        throw new Error('unexpected nested prototype trap');
      },
    });
    const nestedRepository = makeCursorRepository([
      { ...makeEntry(2), contentJson: [nestedProxy] },
    ]);

    await expect(
      collectAllJournalEntries(nestedRepository, context, 25, {
        createdBefore: '2026-10-26T00:00:00.000Z',
      }),
    ).rejects.toThrow('Proxy value');
    expect(trapCalls).toBe(0);
  });

  it('rejects a custom page iterator without invoking its getter', async () => {
    let iteratorGetterCalls = 0;
    const page = [makeEntry(1)];
    Object.defineProperty(page, Symbol.iterator, {
      configurable: true,
      get() {
        iteratorGetterCalls += 1;
        throw new Error('unexpected iterator getter');
      },
    });
    const repository = {
      async listEntries() {
        return page;
      },
    };

    await expect(
      collectAllJournalEntries(repository, context, 25, {
        createdBefore: '2026-10-26T00:00:00.000Z',
      }),
    ).rejects.toThrow('symbol properties');
    expect(iteratorGetterCalls).toBe(0);
  });

  it('applies non-cacheable security headers to privacy error responses', async () => {
    const response = withPrivacyResponseHeaders(
      Response.json({ error: 'Authentication required' }, { status: 401 }),
    );

    expect(response.status).toBe(401);
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    expect(response.headers.get('Pragma')).toBe('no-cache');
    expect(response.headers.get('X-Content-Type-Options')).toBe('nosniff');
  });

});
