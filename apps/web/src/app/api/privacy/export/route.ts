import { resolveTenantContext } from '@/lib/auth';
import { getJournalRepository } from '@/lib/db';
import { apiErrorResponse } from '@/lib/api-error';
import { buildJournalExportData, collectAllJournalEntries } from '@/lib/privacy-capabilities';

export async function GET(request: Request) {
  try {
    const tenantCtx = await resolveTenantContext(request, { requiredRole: 'owner' });
    const repo = getJournalRepository();
    const entries = await collectAllJournalEntries(repo, tenantCtx);
    const exportData = buildJournalExportData(tenantCtx, entries);

    return new Response(JSON.stringify(exportData, null, 2), {
      status: 200,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Content-Disposition': `attachment; filename="debo-journal-export-${Date.now()}.json"`,
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  } catch (error) {
    return apiErrorResponse(error, 'Privacy export failed');
  }
}
