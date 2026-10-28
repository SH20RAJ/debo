import { NextResponse } from 'next/server';
import {
  getOAuthConsentService,
  resolveBrowserSessionTenantContext,
} from '@/lib/auth';
import { rejectCrossOriginSessionMutation } from '@/lib/csrf';

const PRIVATE_HEADERS: Record<string, string> = {
  'Cache-Control': 'no-store',
  Pragma: 'no-cache',
  'X-Content-Type-Options': 'nosniff',
};

function privateJson(body: unknown, status = 200): NextResponse {
  return NextResponse.json(body, { status, headers: PRIVATE_HEADERS });
}

function getConsentServiceSafely() {
  try {
    return getOAuthConsentService();
  } catch {
    return null;
  }
}

/**
 * Revoke the current user's OAuth grant in the active workspace.
 * Only an interactive browser session is accepted; API keys and OAuth tokens
 * cannot revoke grants or choose the identity being revoked.
 */
export async function DELETE(request: Request) {
  const csrfResponse = rejectCrossOriginSessionMutation(request);
  if (csrfResponse) return csrfResponse;

  let tenantCtx;
  try {
    tenantCtx = await resolveBrowserSessionTenantContext(request);
  } catch {
    return privateJson({ error: 'Interactive browser session required' }, 401);
  }

  const clientIds = new URL(request.url).searchParams.getAll('clientId');
  const clientId = clientIds[0];
  if (clientIds.length !== 1 || !clientId || !/^client_[A-Za-z0-9_-]{1,128}$/.test(clientId)) {
    return privateJson({ error: 'Exactly one valid clientId is required' }, 400);
  }

  const consentService = getConsentServiceSafely();
  if (!consentService) {
    return privateJson({ error: 'OAuth consent service unavailable' }, 503);
  }

  try {
    await consentService.revokeConsent(tenantCtx.userId, clientId, tenantCtx.workspaceId);
    return privateJson({ success: true });
  } catch {
    return privateJson({ error: 'OAuth consent revocation unavailable' }, 503);
  }
}
