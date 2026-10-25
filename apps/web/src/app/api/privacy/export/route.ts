import { resolveTenantContext } from '@/lib/auth';
import { getJournalRepository } from '@/lib/db';
import { apiErrorResponse } from '@/lib/api-error';
import {
  buildJournalExportData,
  collectAllJournalEntries,
  createPrivacyExportLimitResponse,
  PrivacyExportLimitError,
} from '@/lib/privacy-capabilities';

const EXPORT_PAGE_SIZE = 25;

export async function GET(request: Request) {
  try {
    const tenantCtx = await resolveTenantContext(request, { requiredRole: 'owner' });
    const repo = getJournalRepository();
    const exportStartedAt = new Date().toISOString();
    const entries = await collectAllJournalEntries(repo, tenantCtx, EXPORT_PAGE_SIZE, {
      createdBefore: exportStartedAt,
    });
    const exportData = buildJournalExportData(
      tenantCtx,
      entries,
      new Date(),
      exportStartedAt,
    );

    return new Response(JSON.stringify(exportData), {
      status: 200,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Content-Disposition': `attachment; filename="debo-journal-export-${Date.now()}.json"`,
        'Cache-Control': 'no-store',
        Pragma: 'no-cache',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  } catch (error) {
    if (error instanceof PrivacyExportLimitError) {
      return createPrivacyExportLimitResponse(error);
    }

    const response = apiErrorResponse(error, 'Privacy export failed');
    const headers = new Headers(response.headers);
    headers.set('Cache-Control', 'no-store');
    headers.set('Pragma', 'no-cache');
    headers.set('X-Content-Type-Options', 'nosniff');
    return new Response(response.body, {
      status: response.status,
      statusText: response.statusText,
      headers,
    });
  }
}
