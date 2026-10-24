import { resolveTenantContext } from '@/lib/auth';
import { getJournalRepository } from '@/lib/db';
import { apiErrorResponse } from '@/lib/api-error';

export async function GET(request: Request) {
  try {
    const tenantCtx = await resolveTenantContext(request, { requiredRole: 'owner' });
    const repo = getJournalRepository();
    const entries = await repo.listEntries(tenantCtx);

    const exportData = {
      exportVersion: '1.0',
      exportedAt: new Date().toISOString(),
      workspaceId: tenantCtx.workspaceId,
      userId: tenantCtx.userId,
      totalEntries: entries.length,
      entries: entries.map(e => ({
        id: e.id,
        title: e.title,
        contentText: e.contentText,
        contentJson: e.contentJson,
        tags: e.tags,
        createdAt: e.createdAt,
        updatedAt: e.updatedAt,
      })),
    };

    return new Response(JSON.stringify(exportData, null, 2), {
      status: 200,
      headers: {
        'Content-Type': 'application/json',
        'Content-Disposition': `attachment; filename="debo-export-${tenantCtx.workspaceId}-${Date.now()}.json"`,
      },
    });
  } catch (error) {
    return apiErrorResponse(error, 'Privacy export failed');
  }
}
