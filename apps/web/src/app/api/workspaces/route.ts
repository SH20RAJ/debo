import { NextResponse } from 'next/server';
import { getWorkspaceService, resolveTenantContext, resolveVerifiedBrowserSessionIdentity } from '@/lib/auth';
import { DeboError } from '@debo/types';
import { rejectCrossOriginSessionMutation } from '@/lib/csrf';
import { readBoundedJsonBody } from '@/lib/bounded-json';

const MAX_WORKSPACE_BODY_BYTES = 16 * 1024;

const WORKSPACE_DISCOVERY_HEADERS = {
  'Cache-Control': 'no-store',
  Pragma: 'no-cache',
  'X-Content-Type-Options': 'nosniff',
};

function workspaceDiscoveryErrorResponse(error: unknown): NextResponse {
  const candidate =
    error !== null && typeof error === 'object'
      ? (error as { statusCode?: unknown; status?: unknown }).statusCode ??
        (error as { status?: unknown }).status
      : undefined;
  const status =
    typeof candidate === 'number' && [401, 403, 409, 503].includes(candidate)
      ? candidate
      : 500;
  const message =
    status === 401
      ? 'Authentication required'
      : status === 403
        ? 'Workspace access denied'
        : status === 409
          ? 'Workspace membership is ambiguous'
          : status === 503
            ? 'Workspace service unavailable'
            : 'Unable to load workspaces';
  return NextResponse.json({ error: message }, { status, headers: WORKSPACE_DISCOVERY_HEADERS });
}

export async function GET(request: Request) {
  try {
    // Workspace discovery is session-scoped, not tenant-scoped. Do not require
    // or mutate active_workspace_id; users must be able to recover from stale
    // and ambiguous active workspace selections.
    const identity = await resolveVerifiedBrowserSessionIdentity(request);
    const service = getWorkspaceService();

    if (!service) {
      return NextResponse.json(
        { error: 'Workspace service unavailable' },
        { status: 503, headers: WORKSPACE_DISCOVERY_HEADERS },
      );
    }

    let workspaces;
    try {
      workspaces = await service.getUserWorkspaces(identity.userId);
    } catch (error) {
      if (
        error !== null &&
        typeof error === 'object' &&
        typeof (error as { statusCode?: unknown }).statusCode === 'number'
      ) {
        throw error;
      }
      throw new DeboError({
        code: 'DEGRADED_MODE',
        message: 'Workspace service is unavailable',
        statusCode: 503,
      });
    }

    return NextResponse.json({ workspaces }, { headers: WORKSPACE_DISCOVERY_HEADERS });
  } catch (error) {
    return workspaceDiscoveryErrorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    const csrfResponse = rejectCrossOriginSessionMutation(request);
    if (csrfResponse) return csrfResponse;
    const tenantCtx = await resolveTenantContext(request);
    const service = getWorkspaceService();

    if (!service) {
      return NextResponse.json({ error: 'Workspace service unavailable' }, { status: 503 });
    }

    const parsedBody = await readBoundedJsonBody(request, MAX_WORKSPACE_BODY_BYTES, 'Workspace creation');
    if (!parsedBody.ok) {
      return NextResponse.json(
        { error: parsedBody.error, code: parsedBody.code },
        { status: parsedBody.status },
      );
    }
    if (parsedBody.value === null || typeof parsedBody.value !== 'object' || Array.isArray(parsedBody.value)) {
      return NextResponse.json({ error: 'A JSON object is required.', code: 'INVALID_JSON_BODY' }, { status: 400 });
    }
    const nameValue = (parsedBody.value as Record<string, unknown>).name;
    if (nameValue !== undefined && typeof nameValue !== 'string') {
      return NextResponse.json({ error: 'Workspace name must be a string.', code: 'INVALID_WORKSPACE_NAME' }, { status: 400 });
    }
    const name = typeof nameValue === 'string' ? nameValue : 'New Workspace';
    // Client cannot override plan; defaults strictly to free
    const plan = 'free';

    const created = await service.createWorkspace(tenantCtx.userId, name, plan);
    return NextResponse.json(created, { status: 201 });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to create workspace';
    const isAuth = error instanceof Error && (error.message.includes('Unauthorized') || error.message.includes('Authentication'));
    const isForbidden = error instanceof Error && error.message.includes('Forbidden');
    const status = (error as any).status || (isForbidden ? 403 : isAuth ? 401 : 400);
    return NextResponse.json({ error: message }, { status });
  }
}
