import { NextResponse } from 'next/server';
import { getOAuthClientService, resolveTenantContext } from '@/lib/auth';

export async function GET(request: Request) {
  try {
    const tenantCtx = await resolveTenantContext(request);
    const clientService = getOAuthClientService();

    if (!clientService) {
      return NextResponse.json({ error: 'OAuth service unavailable' }, { status: 503 });
    }

    const clients = await clientService.listClients(tenantCtx.workspaceId);
    return NextResponse.json({ clients });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unauthorized';
    return NextResponse.json({ error: message }, { status: 401 });
  }
}

export async function POST(request: Request) {
  try {
    const tenantCtx = await resolveTenantContext(request, { requiredRole: 'member' });
    const clientService = getOAuthClientService();

    if (!clientService) {
      return NextResponse.json({ error: 'OAuth service unavailable' }, { status: 503 });
    }

    const body = await request.json();
    const {
      name,
      description,
      logoUrl,
      websiteUrl,
      redirectUris,
      allowedScopes,
      isPublic = false,
    } = body;

    if (!name || !redirectUris || !Array.isArray(redirectUris) || redirectUris.length === 0) {
      return NextResponse.json(
        { error: 'Name and at least one redirect URI are required' },
        { status: 400 },
      );
    }

    const result = await clientService.registerClient({
      workspaceId: tenantCtx.workspaceId,
      ownerUserId: tenantCtx.userId,
      name,
      description,
      logoUrl,
      websiteUrl,
      redirectUris,
      allowedScopes,
      isPublic: Boolean(isPublic),
    });

    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to register OAuth client';
    const isAuth = error instanceof Error && (error.message.includes('Unauthorized') || error.message.includes('Authentication'));
    const isForbidden = error instanceof Error && error.message.includes('Forbidden');
    const status = isForbidden ? 403 : isAuth ? 401 : 400;
    return NextResponse.json({ error: message }, { status });
  }
}

export async function DELETE(request: Request) {
  try {
    const tenantCtx = await resolveTenantContext(request, { requiredRole: 'admin' });
    const clientService = getOAuthClientService();

    if (!clientService) {
      return NextResponse.json({ error: 'OAuth service unavailable' }, { status: 503 });
    }

    const url = new URL(request.url);
    const clientId = url.searchParams.get('clientId');

    if (!clientId) {
      return NextResponse.json({ error: 'clientId is required' }, { status: 400 });
    }

    await clientService.deleteClient(clientId, tenantCtx.workspaceId);
    return NextResponse.json({ success: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to delete client';
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
