import { resolveTenantContext } from '@/lib/auth';
import { apiErrorResponse } from '@/lib/api-error';
import { createPrivacyPurgeUnavailableResponse } from '@/lib/privacy-capabilities';

export async function POST(request: Request) {
  try {
    // Keep the endpoint owner-only even while the complete operation is unavailable.
    await resolveTenantContext(request, { requiredRole: 'owner' });
    return createPrivacyPurgeUnavailableResponse();
  } catch (error) {
    return apiErrorResponse(error, 'Privacy purge failed');
  }
}
