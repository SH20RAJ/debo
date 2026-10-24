import { NextResponse } from 'next/server';
import { getApiKeyService, resolveTenantContext } from '@/lib/auth';

export async function GET(request: Request) {
  try {
    const tenantCtx = await resolveTenantContext(request);
    const service = getApiKeyService();

    if (!service) {
      return NextResponse.json({ error: 'API key service unavailable' }, { status: 503 });
    }

    const keys = await service.listApiKeys(tenantCtx);
    return NextResponse.json({ keys });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unauthorized';
    return NextResponse.json({ error: message }, { status: 401 });
  }
}

export async function POST(request: Request) {
  try {
    const tenantCtx = await resolveTenantContext(request, { requiredRole: 'member' });
    const service = getApiKeyService();

    if (!service) {
      return NextResponse.json({ error: 'API key service unavailable' }, { status: 503 });
    }

    const body = await request.json();
    const { name = 'New API Key', scopes = ['memory.read', 'tools.execute'], expiresInDays } = body;

    const result = await service.createApiKey(tenantCtx, {
      name,
      scopes,
      expiresInDays: expiresInDays ? Number(expiresInDays) : undefined,
    });

    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to create API key';
    const isAuth = error instanceof Error && (error.message.includes('Unauthorized') || error.message.includes('Authentication'));
    const isForbidden = error instanceof Error && error.message.includes('Forbidden');
    const status = (error as any).status || (isForbidden ? 403 : isAuth ? 401 : 400);
    return NextResponse.json({ error: message }, { status });
  }
}
