import type { TenantContext } from '@debo/types';
import { FetchFunction, SyncConnector, SyncRecordsResult } from './types';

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
    const secretKey = this.config.secretKey || process.env.NANGO_SECRET_KEY;
    if (secretKey) {
      const host = (this.config.host || 'https://api.nango.dev').replace(/\/+$/, '');
      const query = new URLSearchParams({ model });
      if (cursor) {
        query.set('cursor', cursor);
      }

      const res = await this.fetch(`${host}/sync/records?${query.toString()}`, {
        headers: {
          'Authorization': `Bearer ${secretKey}`,
          'Connection-Id': connectionId,
          'Provider-Config-Key': this.slug,
          'User-Agent': 'Debo-Connector-Nango/1.0',
        },
      });

      if (!res.ok) {
        const errText = await res.text().catch(() => 'Nango sync failed');
        throw new Error(`Nango sync failed (${res.status}): ${errText}`);
      }

      const json = (await res.json().catch(() => ({}))) as any;
      const records = Array.isArray(json.records) ? json.records : [];
      return {
        recordsFetched: records.length,
        hasMore: Boolean(json.next_cursor),
        nextCursor: json.next_cursor,
        data: records.map((r: any) => ({
          ...r,
          connectionId,
          workspaceId: context.workspaceId,
          model,
        })),
      };
    }

    // Offline / fallback sync
    return {
      recordsFetched: 1,
      hasMore: false,
      nextCursor: undefined,
      data: [
        {
          id: `rec_${this.slug}_1`,
          connectionId,
          workspaceId: context.workspaceId,
          model,
          syncedAt: new Date().toISOString(),
          cursor,
        },
      ],
    };
  }
}
