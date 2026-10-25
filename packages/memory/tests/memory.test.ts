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

  it('rejects malformed successful Supermemory search responses instead of returning false empty results', async () => {
    const invalidBodies = [
      'not-json',
      JSON.stringify({ unexpected: [] }),
      JSON.stringify({ results: [{ id: 'doc_missing_content' }] }),
      JSON.stringify({ results: [{ id: 'doc_bad_score', content: 'A valid memory', similarity: 1.5 }] }),
    ];
    for (const body of invalidBodies) {
      const adapter = new SupermemoryAdapter({
        apiKey: 'sm_test_key',
        fetchFn: async () => new Response(body, {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      });
      await expect(adapter.search(contextA, { query: 'memory' })).rejects.toThrow();
    }
  });

  it('does not fabricate a persisted memory ID when a successful provider write omits it', async () => {
    const adapter = new SupermemoryAdapter({
      apiKey: 'sm_test_key',
      fetchFn: async () => new Response(JSON.stringify({ status: 'success' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    });
    await expect(adapter.remember(contextA, { content: 'A write with no canonical ID' }))
      .rejects.toThrow(/remember.id/);
  });

  it('surfaces profile provider failures without leaking response bodies', async () => {
    const adapter = new SupermemoryAdapter({
      apiKey: 'sm_test_key',
      fetchFn: async () => new Response('sensitive provider detail', { status: 503 }),
    });
    let message = '';
    try { await adapter.profile(contextA); }
    catch (error) { message = error instanceof Error ? error.message : String(error); }
    expect(message).toBe('Supermemory profile failed (503).');
    expect(message).not.toContain('sensitive provider detail');
  });

  it('rejects non-HTTPS Supermemory origins before sending authorization credentials', () => {
    expect(() => new SupermemoryAdapter({
      apiKey: 'sm_test_key',
      baseUrl: 'http://attacker.example',
      fetchFn: async () => new Response(''),
    })).toThrow(/HTTPS origin/);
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
  it('bounds Supermemory response bodies by actual bytes even when Content-Length is absent or inaccurate', async () => {
    const maxBytes = 2 * 1024 * 1024;
    const declaredOversize = new SupermemoryAdapter({
      apiKey: 'sm_test_key',
      fetchFn: async () => new Response('{}', {
        status: 200,
        headers: { 'content-length': String(maxBytes + 1) },
      }),
    });
    await expect(declaredOversize.search(contextA, { query: 'memory' }))
      .rejects.toThrow(/response exceeded the 2097152-byte limit/);

    const oversizedChunk = new TextEncoder().encode('x'.repeat(maxBytes + 1));
    const streamedBody = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(oversizedChunk);
        controller.close();
      },
    });
    const streamedOversize = new SupermemoryAdapter({
      apiKey: 'sm_test_key',
      fetchFn: async () => new Response(streamedBody, { status: 200 }),
    });
    await expect(streamedOversize.search(contextA, { query: 'memory' }))
      .rejects.toThrow(/response exceeded the 2097152-byte limit/);
  });

  it('rejects overlong Supermemory queries before making a provider request', async () => {
    let calls = 0;
    const adapter = new SupermemoryAdapter({
      apiKey: 'sm_test_key',
      fetchFn: async () => {
        calls += 1;
        return new Response(JSON.stringify({ results: [] }), { status: 200 });
      },
    });
    await expect(adapter.search(contextA, { query: 'q'.repeat(2049) }))
      .rejects.toThrow(/at most 2048 characters/);
    expect(calls).toBe(0);
  });

  it('rejects provider result collections that exceed the requested search limit', async () => {
    const adapter = new SupermemoryAdapter({
      apiKey: 'sm_test_key',
      fetchFn: async () => new Response(JSON.stringify({
        results: [
          { id: 'doc_1', memory: 'first result' },
          { id: 'doc_2', memory: 'second result' },
        ],
      }), { status: 200 }),
    });
    await expect(adapter.search(contextA, { query: 'memory', limit: 1 }))
      .rejects.toThrow(/more results than requested/);
  });

  it('attaches a finite timeout signal to provider requests', async () => {
    let signal: AbortSignal | undefined;
    const adapter = new SupermemoryAdapter({
      apiKey: 'sm_test_key',
      fetchFn: async (_url, init) => {
        signal = init?.signal as AbortSignal | undefined;
        return new Response(JSON.stringify({ results: [] }), { status: 200 });
      },
    });
    await adapter.search(contextA, { query: 'memory' });
    expect(signal).toBeDefined();
    expect(signal).toBeInstanceOf(AbortSignal);
    expect(signal?.aborted).toBe(false);
  });

});
