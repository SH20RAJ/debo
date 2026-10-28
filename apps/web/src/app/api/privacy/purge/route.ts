import { resolveTenantContext } from '@/lib/auth';
import { rejectCrossOriginSessionMutation } from '@/lib/csrf';
import { apiErrorResponse } from '@/lib/api-error';
import {
  createPrivacyPurgeUnavailableResponse,
  withPrivacyResponseHeaders,
} from '@/lib/privacy-capabilities';

export async function POST(request: Request) {
  const csrfResponse = rejectCrossOriginSessionMutation(request);
  if (csrfResponse) return csrfResponse;

  try {
    // Keep the endpoint owner-only even while the complete operation is unavailable.
    await resolveTenantContext(request, { requiredRole: 'owner' });
    return withPrivacyResponseHeaders(createPrivacyPurgeUnavailableResponse());
  } catch (error) {
    return withPrivacyResponseHeaders(apiErrorResponse(error, 'Privacy purge failed'));
  }
}
