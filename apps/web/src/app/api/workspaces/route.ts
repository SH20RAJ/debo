import { NextResponse } from 'next/server';
import { getWorkspaceService, resolveTenantContext } from '@/lib/auth';
import { rejectCrossOriginSessionMutation } from '@/lib/csrf';

export async function GET(request: Request) {
  try {
    const tenantCtx = await resolveTenantContext(request);
    const service = getWorkspaceService();

    if (!service) {
      return NextResponse.json({ error: 'Workspace service unavailable' }, { status: 503 });
    }

    const workspaces = await service.getUserWorkspaces(tenantCtx.userId);
    return NextResponse.json({ workspaces });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unauthorized';
    return NextResponse.json({ error: message }, { status: 401 });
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

    const body = await request.json();
    const { name = 'New Workspace' } = body;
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
