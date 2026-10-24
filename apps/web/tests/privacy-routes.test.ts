import { describe, expect, it, mock } from 'bun:test';

const resolveTenantContext = mock(
  async (_request: Request, _options: { requiredRole: 'owner' }) => ({
    workspaceId: 'ws_privacy_test',
    userId: 'usr_privacy_test',
    role: 'owner' as const,
  }),
);
const getJournalRepository = mock(() => {
  throw new Error('Privacy routes must not partially export or delete journal entries');
});

mock.module('@/lib/auth', () => ({ resolveTenantContext }));
mock.module('@/lib/db', () => ({ getJournalRepository }));

const { GET: exportWorkspace } = await import('../src/app/api/privacy/export/route');
const { POST: purgeWorkspace } = await import('../src/app/api/privacy/purge/route');

describe('privacy export and purge fail-closed behavior', () => {
  it('requires an authenticated workspace owner and refuses an incomplete export', async () => {
    const request = new Request('http://localhost:3000/api/privacy/export');

    const response = await exportWorkspace(request);
    const body = await response.json();

    expect(resolveTenantContext).toHaveBeenCalledWith(request, { requiredRole: 'owner' });
    expect(response.status).toBe(501);
    expect(body.code).toBe('NOT_IMPLEMENTED');
    expect(body.error).toContain('No export was generated');
    expect(getJournalRepository).not.toHaveBeenCalled();
  });

  it('requires an authenticated workspace owner and does not perform a partial purge', async () => {
    const request = new Request('http://localhost:3000/api/privacy/purge', { method: 'POST' });

    const response = await purgeWorkspace(request);
    const body = await response.json();

    expect(resolveTenantContext).toHaveBeenCalledWith(request, { requiredRole: 'owner' });
    expect(response.status).toBe(501);
    expect(body.code).toBe('NOT_IMPLEMENTED');
    expect(body.error).toContain('No data was deleted');
    expect(getJournalRepository).not.toHaveBeenCalled();
  });
});
