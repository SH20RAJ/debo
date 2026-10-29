import { NextResponse } from 'next/server';
import { getAuthMiddleware, getWorkspaceService, hasBrowserSessionCredential } from '@/lib/auth';
import { rejectCrossOriginSessionMutation } from '@/lib/csrf';
import { readBoundedJsonBody } from '@/lib/bounded-json';

const MAX_WORKSPACE_BODY_BYTES = 16 * 1024;

export async function POST(request: Request) {
  try {
    const csrfResponse = rejectCrossOriginSessionMutation(request);
    if (csrfResponse) return csrfResponse;

    if (!hasBrowserSessionCredential(request)) {
      return NextResponse.json(
        { error: 'Interactive browser session required' },
        { status: 401 },
      );
    }

    const service = getWorkspaceService();
    const authMiddleware = getAuthMiddleware();

    if (!service || !authMiddleware) {
      return NextResponse.json({ error: 'Workspace service unavailable' }, { status: 503 });
    }

    // Authenticate the session independently from tenant resolution so a user
    // can explicitly select a workspace when the session has no active one.
    const session = await authMiddleware.resolveSessionIdentity(request);
    const parsedBody = await readBoundedJsonBody(request, MAX_WORKSPACE_BODY_BYTES, 'Workspace switch');
    if (!parsedBody.ok) {
      return NextResponse.json(
        { error: parsedBody.error, code: parsedBody.code },
        { status: parsedBody.status },
      );
    }
    const bodyRecord =
      parsedBody.value !== null && typeof parsedBody.value === 'object' && !Array.isArray(parsedBody.value)
        ? parsedBody.value as Record<string, unknown>
        : undefined;
    const rawTargetWorkspaceId = bodyRecord?.['targetWorkspaceId'];
    const targetWorkspaceId = typeof rawTargetWorkspaceId === 'string' ? rawTargetWorkspaceId.trim() : '';

    if (!targetWorkspaceId) {
      return NextResponse.json({ error: 'targetWorkspaceId is required' }, { status: 400 });
    }

    const updated = await service.switchActiveWorkspace(
      session.sessionId,
      session.userId,
      targetWorkspaceId,
    );
    return NextResponse.json({ success: true, context: updated });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to switch workspace';
    const isAuth =
      error instanceof Error &&
      (error.message.includes('Unauthorized') || error.message.includes('Authentication'));
    const isForbidden =
      error instanceof Error && (error.message.includes('Forbidden') || error.message.includes('not a member'));
    const status =
      (error as any)?.statusCode ||
      (error as any)?.status ||
      (isForbidden ? 403 : isAuth ? 401 : 400);
    return NextResponse.json({ error: message }, { status });
  }
}
