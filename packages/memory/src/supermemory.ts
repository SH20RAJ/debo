import type { Memory, TenantContext } from '@debo/types';
import type {
  MemoryProvider,
  MemorySearchParams,
  MemorySearchResult,
  RememberParams,
  UserProfileContext,
} from './provider';

export type FetchFunction = (input: string | URL | Request, init?: RequestInit) => Promise<Response>;

export interface SupermemoryConfig {
  apiKey: string;
  baseUrl?: string;
  fetchFn?: FetchFunction;
}

/**
 * SupermemoryAdapter
 * Production implementation of MemoryProvider for Supermemory.
 * Performs real provider HTTP API operations with workspace-scoped containerTags.
 */
export class SupermemoryAdapter implements MemoryProvider {
  public readonly name = 'supermemory';
  public readonly apiKey: string;
  public readonly baseUrl: string;
  private readonly fetch: FetchFunction;

  constructor(config: SupermemoryConfig) {
    if (!config.apiKey) {
      throw new Error('SupermemoryAdapter requires a valid apiKey.');
    }
    this.apiKey = config.apiKey;
    this.baseUrl = (config.baseUrl || 'https://api.supermemory.ai').replace(/\/+$/, '');
    this.fetch = config.fetchFn || globalThis.fetch;
  }

  public getContainerId(workspaceId: string): string {
    return `debo_${workspaceId}`;
  }

  private getHeaders(): HeadersInit {
    return {
      'Authorization': `Bearer ${this.apiKey}`,
      'Content-Type': 'application/json',
      'User-Agent': 'Debo-Memory-OS/1.0',
    };
  }

  async remember(context: TenantContext, params: RememberParams): Promise<Memory> {
    const namespace = this.getContainerId(context.workspaceId);
    const memoryId = `mem_sm_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const payload = {
      content: params.content,
      id: memoryId,
      metadata: {
        ...params.metadata,
        workspaceId: context.workspaceId,
        userId: context.userId,
        sourceId: params.sourceId,
        type: params.type || 'semantic',
      },
    };

    const res = await this.fetch(`${this.baseUrl}/ns/${encodeURIComponent(namespace)}/document?dreaming=instant`, {
      method: 'POST',
      headers: this.getHeaders(),
      body: JSON.stringify(payload),
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => 'Unknown network error');
      throw new Error(`Supermemory remember failed (${res.status}): ${errText}`);
    }

    let data: unknown;
    try {
      data = await res.json();
    } catch {
      throw new Error('Supermemory remember returned invalid JSON');
    }

    if (
      !data ||
      typeof data !== 'object' ||
      Array.isArray(data) ||
      typeof (data as { id?: unknown }).id !== 'string' ||
      !(data as { id: string }).id.trim()
    ) {
      throw new Error('Supermemory remember returned an invalid response payload');
    }

    const response = data as { id: string; confidence?: unknown };
    const finalId = response.id;

    return {
      id: finalId,
      workspaceId: context.workspaceId,
      sourceId: params.sourceId,
      type: params.type || 'semantic',
      content: params.content,
      confidence: typeof response.confidence === 'number' && Number.isFinite(response.confidence)
        ? Math.max(0, Math.min(1, response.confidence))
        : 0,
      metadata: {
        ...params.metadata,
        containerId: namespace,
        provider: 'supermemory',
        externalId: response.id,
        endpoint: this.baseUrl,
      },
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
  }

  async search(
    context: TenantContext,
    params: MemorySearchParams,
  ): Promise<MemorySearchResult[]> {
    const namespace = this.getContainerId(context.workspaceId);
    const requestedLimit = params.limit ?? 10;
    const limit = Number.isFinite(requestedLimit)
      ? Math.max(1, Math.min(100, Math.floor(requestedLimit)))
      : 10;

    const res = await this.fetch(
      this.baseUrl + '/ns/' + encodeURIComponent(namespace) + '/search?searchMode=hybrid&limit=' + encodeURIComponent(limit),
      {
        method: 'POST',
        headers: this.getHeaders(),
        body: JSON.stringify({ query: params.query }),
      },
    );

    if (!res.ok) {
      const errText = await res.text().catch(() => 'Unknown network error');
      throw new Error('Supermemory search failed (' + res.status + '): ' + errText);
    }

    let data: any;
    try {
      data = await res.json();
    } catch {
      throw new Error('Supermemory search returned invalid JSON');
    }

    const items = Array.isArray(data?.results) ? data.results : Array.isArray(data) ? data : null;
    if (!items) {
      throw new Error('Supermemory search returned an invalid result payload');
    }

    // The provider namespace is workspace-scoped. Apply the remaining requested filters
    // locally as well, rather than silently ignoring fields in MemorySearchParams.
    return items.flatMap((item: any): MemorySearchResult[] => {
      if (!item || typeof item !== 'object' || Array.isArray(item)) {
        return [];
      }

      const id = typeof item.id === 'string' && item.id.trim() ? item.id : null;
      const content = [item.memory, item.content, item.text].find(
        (value: unknown) => typeof value === 'string' && value.trim().length > 0,
      ) as string | undefined;
      if (!id || !content) {
        // Never manufacture IDs for malformed provider records.
        return [];
      }

      const metadata =
        item.metadata && typeof item.metadata === 'object' && !Array.isArray(item.metadata)
          ? item.metadata
          : {};
      const type = typeof metadata.type === 'string' ? metadata.type : 'semantic';
      const sourceId = typeof metadata.sourceId === 'string' ? metadata.sourceId : undefined;
      const rawScore = typeof item.similarity === 'number' ? item.similarity : item.score;
      const score =
        typeof rawScore === 'number' && Number.isFinite(rawScore)
          ? Math.max(0, Math.min(1, rawScore))
          : 0;

      if (params.types && !params.types.includes(type as Memory['type'])) {
        return [];
      }
      if (params.sourceId && sourceId !== params.sourceId) {
        return [];
      }
      if (params.minConfidence !== undefined && score < params.minConfidence) {
        return [];
      }

      const now = new Date().toISOString();
      const createdAt = typeof item.createdAt === 'string' ? item.createdAt : now;
      const updatedAt = typeof item.updatedAt === 'string' ? item.updatedAt : now;

      return [{
        memory: {
          id,
          workspaceId: context.workspaceId,
          sourceId,
          type: type as Memory['type'],
          content,
          confidence: score,
          metadata: {
            ...metadata,
            containerId: namespace,
            provider: 'supermemory',
            endpoint: this.baseUrl,
          },
          createdAt,
          updatedAt,
        },
        score,
      }];
    });
  }

  async recall(context: TenantContext, query: string, limit = 5): Promise<Memory[]> {
    const results = await this.search(context, { query, limit });
    return results.map(r => r.memory);
  }

  async profile(context: TenantContext): Promise<UserProfileContext> {
    const namespace = this.getContainerId(context.workspaceId);
    const res = await this.fetch(
      this.baseUrl + '/ns/' + encodeURIComponent(namespace) + '/profile',
      {
        method: 'POST',
        headers: this.getHeaders(),
        body: JSON.stringify({}),
      },
    );

    // Surface provider failures so MemoryService can mark the subsystem degraded.
    // A fabricated empty profile would be indistinguishable from a real profile with no facts.
    if (!res.ok) {
      throw new Error('Supermemory profile failed (' + res.status + ')');
    }

    let data: any;
    try {
      data = await res.json();
    } catch {
      throw new Error('Supermemory profile returned invalid JSON');
    }

    const profileObj = data?.profile;
    if (!profileObj || typeof profileObj !== 'object' || Array.isArray(profileObj)) {
      throw new Error('Supermemory profile returned an invalid response payload');
    }

    const staticList = Array.isArray(profileObj.static)
      ? profileObj.static
          .map((item: any) => item?.memory || item?.id)
          .filter((item: unknown): item is string => typeof item === 'string')
      : [];
    const dynamicList = Array.isArray(profileObj.dynamic)
      ? profileObj.dynamic
          .map((item: any) => item?.memory || item?.id)
          .filter((item: unknown): item is string => typeof item === 'string')
      : [];
    const keyPeople = Array.isArray(profileObj.buckets?.people)
      ? profileObj.buckets.people.filter((item: unknown): item is string => typeof item === 'string')
      : [];

    return {
      summary: dynamicList.join(' ') || staticList.join(' '),
      preferences: staticList.reduce((acc: Record<string, string>, item: string, idx: number) => {
        acc['item_' + idx] = item;
        return acc;
      }, {}),
      activeProjects: dynamicList,
      keyPeople,
    };
  }

  async forget(context: TenantContext, memoryId: string): Promise<boolean> {
    const namespace = this.getContainerId(context.workspaceId);
    const res = await this.fetch(
      `${this.baseUrl}/ns/${encodeURIComponent(namespace)}/memories`,
      {
        method: 'DELETE',
        headers: this.getHeaders(),
        body: JSON.stringify({ ids: [memoryId] }),
      },
    );

    if (!res.ok && res.status !== 404) {
      const errText = await res.text().catch(() => 'Unknown network error');
      throw new Error(`Supermemory forget failed (${res.status}): ${errText}`);
    }

    return true;
  }

  async update(
    context: TenantContext,
    memoryId: string,
    updates: Partial<RememberParams>,
  ): Promise<Memory> {
    const namespace = this.getContainerId(context.workspaceId);
    const payload = {
      content: updates.content,
      metadata: updates.metadata,
    };

    const res = await this.fetch(`${this.baseUrl}/ns/${encodeURIComponent(namespace)}/document/${encodeURIComponent(memoryId)}`, {
      method: 'PATCH',
      headers: this.getHeaders(),
      body: JSON.stringify(payload),
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => 'Unknown network error');
      throw new Error(`Supermemory update failed (${res.status}): ${errText}`);
    }

    const data = (await res.json().catch(() => ({}))) as any;
    return {
      id: memoryId,
      workspaceId: context.workspaceId,
      sourceId: updates.sourceId,
      type: updates.type || 'semantic',
      content: updates.content || '',
      confidence: typeof data.confidence === 'number' && Number.isFinite(data.confidence)
        ? Math.max(0, Math.min(1, data.confidence))
        : 0,
      metadata: { ...updates.metadata, provider: 'supermemory', containerId: namespace },
      createdAt: data.createdAt || new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
  }
}
