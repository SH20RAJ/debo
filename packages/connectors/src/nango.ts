import type { TenantContext } from '@debo/types';
import type { FetchFunction, SyncConnector, SyncRecordsResult } from './types';
import {
  cancelResponseBody,
  CONNECTOR_REQUEST_TIMEOUT_MS,
  isJsonRecord,
  normalizeHttpsBaseUrl,
  readBoundedJsonResponse,
} from './http';

const MAX_NANGO_CURSOR_LENGTH = 2_048;
const MAX_NANGO_IDENTIFIER_LENGTH = 256;
const MAX_NANGO_RECORDS_PER_RESPONSE = 10_000;

function requireIdentifier(value: unknown, label: string): asserts value is string {
  if (
    typeof value !== 'string' ||
    value.trim() !== value ||
    value.length < 1 ||
    value.length > MAX_NANGO_IDENTIFIER_LENGTH ||
    /[\u0000-\u001f\u007f]/.test(value)
  ) {
    throw new Error('Nango sync received an invalid ' + label + '.');
  }
}

function assertCanonicalWorkspace(record: Record<string, unknown>, workspaceId: string): void {
  for (const key of ['workspaceId', 'workspace_id']) {
    const value = record[key];
    if (value !== undefined && (typeof value !== 'string' || value !== workspaceId)) {
      throw new Error('Nango sync returned a record with inconsistent workspace metadata.');
    }
  }
}

export interface NangoClientConfig {
  secretKey?: string;
  host?: string;
  fetchFn?: FetchFunction;
}

export class NangoConnector implements SyncConnector {
  public readonly slug: string;
  public readonly displayName: string;
  public readonly config: NangoClientConfig;
  private readonly fetch: FetchFunction;

  public get clientConfig(): NangoClientConfig {
    return this.config;
  }

  constructor(slug: string, displayName: string, config: NangoClientConfig = {}) {
    this.slug = slug;
    this.displayName = displayName;
    this.config = config;
    this.fetch = config.fetchFn || globalThis.fetch;
  }

  async sync(
    context: TenantContext,
    connectionId: string,
    model: string,
    cursor?: string,
  ): Promise<SyncRecordsResult> {
    if (
      !context ||
      typeof context.workspaceId !== 'string' ||
      !context.workspaceId.trim() ||
      typeof context.userId !== 'string' ||
      !context.userId.trim()
    ) {
      throw new Error('Nango sync requires a canonical tenant context.');
    }
    requireIdentifier(connectionId, 'connection ID');
    requireIdentifier(model, 'model');
    if (cursor !== undefined && (
      typeof cursor !== 'string' ||
      cursor.length > MAX_NANGO_CURSOR_LENGTH ||
      cursor.trim() !== cursor
    )) {
      throw new Error('Nango sync received an invalid cursor.');
    }

    const configuredSecretKey = this.config.secretKey ?? process.env.NANGO_SECRET_KEY;
    const secretKey = configuredSecretKey?.trim();
    if (!secretKey) {
      throw new Error(
        'Nango sync is not configured; NANGO_SECRET_KEY is required and synthetic records are never returned.',
      );
    }

    const host = normalizeHttpsBaseUrl(this.config.host || 'https://api.nango.dev', 'Nango');
    const endpoint = new URL(`${host}/sync/records`);
    endpoint.searchParams.set('model', model);
    if (cursor !== undefined) endpoint.searchParams.set('cursor', cursor);

    let response: Response;
    try {
      response = await this.fetch(endpoint, {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${secretKey}`,
          'Connection-Id': connectionId,
          'Provider-Config-Key': this.slug,
          'User-Agent': 'Debo-Connector-Nango/1.0',
        },
        signal: AbortSignal.timeout(CONNECTOR_REQUEST_TIMEOUT_MS),
      });
    } catch {
      throw new Error('Nango sync request failed before a response was received.');
    }

    if (!response.ok) {
      await cancelResponseBody(response);
      throw new Error(`Nango sync failed with HTTP ${response.status}.`);
    }

    const payload = await readBoundedJsonResponse(response, 'Nango', 'sync');
    if (!isJsonRecord(payload) || !Array.isArray(payload.records)) {
      throw new Error('Nango sync returned an invalid response shape.');
    }
    if (payload.records.length > MAX_NANGO_RECORDS_PER_RESPONSE) {
      throw new Error('Nango sync returned too many records in one response.');
    }

    let nextCursor: string | undefined;
    if (payload.next_cursor !== undefined && payload.next_cursor !== null) {
      if (
        typeof payload.next_cursor !== 'string' ||
        payload.next_cursor.length > MAX_NANGO_CURSOR_LENGTH ||
        payload.next_cursor.trim() !== payload.next_cursor
      ) {
        throw new Error('Nango sync returned an invalid pagination cursor.');
      }
      if (payload.next_cursor.length > 0) nextCursor = payload.next_cursor;
    }

    const records = payload.records.map((record: unknown) => {
      if (!isJsonRecord(record)) {
        throw new Error('Nango sync returned a non-object record.');
      }
      assertCanonicalWorkspace(record, context.workspaceId);
      return {
        ...record,
        connectionId,
        workspaceId: context.workspaceId,
        model,
      };
    });

    return {
      recordsFetched: records.length,
      hasMore: nextCursor !== undefined,
      nextCursor,
      data: records,
    };
  }
}
