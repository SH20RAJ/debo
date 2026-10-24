import { NextResponse } from 'next/server';
import { getWorkspaceService, resolveTenantContext } from '@/lib/auth';
import { getDb } from '@/lib/db';
import { and, eq, userSessions } from '@debo/db';

export async function POST(request: Request) {
  try {
    const tenantCtx = await resolveTenantContext(request);
    const service = getWorkspaceService();
    const db = getDb();

    if (!service || !db) {
      return NextResponse.json({ error: 'Workspace service unavailable' }, { status: 503 });
    }

    const { targetWorkspaceId } = await request.json();

    if (!targetWorkspaceId) {
      return NextResponse.json({ error: 'targetWorkspaceId is required' }, { status: 400 });
    }

    // Extract session token from cookie or Authorization header
    const cookieHeader = request.headers.get('cookie') || '';
    const authHeader = request.headers.get('Authorization') || '';
    let sessionToken = '';

    const match = cookieHeader.match(/better-auth\.session_token=([^;]+)/);
    if (match && match[1]) {
      sessionToken = decodeURIComponent(match[1]);
    } else if (authHeader.startsWith('Bearer ') && !authHeader.includes('debo_live_')) {
      sessionToken = authHeader.replace(/^Bearer\s+/i, '').trim();
    }

    if (!sessionToken) {
      return NextResponse.json(
        { error: 'Workspace switching is only supported for authenticated sessions' },
        { status: 400 },
      );
    }

    const [sessionRecord] = await db
      .select()
      .from(userSessions)
      .where(and(eq(userSessions.token, sessionToken), eq(userSessions.userId, tenantCtx.userId)))
      .limit(1);

    if (!sessionRecord) {
      return NextResponse.json(
        { error: 'Active session not found or does not belong to authenticated user' },
        { status: 403 },
      );
    }

    const updated = await service.switchActiveWorkspace(sessionRecord.id, tenantCtx.userId, targetWorkspaceId);
    return NextResponse.json({ success: true, context: updated });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to switch workspace';
    const isAuth = error instanceof Error && (error.message.includes('Unauthorized') || error.message.includes('Authentication'));
    const isForbidden = error instanceof Error && error.message.includes('Forbidden');
    const status = (error as any).status || (isForbidden ? 403 : isAuth ? 401 : 400);
    return NextResponse.json({ error: message }, { status });
  }
}
