import { getAuth } from '@/lib/auth';
import { isDisabledBetterAuthApiKeyPluginRoute } from '@/lib/auth-plugin-route-policy';
import { toNextJsHandler } from 'better-auth/next-js';
import { NextResponse } from 'next/server';

const PRIVATE_ROUTE_HEADERS = {
  'Cache-Control': 'no-store',
  Pragma: 'no-cache',
  'X-Content-Type-Options': 'nosniff',
} as const;

function rejectDirectApiKeyPluginRoute(request: Request): NextResponse | null {
  if (!isDisabledBetterAuthApiKeyPluginRoute(request.url)) return null;

  // Better Auth's default user-owned API-key CRUD routes bypass Debo's
  // workspace-admin and plan-quota service boundary. The plural Debo routes
  // under /api/auth/api-keys are the only supported management surface.
  return NextResponse.json(
    { error: 'Not found' },
    { status: 404, headers: PRIVATE_ROUTE_HEADERS },
  );
}

export async function GET(request: Request) {
  const blocked = rejectDirectApiKeyPluginRoute(request);
  if (blocked) return blocked;

  const auth = getAuth();
  if (!auth) {
    return NextResponse.json({ error: 'Auth database not configured' }, { status: 503 });
  }
  const handler = toNextJsHandler(auth.handler);
  return handler.GET(request);
}

export async function POST(request: Request) {
  const blocked = rejectDirectApiKeyPluginRoute(request);
  if (blocked) return blocked;

  const auth = getAuth();
  if (!auth) {
    return NextResponse.json({ error: 'Auth database not configured' }, { status: 503 });
  }
  const handler = toNextJsHandler(auth.handler);
  return handler.POST(request);
}
