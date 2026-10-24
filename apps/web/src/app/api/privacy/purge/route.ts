import { resolveTenantContext } from '@/lib/auth';
import { apiErrorResponse } from '@/lib/api-error';
import { NextResponse } from 'next/server';

/**
 * Workspace erasure spans PostgreSQL, R2, Supermemory, and connected-provider
 * state. Until that workflow is durable, idempotent, and verified end-to-end,
 * deleting only journal entries must not be reported as a successful purge.
 */
export async function POST(request: Request) {
  try {
    await resolveTenantContext(request, { requiredRole: 'owner' });

    return NextResponse.json(
      {
        error: 'Complete workspace purge is not implemented. No data was deleted.',
        code: 'NOT_IMPLEMENTED',
      },
      { status: 501 },
    );
  } catch (error) {
    return apiErrorResponse(error, 'Privacy purge failed');
  }
}
