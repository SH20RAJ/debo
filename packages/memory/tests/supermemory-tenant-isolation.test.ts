import { describe, expect, it } from 'bun:test';
import { SupermemoryAdapter } from '../src/supermemory';
import type { MemorySearchParams, MemorySearchResult } from '../src/provider';

const tenant = {
  workspaceId: 'ws_alpha',
  userId: 'usr_requester',
  role: 'owner' as const,
};

function providerResult(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    id: 'mem_alpha',
    memory: 'A source-grounded memory',
    score: 0.88,
    similarity: 0.9,
    confidence: 0.91,
    metadata: {
      workspaceId: tenant.workspaceId,
      userId: 'usr_original_author',
      sourceId: 'src_alpha',
      type: 'episodic',
    },
    ...overrides,
  };
}

function adapterFor(body: unknown, onFetch?: () => void): SupermemoryAdapter {
  return new SupermemoryAdapter({
    apiKey: 'test-only-key',
    fetchFn: async () => {
      onFetch?.();
      return new Response(JSON.stringify(body), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      });
    },
  });
}

describe('Supermemory adapter tenant and search-filter boundaries', () => {
  it('rejects provider results that claim a different workspace in metadata', async () => {
    const adapter = adapterFor({
      results: [providerResult({
        metadata: {
          workspaceId: 'ws_victim',
          sourceId: 'src_alpha',
          type: 'episodic',
        },
      })],
    });

    await expect(adapter.search(tenant, { query: 'memory' }))
      .rejects.toThrow('inconsistent workspace metadata');
  });

  it('rejects provider results that claim a different top-level workspace', async () => {
    const adapter = adapterFor({
      results: [providerResult({ workspace_id: 'ws_victim' })],
    });

    await expect(adapter.search(tenant, { query: 'memory' }))
      .rejects.toThrow('inconsistent workspace metadata');
  });

  it('rejects conflicting top-level and metadata source identifiers', async () => {
    const adapter = adapterFor({
      results: [providerResult({ sourceId: 'src_other' })],
    });

    await expect(adapter.search(tenant, { query: 'memory' }))
      .rejects.toThrow('inconsistent source metadata');
  });

  it('enforces source, type, and minimum-confidence filters before returning results', async () => {
    const adapter = adapterFor({
      results: [
        providerResult(),
        providerResult({
          id: 'mem_semantic',
          metadata: {
            workspaceId: tenant.workspaceId,
            userId: 'usr_other_author',
            sourceId: 'src_alpha',
            type: 'semantic',
          },
        }),
        providerResult({
          id: 'mem_other_source',
          metadata: {
            workspaceId: tenant.workspaceId,
            sourceId: 'src_beta',
            type: 'episodic',
          },
        }),
        providerResult({
          id: 'mem_low_confidence',
          confidence: 0.2,
          similarity: 0.2,
        }),
      ],
    });

    const params: MemorySearchParams = {
      query: 'memory',
      limit: 10,
      sourceId: 'src_alpha',
      types: ['episodic'],
      minConfidence: 0.8,
    };
    const results: MemorySearchResult[] = await adapter.search(tenant, params);

    expect(results.map((result) => result.memory.id)).toEqual(['mem_alpha']);
    expect(results[0]?.memory.workspaceId).toBe(tenant.workspaceId);
    expect(results[0]?.memory.metadata.userId).toBe('usr_original_author');
  });

  it('rejects invalid confidence filters before dispatching a provider request', async () => {
    let fetchCalls = 0;
    const adapter = adapterFor({ results: [] }, () => { fetchCalls += 1; });

    await expect(adapter.search(tenant, { query: 'memory', minConfidence: 1.01 }))
      .rejects.toThrow('minConfidence');
    expect(fetchCalls).toBe(0);
  });

  it('returns no results for an explicitly empty type filter without provider dispatch', async () => {
    let fetchCalls = 0;
    const adapter = adapterFor({ results: [] }, () => { fetchCalls += 1; });

    await expect(adapter.search(tenant, { query: 'memory', types: [] })).resolves.toEqual([]);
    expect(fetchCalls).toBe(0);
  });
});
