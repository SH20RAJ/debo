import { describe, expect, it } from 'bun:test';
import { DegradedMemoryProvider, MemoryService } from '@debo/memory';
import { createDeboEvent } from '@debo/workflows';
import { DeboWorker, MAX_WORKER_EVENT_BODY_BYTES } from '../src/worker';

const TEST_SECRET = 'worker-test-secret-0123456789abcdef';

function createWorker(memoryService?: MemoryService, internalAuthSecret: string | null = TEST_SECRET) {
  return new DeboWorker(memoryService, { runtimeEnvironment: 'test', internalAuthSecret });
}

function authHeaders() {
  return { 'Content-Type': 'application/json', Authorization: `Bearer ${TEST_SECRET}` };
}

describe('DeboWorker service', () => {
  it('responds to /health endpoint with healthy status', async () => {
    const worker = createWorker();
    const req = new Request('http://localhost:8787/health');
    const res = await worker.fetchHandler(req);

    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.status).toBe('healthy');
    expect(body.service).toBe('debo-worker');
  });

  it('handles source.created event and indexes direct content into memory', async () => {
    const memoryService = new MemoryService(new DegradedMemoryProvider());
    const worker = createWorker(memoryService);

    const event = createDeboEvent({
      name: 'source.created',
      workspaceId: 'ws_worker_test',
      userId: 'usr_alice',
      payload: {
        sourceId: 'src_journal_01',
        storageKey: 'ws_worker_test/src_journal_01/note.md',
        mimeType: 'text/markdown',
        byteSize: 256,
        initialContent: 'Today I designed the Debo distributed memory architecture.',
      },
    });

    const req = new Request('http://localhost:8787/events', {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify(event),
    });

    const res = await worker.fetchHandler(req);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.status).toBe('ok');
    expect(body.result.status).toBe('INDEXED');
    expect(body.result.indexedMemoryIds.length).toBe(1);

    // Verify memory is searchable in the tenant workspace
    const search = await memoryService.search(
      { workspaceId: 'ws_worker_test', userId: 'usr_alice', role: 'member' },
      { query: 'distributed memory' },
    );
    expect(search.length).toBe(1);
    expect(search[0]?.memory.content).toContain('Debo distributed memory');

    // Verify tenant isolation: not found in different workspace
    const crossSearch = await memoryService.search(
      { workspaceId: 'ws_other_tenant', userId: 'usr_alice', role: 'member' },
      { query: 'distributed memory' },
    );
    expect(crossSearch.length).toBe(0);
  });

  it('handles document.processed event and splits chunks', async () => {
    const memoryService = new MemoryService(new DegradedMemoryProvider());
    const worker = createWorker(memoryService);

    const event = createDeboEvent({
      name: 'document.processed',
      workspaceId: 'ws_doc_test',
      userId: 'usr_bob',
      payload: {
        documentId: 'doc_annual_report',
        sourceId: 'src_annual_report',
        storageKey: 'ws_doc_test/docs/report.pdf',
        extractedMarkdown:
          'Paragraph 1: Revenue grew by 40%.\n\nParagraph 2: Operating costs declined.',
      },
    });

    const req = new Request('http://localhost:8787/events', {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify(event),
    });

    const res = await worker.fetchHandler(req);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.result.chunksIndexed).toBe(2);
    expect(body.result.memoryIds.length).toBe(2);
  });

  it('handles idempotent re-dispatch gracefully without duplicating work', async () => {
    const worker = createWorker();

    const event = createDeboEvent({
      name: 'connector.sync.requested',
      workspaceId: 'ws_sync',
      idempotencyKey: 'fixed_sync_key_999',
      payload: {
        connectionId: 'conn_github_1',
        provider: 'github',
      },
    });

    const req1 = new Request('http://localhost:8787/events', {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify(event),
    });
    const res1 = await worker.fetchHandler(req1);
    expect(res1.status).toBe(200);
    const body1 = await res1.json();

    const req2 = new Request('http://localhost:8787/events', {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify(event),
    });
    const res2 = await worker.fetchHandler(req2);
    expect(res2.status).toBe(200);
    const body2 = await res2.json();

    expect(body1.result).toEqual(body2.result);
  });

  it('requires internal bearer authentication before processing events and run records', async () => {
    const worker = createWorker();
    const event = createDeboEvent({
      name: 'connector.sync.requested',
      workspaceId: 'ws_auth',
      payload: { connectionId: 'conn_1', provider: 'github' },
    });

    const unauthenticated = await worker.fetchHandler(new Request('http://localhost:8787/events', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(event),
    }));
    expect(unauthenticated.status).toBe(401);
    expect((await unauthenticated.json()).error).toBe('UNAUTHORIZED');

    const invalidToken = await worker.fetchHandler(new Request('http://localhost:8787/events', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer wrong-token' },
      body: JSON.stringify(event),
    }));
    expect(invalidToken.status).toBe(401);
  });

  it('bounds the actual streamed event body even when Content-Length is absent', async () => {
    const worker = createWorker();
    const body = new Uint8Array(MAX_WORKER_EVENT_BODY_BYTES + 1);
    const response = await worker.fetchHandler(new Request('http://localhost:8787/events', {
      method: 'POST',
      headers: authHeaders(),
      body,
    }));
    expect(response.status).toBe(413);
    expect((await response.json()).error).toBe('PAYLOAD_TOO_LARGE');
  });

  it('fails readiness and event processing closed without configured internal authentication', async () => {
    const worker = createWorker(undefined, null);
    const ready = await worker.fetchHandler(new Request('http://localhost:8787/ready'));
    expect(ready.status).toBe(503);
    expect((await ready.json()).error).toBe('INTERNAL_AUTH_NOT_CONFIGURED');

    const event = createDeboEvent({
      name: 'connector.sync.requested',
      workspaceId: 'ws_unconfigured',
      payload: { connectionId: 'conn_1', provider: 'github' },
    });
    const response = await worker.fetchHandler(new Request('http://localhost:8787/events', {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify(event),
    }));
    expect(response.status).toBe(503);
  });

  it('keeps production unavailable until a durable executor is wired', async () => {
    const worker = new DeboWorker(new MemoryService(new DegradedMemoryProvider()), {
      runtimeEnvironment: 'production',
      internalAuthSecret: TEST_SECRET,
    });

    expect(worker.executor).toBeNull();
    const health = await worker.fetchHandler(new Request('http://localhost:8787/health'));
    expect(health.status).toBe(200);

    const ready = await worker.fetchHandler(new Request('http://localhost:8787/ready'));
    expect(ready.status).toBe(503);
    expect((await ready.json()).error).toBe('DURABLE_EXECUTOR_NOT_CONFIGURED');

    const event = createDeboEvent({
      name: 'connector.sync.requested',
      workspaceId: 'ws_production',
      payload: { connectionId: 'conn_1', provider: 'github' },
    });
    const response = await worker.fetchHandler(new Request('http://localhost:8787/events', {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify(event),
    }));
    expect(response.status).toBe(503);
  });

  it('returns 400 for unknown event names', async () => {
    const worker = createWorker();

    const event = createDeboEvent({
      name: 'unknown.bogus.event',
      workspaceId: 'ws_sync',
      payload: {},
    });

    const req = new Request('http://localhost:8787/events', {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify(event),
    });

    const res = await worker.fetchHandler(req);
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error).toBe('UNSUPPORTED_EVENT');
  });
});
