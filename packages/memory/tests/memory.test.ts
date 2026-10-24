import { describe, expect, it } from 'bun:test';
import type { TenantContext } from '@debo/types';
import { createDefaultMemoryService, DegradedMemoryProvider, MemoryService, SupermemoryAdapter } from '../src/index';

describe('@debo/memory subsystem', () => {
  const contextA: TenantContext = {
    workspaceId: 'wsp_alpha',
    userId: 'usr_alice',
    role: 'owner',
  };

  const contextB: TenantContext = {
    workspaceId: 'wsp_bravo',
    userId: 'usr_bob',
    role: 'owner',
  };

  it('DegradedMemoryProvider guarantees strict tenant isolation', async () => {
    const provider = new DegradedMemoryProvider();

    // Remember in Workspace Alpha
    await provider.remember(contextA, {
      content: 'Alice prefers dark mode in all IDEs.',
      type: 'declarative',
    });

    // Search from Workspace Alpha
    const resultsA = await provider.search(contextA, { query: 'dark mode' });
    expect(resultsA).toHaveLength(1);
    expect(resultsA[0]!.memory.content).toContain('Alice prefers dark mode');

    // Search from Workspace Bravo (Must return 0 records - zero tenant leakage)
    const resultsB = await provider.search(contextB, { query: 'dark mode' });
    expect(resultsB).toHaveLength(0);
  });

  it('DegradedMemoryProvider lifecycle: remember, update, forget', async () => {
    const provider = new DegradedMemoryProvider();

    const mem = await provider.remember(contextA, {
      content: 'Meeting with investors set for Tuesday at 3pm.',
    });
    expect(mem.id).toBeDefined();

    // Update
    const updated = await provider.update(contextA, mem.id, {
      content: 'Meeting with investors rescheduled to Thursday at 4pm.',
    });
    expect(updated.content).toContain('Thursday at 4pm');

    // Forget
    const deleted = await provider.forget(contextA, mem.id);
    expect(deleted).toBe(true);

    const postSearch = await provider.search(contextA, { query: 'investors' });
    expect(postSearch).toHaveLength(0);
  });

  it('SupermemoryAdapter creates scoped container memories via real HTTP calls', async () => {
    let capturedUrl = '';
    let capturedMethod = '';
    let capturedHeaders: any = {};
    let capturedBody: any = null;

    const mockFetch = async (url: any, init?: any): Promise<Response> => {
      capturedUrl = url.toString();
      capturedMethod = init?.method || 'GET';
      capturedHeaders = init?.headers;
      capturedBody = init?.body ? JSON.parse(init.body as string) : null;

      return new Response(
        JSON.stringify({
          id: 'doc_123',
          status: 'success',
          confidence: 0.99,
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    };

    const adapter = new SupermemoryAdapter({ apiKey: 'sm_test_key_xyz', fetchFn: mockFetch });
    const mem = await adapter.remember(contextA, {
      content: 'Architecture decision: use LangGraph JS for agent graphs.',
    });

    expect(capturedUrl).toContain('/ns/debo_wsp_alpha/document?dreaming=instant');
    expect(capturedMethod).toBe('POST');
    expect(capturedHeaders['Authorization']).toBe('Bearer sm_test_key_xyz');
    expect(capturedBody.content).toContain('LangGraph JS');
    expect(capturedBody.metadata.workspaceId).toBe('wsp_alpha');
    expect(mem.id).toBe('doc_123');
    expect(mem.workspaceId).toBe('wsp_alpha');
    expect((mem.metadata as any).containerId).toBe('debo_wsp_alpha');
    expect(mem.confidence).toBe(0.99);
  });

  it('rejects malformed successful provider responses instead of fabricating saved memories', async () => {
    const adapter = new SupermemoryAdapter({
      apiKey: 'sm_test_key_xyz',
      fetchFn: async () => new Response('not-json', { status: 200 }),
    });

    await expect(
      adapter.remember(contextA, { content: 'Should not be reported as saved.' }),
    ).rejects.toThrow('Supermemory remember returned invalid JSON');
  });

  it('rejects a successful write response that omits the provider memory ID', async () => {
    const adapter = new SupermemoryAdapter({
      apiKey: 'sm_test_key_xyz',
      fetchFn: async () =>
        new Response(JSON.stringify({ status: 'queued' }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
    });

    await expect(
      adapter.remember(contextA, { content: 'Must have a provider-confirmed ID.' }),
    ).rejects.toThrow('Supermemory remember returned an invalid response payload');
  });

  it('SupermemoryAdapter searches, updates, forgets, and fetches profiles correctly', async () => {
    const requests: { url: string; method: string; body: any }[] = [];

    const mockFetch = async (url: any, init?: any): Promise<Response> => {
      const u = url.toString();
      const method = init?.method || 'GET';
      const body = init?.body ? JSON.parse(init.body as string) : null;
      requests.push({ url: u, method, body });

      if (u.includes('/search')) {
        return new Response(
          JSON.stringify({
            results: [
              {
                id: 'doc_found_1',
                memory: 'Agent graphs require LangGraph JS checkpointer',
                similarity: 0.94,
                metadata: { sourceId: 'src_notes' },
              },
            ],
            searchTime: 14,
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }

      if (u.includes('/profile')) {
        return new Response(
          JSON.stringify({
            profile: {
              static: [{ id: 's1', memory: 'Prefers TypeScript' }],
              dynamic: [{ id: 'd1', memory: 'Working on Debo memory OS' }],
              buckets: { people: ['Kunal'] },
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }

      if (method === 'PATCH') {
        return new Response(JSON.stringify({ id: 'doc_found_1' }), { status: 200 });
      }

      if (method === 'DELETE') {
        return new Response(JSON.stringify({ count: 1, errors: [], matches: [] }), { status: 200 });
      }

      return new Response('{}', { status: 200 });
    };

    const adapter = new SupermemoryAdapter({ apiKey: 'sm_test_key_xyz', fetchFn: mockFetch });

    // Search
    const searchResults = await adapter.search(contextA, { query: 'LangGraph' });
    expect(searchResults).toHaveLength(1);
    expect(searchResults[0]!.memory.content).toContain('Agent graphs require LangGraph');
    expect(searchResults[0]!.score).toBe(0.94);

    // Profile
    const profile = await adapter.profile(contextA);
    expect(profile.summary).toContain('Working on Debo memory OS');
    expect(profile.preferences['item_0']).toBe('Prefers TypeScript');
    expect(profile.activeProjects).toContain('Working on Debo memory OS');
    expect(profile.keyPeople).toContain('Kunal');

    // Update
    const updated = await adapter.update(contextA, 'doc_found_1', { content: 'Updated memory text' });
    expect(updated.content).toBe('Updated memory text');

    // Forget
    const forgotten = await adapter.forget(contextA, 'doc_found_1');
    expect(forgotten).toBe(true);

    expect(requests.some(r => r.url.includes('/search') && r.method === 'POST')).toBe(true);
    expect(requests.some(r => r.url.includes('/profile') && r.method === 'POST')).toBe(true);
    expect(requests.some(r => r.url.includes('/document/doc_found_1') && r.method === 'PATCH')).toBe(true);
    expect(requests.some(r => r.url.includes('/memories') && r.method === 'DELETE')).toBe(true);
  });

  it('surfaces provider failures instead of claiming volatile fallback writes were saved', async () => {
    const failingProvider = {
      name: 'failing_primary',
      remember: async () => {
        throw new Error('Supermemory 503 Service Unavailable');
      },
      search: async () => {
        throw new Error('Supermemory 503');
      },
      recall: async () => {
        throw new Error('Supermemory 503');
      },
      profile: async () => {
        throw new Error('Supermemory 503');
      },
      forget: async () => {
        throw new Error('Supermemory 503');
      },
      update: async () => {
        throw new Error('Supermemory 503');
      },
    };

    const service = new MemoryService(failingProvider);
    expect(service.isInDegradedMode).toBe(false);

    await expect(
      service.remember(contextA, { content: 'Important note during provider outage.' }),
    ).rejects.toThrow('Supermemory 503 Service Unavailable');
    expect(service.isInDegradedMode).toBe(true);

    // An unavailable provider must not turn a search failure into a false "no memories" answer.
    await expect(service.recall(contextA, 'outage')).rejects.toThrow('Supermemory 503');
  });

  it('refuses volatile fallback storage in production when Supermemory is not configured', () => {
    const previousKey = process.env.SUPERMEMORY_API_KEY;
    const previousNodeEnv = process.env.NODE_ENV;
    try {
      delete process.env.SUPERMEMORY_API_KEY;
      process.env.NODE_ENV = 'production';
      expect(() => createDefaultMemoryService()).toThrow(
        /SUPERMEMORY_API_KEY is required in production/,
      );
    } finally {
      if (previousKey === undefined) delete process.env.SUPERMEMORY_API_KEY;
      else process.env.SUPERMEMORY_API_KEY = previousKey;
      if (previousNodeEnv === undefined) delete process.env.NODE_ENV;
      else process.env.NODE_ENV = previousNodeEnv;
    }
  });

  it('createDefaultMemoryService initializes SupermemoryAdapter when API key is provided and DegradedMemoryProvider when not', () => {
    const prevKey = process.env.SUPERMEMORY_API_KEY;

    try {
      process.env.SUPERMEMORY_API_KEY = 'sm_live_secret';
      const smService = createDefaultMemoryService();
      expect(smService.primaryProvider.name).toBe('supermemory');

      delete process.env.SUPERMEMORY_API_KEY;
      const degService = createDefaultMemoryService();
      expect(degService.primaryProvider.name).toBe('degraded_fallback');
    } finally {
      if (prevKey) {
        process.env.SUPERMEMORY_API_KEY = prevKey;
      } else {
        delete process.env.SUPERMEMORY_API_KEY;
      }
    }
  });

  it('SupermemoryAdapter applies source, type, and confidence filters without inventing result IDs or scores', async () => {
    const mockFetch = async (): Promise<Response> =>
      new Response(
        JSON.stringify({
          results: [
            {
              id: 'allowed_high',
              memory: 'Relevant source-grounded memory',
              similarity: 0.91,
              metadata: { sourceId: 'src_allowed', type: 'semantic' },
            },
            {
              id: 'wrong_source',
              memory: 'Memory from another source',
              similarity: 0.99,
              metadata: { sourceId: 'src_other', type: 'semantic' },
            },
            {
              id: 'low_confidence',
              memory: 'Low confidence result',
              similarity: 0.2,
              metadata: { sourceId: 'src_allowed', type: 'semantic' },
            },
            {
              id: 'wrong_type',
              memory: 'Different category',
              similarity: 0.99,
              metadata: { sourceId: 'src_allowed', type: 'episodic' },
            },
            {
              memory: 'Malformed result without a stable provider ID',
              similarity: 0.99,
              metadata: { sourceId: 'src_allowed', type: 'semantic' },
            },
            {
              id: 'missing_score',
              memory: 'Provider omitted a score',
              metadata: { sourceId: 'src_allowed', type: 'semantic' },
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );

    const adapter = new SupermemoryAdapter({ apiKey: 'sm_test_key_xyz', fetchFn: mockFetch });
    const results = await adapter.search(contextA, {
      query: 'relevant',
      limit: 8,
      types: ['semantic'],
      sourceId: 'src_allowed',
      minConfidence: 0.8,
    });

    expect(results).toHaveLength(1);
    expect(results[0]!.memory.id).toBe('allowed_high');
    expect(results[0]!.memory.sourceId).toBe('src_allowed');
    expect(results[0]!.score).toBe(0.91);
    expect(results[0]!.memory.confidence).toBe(0.91);
  });

  it('Supermemory profile outages propagate and mark MemoryService degraded', async () => {
    const adapter = new SupermemoryAdapter({
      apiKey: 'sm_test_key_xyz',
      fetchFn: async () => new Response('provider unavailable', { status: 503 }),
    });
    const service = new MemoryService(adapter);

    await expect(service.profile(contextA)).rejects.toThrow('Supermemory profile failed (503)');
    expect(service.isInDegradedMode).toBe(true);
  });


  it('does not fabricate confidence when Supermemory omits confidence on writes', async () => {
    const adapter = new SupermemoryAdapter({
      apiKey: 'sm_test_key_xyz',
      fetchFn: async () =>
        new Response(
          JSON.stringify({ id: 'doc_without_confidence' }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
    });

    const created = await adapter.remember(contextA, { content: 'A saved memory.' });
    expect(created.confidence).toBe(0);

    const updated = await adapter.update(contextA, 'doc_without_confidence', {
      content: 'Updated saved memory.',
    });
    expect(updated.confidence).toBe(0);
  });

});
