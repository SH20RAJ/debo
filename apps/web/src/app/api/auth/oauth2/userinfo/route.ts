import { NextResponse } from 'next/server';
import { getOAuthTokenService } from '@/lib/auth';

function corsHeaders(): HeadersInit {
  return {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Cache-Control': 'no-store',
  };
}

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: corsHeaders() });
}

async function handleUserInfo(request: Request) {
  const authHeader = request.headers.get('authorization') || '';
  if (!authHeader.startsWith('Bearer ')) {
    return NextResponse.json(
      { error: 'invalid_token', error_description: 'Bearer token required' },
      {
        status: 401,
        headers: {
          ...corsHeaders(),
          'WWW-Authenticate': 'Bearer error="invalid_token"',
        },
      },
    );
  }

  const token = authHeader.replace(/^Bearer\s+/i, '').trim();
  const tokenService = getOAuthTokenService();

  if (!tokenService) {
    return NextResponse.json(
      { error: 'server_error', error_description: 'OAuth service unavailable' },
      { status: 503, headers: corsHeaders() },
    );
  }

  const verified = await tokenService.verifyAccessToken(token);
  if (!verified) {
    return NextResponse.json(
      { error: 'invalid_token', error_description: 'Token expired or invalid' },
      {
        status: 401,
        headers: {
          ...corsHeaders(),
          'WWW-Authenticate': 'Bearer error="invalid_token"',
        },
      },
    );
  }

  if (!verified.scope.split(/\s+/).includes('openid')) {
    return NextResponse.json(
      { error: 'insufficient_scope', error_description: 'The openid scope is required' },
      { status: 403, headers: { ...corsHeaders(), 'WWW-Authenticate': 'Bearer error="insufficient_scope", scope="openid"' } },
    );
  }
  const userInfo = await tokenService.getUserInfo(
    verified.tenantContext.userId,
    verified.tenantContext.workspaceId,
    verified.scope,
  );

  return NextResponse.json(userInfo, { status: 200, headers: corsHeaders() });
}

export async function GET(request: Request) {
  return handleUserInfo(request);
}

export async function POST(request: Request) {
  return handleUserInfo(request);
}
