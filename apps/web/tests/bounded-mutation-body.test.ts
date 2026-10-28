import { readFile } from 'node:fs/promises';
import { describe, expect, it } from 'bun:test';
import { readBoundedJsonBody } from '../src/lib/bounded-json';

const mutationRoutes = [
  {
    path: '../src/app/api/workspaces/route.ts',
    handler: 'POST',
    limit: 'MAX_WORKSPACE_BODY_BYTES',
    authorization: 'resolveTenantContext(request)',
    mutation: 'createWorkspace(',
  },
  {
    path: '../src/app/api/workspaces/switch/route.ts',
    handler: 'POST',
    limit: 'MAX_WORKSPACE_BODY_BYTES',
    authorization: 'resolveSessionIdentity(request)',
    mutation: 'switchActiveWorkspace(',
  },
  {
    path: '../src/app/api/journal/route.ts',
    handler: 'POST',
    limit: 'MAX_JOURNAL_BODY_BYTES',
    authorization: "assertCan(tenantCtx, 'write')",
    mutation: 'createEntry(',
  },
  {
    path: '../src/app/api/journal/[id]/route.ts',
    handler: 'PUT',
    limit: 'MAX_JOURNAL_BODY_BYTES',
    authorization: "assertCan(tenantCtx, 'write')",
    mutation: 'updateEntry(',
  },
] as const;

describe('bounded JSON mutation bodies', () => {
  it('rejects actual streamed bytes over the limit when Content-Length is absent', async () => {
    const request = new Request('https://web.debo.life/api/test', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ payload: 'x'.repeat(256) }),
    });
    const result = await readBoundedJsonBody(request, 64, 'Test request');

    expect(result).toMatchObject({ ok: false, status: 413, code: 'PAYLOAD_TOO_LARGE' });
  });

  it('rejects a declared body length above the limit before parsing', async () => {
    const request = new Request('https://web.debo.life/api/test', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'content-length': '128' },
      body: '{}',
    });
    const result = await readBoundedJsonBody(request, 64, 'Test request');

    expect(result).toMatchObject({ ok: false, status: 413, code: 'PAYLOAD_TOO_LARGE' });
  });

  it('rejects malformed JSON with a client error', async () => {
    const request = new Request('https://web.debo.life/api/test', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{',
    });
    const result = await readBoundedJsonBody(request, 64, 'Test request');

    expect(result).toMatchObject({ ok: false, status: 400, code: 'INVALID_JSON_BODY' });
  });

  it('accepts valid JSON exactly at the byte limit', async () => {
    const body = '{"a":1}';
    const result = await readBoundedJsonBody(
      new Request('https://web.debo.life/api/test', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body,
      }),
      new TextEncoder().encode(body).byteLength,
    );

    expect(result).toEqual({ ok: true, value: { a: 1 } });
  });

  it('rejects malformed Content-Length values', async () => {
    const request = new Request('https://web.debo.life/api/test', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'content-length': '12x' },
      body: '{}',
    });
    const result = await readBoundedJsonBody(request, 64);

    expect(result).toMatchObject({ ok: false, status: 400, code: 'INVALID_JSON_BODY' });
  });

  it('rejects invalid UTF-8 before JSON parsing', async () => {
    const request = new Request('https://web.debo.life/api/test', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: new Uint8Array([0xff]),
    });
    const result = await readBoundedJsonBody(request, 64);

    expect(result).toMatchObject({ ok: false, status: 400, code: 'INVALID_JSON_BODY' });
  });

  it('rejects a missing request body', async () => {
    const request = new Request('https://web.debo.life/api/test', { method: 'POST' });
    const result = await readBoundedJsonBody(request, 64);

    expect(result).toMatchObject({ ok: false, status: 400, code: 'INVALID_JSON_BODY' });
  });

  for (const route of mutationRoutes) {
    it(`bounds ${route.handler} ${route.path} before mutation dispatch`, async () => {
      const source = await readFile(new URL(route.path, import.meta.url), 'utf8');
      const start = source.indexOf(`export async function ${route.handler}`);
      expect(start).toBeGreaterThanOrEqual(0);
      const next = source.indexOf('\nexport async function ', start + 1);
      const handler = source.slice(start, next === -1 ? undefined : next);
      const parserIndex = handler.indexOf(`readBoundedJsonBody(request, ${route.limit}`);

      expect(parserIndex).toBeGreaterThanOrEqual(0);
      expect(handler).not.toContain('request.json()');
      expect(handler.indexOf(route.authorization)).toBeGreaterThanOrEqual(0);
      expect(handler.indexOf(route.authorization)).toBeLessThan(parserIndex);
      expect(parserIndex).toBeLessThan(handler.indexOf(route.mutation));
    });
  }
});
