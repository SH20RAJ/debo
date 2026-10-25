import { NextResponse } from 'next/server';
import { getOAuthClientService, getOAuthTokenService } from '@/lib/auth';

function corsHeaders(): HeadersInit {
  return {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
  };
}

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: corsHeaders() });
}

export async function POST(request: Request) {
  const tokenService = getOAuthTokenService();
  const clientService = getOAuthClientService();

  if (!tokenService || !clientService) {
    return NextResponse.json(
      { error: 'server_error', error_description: 'OAuth service unavailable' },
      { status: 503, headers: corsHeaders() },
    );
  }

  let params: Record<string, string> = {};
  const contentType = request.headers.get('content-type') || '';

  if (contentType.includes('application/x-www-form-urlencoded')) {
    const text = await request.text();
    const searchParams = new URLSearchParams(text);
    searchParams.forEach((value, key) => {
      params[key] = value;
    });
  } else {
    try {
      params = (await request.json()) as Record<string, string>;
    } catch {
      params = {};
    }
  }

  const token = params.token;
  if (!token) {
    return NextResponse.json(
      { error: 'invalid_request', error_description: 'token is required' },
      { status: 400, headers: corsHeaders() },
    );
  }

  await tokenService.revokeToken(token);

  // RFC 7009 specifies returning HTTP 200 OK even if token was invalid or already revoked
  return new NextResponse(null, { status: 200, headers: corsHeaders() });
}
