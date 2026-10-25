import { NextResponse } from 'next/server';
import {
  getOAuthClientService,
  getOAuthCodeService,
  getOAuthTokenService,
} from '@/lib/auth';

function corsHeaders(): HeadersInit {
  return {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Cache-Control': 'no-store',
    'Pragma': 'no-cache',
  };
}

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: corsHeaders() });
}

export async function POST(request: Request) {
  const clientService = getOAuthClientService();
  const codeService = getOAuthCodeService();
  const tokenService = getOAuthTokenService();

  if (!clientService || !codeService || !tokenService) {
    return NextResponse.json(
      { error: 'server_error', error_description: 'OAuth service unavailable' },
      { status: 503, headers: corsHeaders() },
    );
  }

  // Parse parameters from form-urlencoded or JSON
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

  // Check HTTP Basic Auth header for client_id and client_secret
  let clientId = params.client_id;
  let clientSecret = params.client_secret;

  const authHeader = request.headers.get('authorization');
  if (authHeader && authHeader.startsWith('Basic ')) {
    try {
      const decoded = atob(authHeader.slice(6).trim());
      const colonIndex = decoded.indexOf(':');
      if (colonIndex !== -1) {
        clientId = decodeURIComponent(decoded.slice(0, colonIndex));
        clientSecret = decodeURIComponent(decoded.slice(colonIndex + 1));
      }
    } catch {
      // ignore malformed basic auth
    }
  }

  const grantType = params.grant_type;

  if (!grantType) {
    return NextResponse.json(
      { error: 'invalid_request', error_description: 'grant_type is required' },
      { status: 400, headers: corsHeaders() },
    );
  }

  if (!clientId) {
    return NextResponse.json(
      { error: 'invalid_client', error_description: 'client_id is required' },
      { status: 401, headers: corsHeaders() },
    );
  }

  const client = await clientService.getClient(clientId);
  if (!client) {
    return NextResponse.json(
      { error: 'invalid_client', error_description: 'Unknown client_id' },
      { status: 401, headers: corsHeaders() },
    );
  }

  // Confidential clients must verify secret
  if (!client.isPublic) {
    const { valid } = await clientService.verifyClientSecret(clientId, clientSecret);
    if (!valid) {
      return NextResponse.json(
        { error: 'invalid_client', error_description: 'Client authentication failed' },
        { status: 401, headers: corsHeaders() },
      );
    }
  }

  const jwtSecret =
    process.env.BETTER_AUTH_SECRET ??
    process.env.AUTH_SECRET ??
    'debo-default-development-jwt-secret-minimum-32-chars';

  const url = new URL(request.url);
  const host = request.headers.get('x-forwarded-host') || url.host;
  const proto = request.headers.get('x-forwarded-proto') || url.protocol.replace(':', '');
  const issuer = `${proto}://${host}`;

  // 1. Authorization Code Grant
  if (grantType === 'authorization_code') {
    const code = params.code;
    const redirectUri = params.redirect_uri;
    const codeVerifier = params.code_verifier;

    if (!code || !redirectUri) {
      return NextResponse.json(
        { error: 'invalid_request', error_description: 'code and redirect_uri are required' },
        { status: 400, headers: corsHeaders() },
      );
    }

    let codeRecord;
    try {
      codeRecord = await codeService.consumeAuthorizationCode({
        code,
        clientId,
        redirectUri,
        codeVerifier,
        isClientPublic: client.isPublic,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Invalid code';
      return NextResponse.json(
        { error: 'invalid_grant', error_description: message },
        { status: 400, headers: corsHeaders() },
      );
    }

    const tokens = await tokenService.issueTokens({
      clientId,
      userId: codeRecord.userId,
      workspaceId: codeRecord.workspaceId,
      scope: codeRecord.scope,
      jwtSecret,
      issuer,
    });

    return NextResponse.json(tokens, { status: 200, headers: corsHeaders() });
  }

  // 2. Refresh Token Grant
  if (grantType === 'refresh_token') {
    const refreshToken = params.refresh_token;
    if (!refreshToken) {
      return NextResponse.json(
        { error: 'invalid_request', error_description: 'refresh_token is required' },
        { status: 400, headers: corsHeaders() },
      );
    }

    try {
      const tokens = await tokenService.refreshTokens({
        refreshToken,
        clientId,
        jwtSecret,
        issuer,
      });
      return NextResponse.json(tokens, { status: 200, headers: corsHeaders() });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Invalid refresh token';
      return NextResponse.json(
        { error: 'invalid_grant', error_description: message },
        { status: 400, headers: corsHeaders() },
      );
    }
  }

  return NextResponse.json(
    { error: 'unsupported_grant_type', error_description: `Unsupported grant_type: ${grantType}` },
    { status: 400, headers: corsHeaders() },
  );
}
