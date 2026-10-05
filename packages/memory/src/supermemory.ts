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

    const data = (await res.json().catch(() => ({}))) as any;
    const finalId = data.id || memoryId;

    return {
      id: finalId,
      workspaceId: context.workspaceId,
      sourceId: params.sourceId,
      type: params.type || 'semantic',
      content: params.content,
      confidence: typeof data.confidence === 'number' ? data.confidence : 0.98,
      metadata: {
        ...params.metadata,
        containerId: namespace,
        provider: 'supermemory',
        externalId: data.id,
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
    const limit = params.limit || 10;
    const payload = {
      query: params.query,
    };

    const res = await this.fetch(
      `${this.baseUrl}/ns/${encodeURIComponent(namespace)}/search?searchMode=hybrid&limit=${encodeURIComponent(limit)}`,
      {
        method: 'POST',
        headers: this.getHeaders(),
        body: JSON.stringify(payload),
      },
    );

    if (!res.ok) {
      const errText = await res.text().catch(() => 'Unknown network error');
      throw new Error(`Supermemory search failed (${res.status}): ${errText}`);
    }

    const data = (await res.json().catch(() => ({}))) as any;
    const items = Array.isArray(data.results) ? data.results : Array.isArray(data) ? data : [];

    return items.map((item: any) => ({
      memory: {
        id: item.id || `mem_${Date.now()}`,
        workspaceId: context.workspaceId,
        sourceId: item.metadata?.sourceId,
        type: item.metadata?.type || 'semantic',
        content: item.memory || item.content || item.text || '',
        confidence: typeof item.similarity === 'number' ? item.similarity : 0.95,
        metadata: {
          ...item.metadata,
          containerId: namespace,
          provider: 'supermemory',
          endpoint: this.baseUrl,
        },
        createdAt: item.createdAt || new Date().toISOString(),
        updatedAt: item.updatedAt || new Date().toISOString(),
      },
      score: typeof item.similarity === 'number' ? item.similarity : item.score ?? 0.9,
    }));
  }

  async recall(context: TenantContext, query: string, limit = 5): Promise<Memory[]> {
    const results = await this.search(context, { query, limit });
    return results.map(r => r.memory);
  }

  async profile(context: TenantContext): Promise<UserProfileContext> {
    const namespace = this.getContainerId(context.workspaceId);
    try {
      const res = await this.fetch(`${this.baseUrl}/ns/${encodeURIComponent(namespace)}/profile`, {
        method: 'POST',
        headers: this.getHeaders(),
        body: JSON.stringify({}),
      });
      if (res.ok) {
        const data = (await res.json()) as any;
        const profileObj = data.profile || {};
        const staticList = Array.isArray(profileObj.static) ? profileObj.static.map((s: any) => s.memory || s.id) : [];
        const dynamicList = Array.isArray(profileObj.dynamic) ? profileObj.dynamic.map((d: any) => d.memory || d.id) : [];

        return {
          summary: dynamicList.join(' ') || staticList.join(' ') || `Supermemory profile for workspace ${context.workspaceId}`,
          preferences: staticList.reduce((acc: Record<string, string>, item: string, idx: number) => {
            acc[`item_${idx}`] = item;
            return acc;
          }, {}),
          activeProjects: dynamicList,
          keyPeople: profileObj.buckets?.people || [],
        };
      }
    } catch {
      // Degrade to fallback profile on network failure
    }

    return {
      summary: `Supermemory profile for workspace ${context.workspaceId}`,
      preferences: {},
      activeProjects: [],
      keyPeople: [],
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
      confidence: typeof data.confidence === 'number' ? data.confidence : 0.98,
      metadata: { ...updates.metadata, provider: 'supermemory', containerId: namespace },
      createdAt: data.createdAt || new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
  }
}
