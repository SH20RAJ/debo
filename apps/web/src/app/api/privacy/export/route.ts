import { resolveTenantContext } from '@/lib/auth';
import { apiErrorResponse } from '@/lib/api-error';
import { NextResponse } from 'next/server';

/**
 * Full workspace export is intentionally fail-closed until it includes every
 * canonical data store (PostgreSQL, R2, and derived memory/provider records).
 * Returning a journal-only JSON file under an "archive" endpoint would imply
 * completeness that the current implementation cannot guarantee.
 */
export async function GET(request: Request) {
  try {
    await resolveTenantContext(request, { requiredRole: 'owner' });

    return NextResponse.json(
      {
        error: 'Complete workspace export is not implemented. No export was generated.',
        code: 'NOT_IMPLEMENTED',
      },
      { status: 501 },
    );
  } catch (error) {
    return apiErrorResponse(error, 'Privacy export failed');
  }
}
