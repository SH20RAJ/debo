import { describe, expect, it, mock } from 'bun:test';
import { createApprovalPayload, signApprovalToken } from '@debo/agent';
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

let memorySearchError: Error | null = null;
let memorySearchResults: any[] = [];

mock.module('@/lib/memory', () => ({
  getMemoryService: () => ({
    search: async () => {
      if (memorySearchError) throw memorySearchError;
      return memorySearchResults;
    },
  }),
}));

// Import route handler after mocking
const { POST } = await import('../src/app/api/agent/ui-actions/route');

const TEST_APPROVAL_SECRET = 'debo_test_approval_secret_with_more_than_32_chars';

async function withApprovalSecret<T>(secret: string | undefined, run: () => Promise<T>): Promise<T> {
  const previous = process.env.DEBO_APPROVAL_SECRET;
  if (secret === undefined) {
    delete process.env.DEBO_APPROVAL_SECRET;
  } else {
    process.env.DEBO_APPROVAL_SECRET = secret;
  }

  try {
    return await run();
  } finally {
    if (previous === undefined) {
      delete process.env.DEBO_APPROVAL_SECRET;
    } else {
      process.env.DEBO_APPROVAL_SECRET = previous;
    }
  }
}

function makeDestructiveEvent(options?: { userId?: string; approvalToken?: string }) {
  const payload = { target: 'all_memories' };
  const actionId = 'act_purge_workspace';
  const approvalToken =
    options?.approvalToken ??
    signApprovalToken(
      createApprovalPayload({
        approvalId: actionId,
        workspaceId: 'ws_test_123',
        userId: options?.userId ?? 'usr_test_456',
        toolName: 'purge_workspace',
        riskTier: 'destructive',
        parameters: payload,
      }),
      TEST_APPROVAL_SECRET,
    );

  return createUIActionEvent({
    actionId,
    name: 'purge_workspace',
    payload,
    isDestructive: true,
    approvalToken,
  });
}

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

  it('returns pending_approval state for destructive actions without an approval token', async () => {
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
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.status).toBe('pending_approval');
    expect(data.requiresApproval).toBe(true);
    expect(data.message).toContain('explicit human confirmation approval token');
  });

  it('rejects a forged token even when it has the expected approval prefix', async () => {
    await withApprovalSecret(TEST_APPROVAL_SECRET, async () => {
      const destructiveEvent = makeDestructiveEvent({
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
      expect(res.status).toBe(403);
      const data = await res.json();
      expect(data.code).toBe('INVALID_APPROVAL_TOKEN');
    });
  });

  it('rejects an approval token signed for another user in the same workspace', async () => {
    await withApprovalSecret(TEST_APPROVAL_SECRET, async () => {
      const req = new Request('http://localhost:3000/api/agent/ui-actions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer test_key',
        },
        body: JSON.stringify(makeDestructiveEvent({ userId: 'usr_other_user' })),
      });

      const res = await POST(req);
      expect(res.status).toBe(403);
      const data = await res.json();
      expect(data.code).toBe('INVALID_APPROVAL_TOKEN');
    });
  });

  it('fails closed when a signed token is supplied but no approval secret is configured', async () => {
    await withApprovalSecret(undefined, async () => {
      const req = new Request('http://localhost:3000/api/agent/ui-actions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer test_key',
        },
        body: JSON.stringify(makeDestructiveEvent()),
      });

      const res = await POST(req);
      expect(res.status).toBe(503);
      const data = await res.json();
      expect(data.code).toBe('APPROVAL_NOT_CONFIGURED');
    });
  });

  it('does not report success for a signed destructive action without a server-side executor', async () => {
    await withApprovalSecret(TEST_APPROVAL_SECRET, async () => {
      const req = new Request('http://localhost:3000/api/agent/ui-actions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer test_key',
        },
        body: JSON.stringify(makeDestructiveEvent()),
      });

      const res = await POST(req);
      expect(res.status).toBe(501);
      const data = await res.json();
      expect(data.success).toBe(false);
      expect(data.status).toBe('not_implemented');
      expect(data.code).toBe('ACTION_NOT_IMPLEMENTED');
      expect(data.error).toContain('No action was executed');
    });
  });

  it('returns 503 instead of treating a memory provider outage as zero results', async () => {
    memorySearchError = new Error('provider unavailable');
    try {
      const event = createUIActionEvent({
        actionId: 'filter_outage',
        name: 'filter_memories',
        payload: { query: 'should return unavailable' },
      });
      const req = new Request('http://localhost:3000/api/agent/ui-actions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer test_key',
        },
        body: JSON.stringify(event),
      });

      const res = await POST(req);
      expect(res.status).toBe(503);
      const data = await res.json();
      expect(data.success).toBe(false);
      expect(data.code).toBe('MEMORY_PROVIDER_UNAVAILABLE');
    } finally {
      memorySearchError = null;
    }
  });

  it('executes safe action handlers (inspect_citation, timeline_navigate, filter_memories)', async () => {
    // 1. inspect_citation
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
    expect(citationData.success).toBe(false);
    expect(citationData.code).toBe('CITATION_VERIFICATION_NOT_IMPLEMENTED');

    // 2. timeline_navigate
    const timelineEvent = createUIActionEvent({
      actionId: 'ev_beta',
      name: 'timeline_navigate',
      payload: { eventId: 'ev_beta', date: '2026-10-15', title: 'Beta Release' },
    });

    const reqTimeline = new Request('http://localhost:3000/api/agent/ui-actions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer test_key',
      },
      body: JSON.stringify(timelineEvent),
    });

    const resTimeline = await POST(reqTimeline);
    expect(resTimeline.status).toBe(200);
    const timelineData = await resTimeline.json();
    expect(timelineData.success).toBe(true);
    expect(timelineData.data.focused).toBe(true);

    // 3. filter_memories
    const filterEvent = createUIActionEvent({
      actionId: 'filter_1',
      name: 'filter_memories',
      payload: { query: 'encryption' },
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
    expect(filterData.data.query).toBe('encryption');
  });
});
