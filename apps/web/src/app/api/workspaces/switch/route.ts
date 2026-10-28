import { NextResponse } from 'next/server';
import { getAuthMiddleware, getWorkspaceService } from '@/lib/auth';
import { rejectCrossOriginSessionMutation } from '@/lib/csrf';

export async function POST(request: Request) {
  try {
    const csrfResponse = rejectCrossOriginSessionMutation(request);
    if (csrfResponse) return csrfResponse;

    const service = getWorkspaceService();
    const authMiddleware = getAuthMiddleware();

    if (!service || !authMiddleware) {
      return NextResponse.json({ error: 'Workspace service unavailable' }, { status: 503 });
    }

    // Authenticate the session independently from tenant resolution so a user
    // can explicitly select a workspace when the session has no active one.
    const session = await authMiddleware.resolveSessionIdentity(request);
    const body = await request.json();
    const targetWorkspaceId =
      body && typeof body === 'object' && !Array.isArray(body) &&
      typeof body.targetWorkspaceId === 'string'
        ? body.targetWorkspaceId.trim()
        : '';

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
