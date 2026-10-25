import { describe, expect, it, mock } from 'bun:test';
import { DeboError } from '@debo/types';
import { createUIActionEvent } from '@debo/ui';

mock.module('@/lib/auth', () => ({
  resolveTenantContext: async (req: Request) => {
    const authHeader = req.headers.get('authorization');
    const cookie = req.headers.get('cookie') || '';
    if (!authHeader && !cookie.includes('better-auth.session_token')) {
      throw new DeboError({
        code: 'UNAUTHENTICATED',
        message: 'Authentication required: provide a valid API key or session',
        statusCode: 401,
      });
    }

    if (req.headers.get('X-Force-Forbidden') === 'true') {
      throw new DeboError({
        code: 'FORBIDDEN',
        message: 'Forbidden: Unauthorized tenant access',
        statusCode: 403,
      });
    }

    return {
      workspaceId: 'ws_test_123',
      userId: 'usr_test_456',
      role: 'member' as const,
    };
  },
}));

// Import route handler after mocking
const { POST } = await import('../src/app/api/agent/ui-actions/route');

describe('POST /api/agent/ui-actions', () => {
  it('returns 401 for unauthenticated requests with no session or API key', async () => {
    const req = new Request('http://localhost:3000/api/agent/ui-actions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        actionId: 'act_123',
        name: 'filter_memories',
        payload: { query: 'test' },
      }),
    });

    const res = await POST(req);
    expect(res.status).toBe(401);
    const body = await res.json();
    expect(body.error).toContain('Authentication required');
  });

  it('returns 403 for unauthorized tenants', async () => {
    const req = new Request('http://localhost:3000/api/agent/ui-actions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer test_token',
        'X-Force-Forbidden': 'true',
      },
      body: JSON.stringify({
        actionId: 'act_123',
        name: 'filter_memories',
        payload: { query: 'test' },
      }),
    });

    const res = await POST(req);
    expect(res.status).toBe(403);
    const body = await res.json();
    expect(body.error).toContain('Forbidden');
  });

  it('validates action payload schema and rejects invalid payloads with 400', async () => {
    const badReq = new Request('http://localhost:3000/api/agent/ui-actions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer test_key',
      },
      body: JSON.stringify({
        actionId: 'bad/id/with/invalid/chars',
        name: 'some_action',
      }),
    });

    const res = await POST(badReq);
    expect(res.status).toBe(400);
    const data = await res.json();
    expect(data.error).toContain('Validation failed');
  });

  it('fails closed for destructive actions without an authorized server-side executor', async () => {
    const destructiveEvent = createUIActionEvent({
      actionId: 'act_purge_workspace',
      name: 'purge_workspace',
      payload: { target: 'all_memories' },
      isDestructive: true,
    });

    const req = new Request('http://localhost:3000/api/agent/ui-actions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer test_key',
      },
      body: JSON.stringify(destructiveEvent),
    });

    const res = await POST(req);
    expect(res.status).toBe(501);
    const data = await res.json();
    expect(data.status).toBe('unavailable');
    expect(data.code).toBe('ACTION_EXECUTOR_NOT_IMPLEMENTED');
    expect(data.message).toContain('server-owned approval record');
  });

  it('rejects caller-supplied approval tokens from executing destructive actions', async () => {
    const destructiveEvent = createUIActionEvent({
      actionId: 'act_purge_workspace',
      name: 'purge_workspace',
      payload: { target: 'all_memories' },
      isDestructive: true,
      approvalToken: 'appr_valid_token_secret_1234567890',
    });

    const req = new Request('http://localhost:3000/api/agent/ui-actions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer test_key',
      },
      body: JSON.stringify(destructiveEvent),
    });

    const res = await POST(req);
    expect(res.status).toBe(501);
    const data = await res.json();
    expect(data.success).toBe(false);
    expect(data.status).toBe('unavailable');
  });

  it('fails closed on unregistered actions and executes registered memory search', async () => {
    // 1. inspect_citation fails closed
    const citationEvent = createUIActionEvent({
      actionId: 'chk_101',
      name: 'inspect_citation',
      payload: { chunkId: 'chk_101', quote: 'Immutable storage in R2', index: 1 },
    });

    const reqCitation = new Request('http://localhost:3000/api/agent/ui-actions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer test_key',
      },
      body: JSON.stringify(citationEvent),
    });

    const resCitation = await POST(reqCitation);
    expect(resCitation.status).toBe(501);
    const citationData = await resCitation.json();
    expect(citationData.status).toBe('unavailable');

    // 2. filter_memories with query succeeds
    const filterEvent = createUIActionEvent({
      actionId: 'act_filter',
      name: 'filter_memories',
      payload: { query: 'test query', limit: 5 },
    });

    const reqFilter = new Request('http://localhost:3000/api/agent/ui-actions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer test_key',
      },
      body: JSON.stringify(filterEvent),
    });

    const resFilter = await POST(reqFilter);
    expect(resFilter.status).toBe(200);
    const filterData = await resFilter.json();
    expect(filterData.success).toBe(true);
    expect(filterData.status).toBe('completed');
  });
});
