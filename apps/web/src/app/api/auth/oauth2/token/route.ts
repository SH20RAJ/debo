import { NextResponse } from 'next/server';
import { getOAuthClientService, getOAuthCodeService, getOAuthTokenService } from '@/lib/auth';
import { getOAuthIssuer, parseOAuthPublicJwk, validateRs256KeyPair } from '@debo/auth';
function corsHeaders(): HeadersInit {
  return { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization', 'Cache-Control': 'no-store', Pragma: 'no-cache' };
}
function oauthError(error: string, status: number, description?: string) {
  return NextResponse.json({ error, ...(description ? { error_description: description } : {}) }, { status, headers: corsHeaders() });
}
export async function OPTIONS() { return new NextResponse(null, { status: 204, headers: corsHeaders() }); }
export async function POST(request: Request) {
  const clientService = getOAuthClientService();
  const codeService = getOAuthCodeService();
  const tokenService = getOAuthTokenService();
  if (!clientService || !codeService || !tokenService) return oauthError('server_error', 503, 'OAuth service unavailable');
  let params: Record<string, unknown>;
  try {
    const contentType = request.headers.get('content-type') || '';
    if (contentType.includes('application/x-www-form-urlencoded')) {
      params = Object.fromEntries(new URLSearchParams(await request.text()).entries());
    } else {
      const parsed = await request.json();
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return oauthError('invalid_request', 400);
      params = parsed as Record<string, unknown>;
    }
  } catch { return oauthError('invalid_request', 400); }
  const grantType = typeof params.grant_type === 'string' ? params.grant_type : '';
  let clientId = typeof params.client_id === 'string' ? params.client_id : '';
  let clientSecret = typeof params.client_secret === 'string' ? params.client_secret : undefined;
  const authHeader = request.headers.get('authorization') || '';
  if (authHeader.startsWith('Basic ')) {
    try {
      const decoded = atob(authHeader.slice(6));
      const separator = decoded.indexOf(':');
      if (separator < 0) return oauthError('invalid_client', 401);
      clientId = decodeURIComponent(decoded.slice(0, separator));
      clientSecret = decodeURIComponent(decoded.slice(separator + 1));
    } catch { return oauthError('invalid_client', 401); }
  }
  if (!grantType || !clientId) return oauthError('invalid_request', 400);
  const clientAuth = await clientService.verifyClientSecret(clientId, clientSecret);
  if (!clientAuth.valid || !clientAuth.client) return oauthError('invalid_client', 401);
  const issuer = getOAuthIssuer();
  const signingPrivateKeyPem = process.env.OAUTH_SIGNING_PRIVATE_KEY_PEM;
  const signingPublicJwk = parseOAuthPublicJwk();
  if (!issuer || !signingPrivateKeyPem || !signingPublicJwk) return oauthError('server_error', 503, 'OAuth signing configuration is unavailable');
  if (!(await validateRs256KeyPair(signingPrivateKeyPem, signingPublicJwk))) return oauthError('server_error', 503, 'OAuth signing configuration is invalid');
  if (grantType === 'authorization_code') {
    const code = typeof params.code === 'string' ? params.code : '';
    const redirectUri = typeof params.redirect_uri === 'string' ? params.redirect_uri : '';
    const codeVerifier = typeof params.code_verifier === 'string' ? params.code_verifier : '';
    if (!code || !redirectUri || !codeVerifier) return oauthError('invalid_request', 400);
    let codeRecord;
    try { codeRecord = await codeService.consumeAuthorizationCode({ code, clientId, redirectUri, codeVerifier }); }
    catch { return oauthError('invalid_grant', 400, 'Authorization code is invalid, expired, mismatched, or already used'); }
    try {
      const tokens = await tokenService.issueTokens({
        clientId: codeRecord.clientId, userId: codeRecord.userId, workspaceId: codeRecord.workspaceId,
        scope: codeRecord.scope, signingPrivateKeyPem, signingPublicJwk, issuer, nonce: codeRecord.nonce || undefined,
      });
      return NextResponse.json(tokens, { status: 200, headers: corsHeaders() });
    } catch { return oauthError('server_error', 503, 'Token issuance failed; restart authorization'); }
  }
  if (grantType === 'refresh_token') {
    const refreshToken = typeof params.refresh_token === 'string' ? params.refresh_token : '';
    if (!refreshToken) return oauthError('invalid_request', 400);
    try {
      const tokens = await tokenService.refreshTokens({ refreshToken, clientId, signingPrivateKeyPem, signingPublicJwk, issuer });
      return NextResponse.json(tokens, { status: 200, headers: corsHeaders() });
    } catch { return oauthError('invalid_grant', 400, 'Refresh token is invalid, expired, revoked, or already rotated'); }
  }
  return oauthError('unsupported_grant_type', 400);
}
