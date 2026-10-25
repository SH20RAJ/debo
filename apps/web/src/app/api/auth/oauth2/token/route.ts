import { NextResponse } from 'next/server';
import { getOAuthClientService, getOAuthCodeService, getOAuthTokenService } from '@/lib/auth';
import { getOAuthIssuer, parseOAuthPublicJwk, validateRs256KeyPair } from '@debo/auth';

const MAX_BODY_BYTES = 16_384;

function corsHeaders(): HeadersInit {
  return {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Cache-Control': 'no-store',
    Pragma: 'no-cache',
    'X-Content-Type-Options': 'nosniff',
  };
}

function oauthError(error: string, status: number, description?: string) {
  return NextResponse.json(
    { error, ...(description ? { error_description: description } : {}) },
    { status, headers: corsHeaders() },
  );
}

type BodyReadResult =
  | { ok: true; body: string }
  | { ok: false; status: 400 | 413; description: string };

/** Bound actual streamed bytes; Content-Length is only an early-rejection hint. */
async function readBoundedBody(request: Request): Promise<BodyReadResult> {
  const contentLength = request.headers.get('content-length');
  if (contentLength !== null) {
    if (!/^\d+$/.test(contentLength)) {
      return { ok: false, status: 400, description: 'Invalid Content-Length header' };
    }
    const declaredLength = Number(contentLength);
    if (!Number.isSafeInteger(declaredLength)) {
      return { ok: false, status: 400, description: 'Invalid Content-Length header' };
    }
    if (declaredLength > MAX_BODY_BYTES) {
      return { ok: false, status: 413, description: 'OAuth token request body is too large' };
    }
  }

  const reader = request.body?.getReader();
  if (!reader) {
    return { ok: false, status: 400, description: 'A form-encoded request body is required' };
  }

  const chunks: Uint8Array[] = [];
  let totalBytes = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      totalBytes += value.byteLength;
      if (totalBytes > MAX_BODY_BYTES) {
        try {
          await reader.cancel();
        } catch {
          // The size limit remains authoritative if cancellation fails.
        }
        return { ok: false, status: 413, description: 'OAuth token request body is too large' };
      }
      chunks.push(value);
    }
  } catch {
    return { ok: false, status: 400, description: 'Unable to read the OAuth token request body' };
  } finally {
    reader.releaseLock();
  }

  const bytes = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }

  try {
    return { ok: true, body: new TextDecoder('utf-8', { fatal: true }).decode(bytes) };
  } catch {
    return { ok: false, status: 400, description: 'OAuth token request must be valid UTF-8' };
  }
}

function decodeBasicComponent(value: string): string {
  return decodeURIComponent(value.replace(/\+/g, ' '));
}

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: corsHeaders() });
}

export async function POST(request: Request) {
  // OAuth token requests use the RFC 6749 form-encoded request format.
  const contentType = (request.headers.get('content-type') || '').split(';', 1)[0]!.trim().toLowerCase();
  if (contentType !== 'application/x-www-form-urlencoded') {
    return oauthError('invalid_request', 400, 'Content-Type must be application/x-www-form-urlencoded');
  }

  const bodyResult = await readBoundedBody(request);
  if (!bodyResult.ok) {
    return oauthError('invalid_request', bodyResult.status, bodyResult.description);
  }

  const params: Record<string, unknown> = Object.create(null) as Record<string, unknown>;
  for (const [key, value] of new URLSearchParams(bodyResult.body).entries()) {
    if (Object.prototype.hasOwnProperty.call(params, key)) {
      return oauthError('invalid_request', 400, 'Duplicate form parameters are not allowed');
    }
    params[key] = value;
  }

  const grantType = typeof params.grant_type === 'string' ? params.grant_type : '';
  let clientId = typeof params.client_id === 'string' ? params.client_id.trim() : '';
  let clientSecret: string | undefined;
  let authMethod: 'basic' | 'body' | 'none' = 'none';
  const authHeader = (request.headers.get('authorization') || '').trim();
  const hasBodyClientId = Object.prototype.hasOwnProperty.call(params, 'client_id');
  const hasBodyClientSecret = Object.prototype.hasOwnProperty.call(params, 'client_secret');

  if (authHeader) {
    if (!/^Basic\s+/i.test(authHeader) || hasBodyClientId || hasBodyClientSecret) {
      return oauthError('invalid_client', 401, 'Use exactly one OAuth client authentication method');
    }
    try {
      const encoded = authHeader.replace(/^Basic\s+/i, '').trim();
      if (!/^[A-Za-z0-9+/]+={0,2}$/.test(encoded)) {
        return oauthError('invalid_client', 401, 'Invalid client credentials');
      }
      const decoded = atob(encoded);
      const separator = decoded.indexOf(':');
      if (separator <= 0) return oauthError('invalid_client', 401, 'Invalid client credentials');
      clientId = decodeBasicComponent(decoded.slice(0, separator)).trim();
      clientSecret = decodeBasicComponent(decoded.slice(separator + 1));
      authMethod = 'basic';
    } catch {
      return oauthError('invalid_client', 401, 'Invalid client credentials');
    }
  } else if (hasBodyClientSecret) {
    if (typeof params.client_secret !== 'string') {
      return oauthError('invalid_client', 401, 'Invalid client credentials');
    }
    clientSecret = params.client_secret;
    authMethod = 'body';
  }

  if (!grantType || !clientId || clientId.length > 256 ||
      (clientSecret !== undefined && clientSecret.length > 512)) {
    return oauthError('invalid_request', 400, 'grant_type and a valid client identity are required');
  }
  if (grantType !== 'authorization_code' && grantType !== 'refresh_token') {
    return oauthError('unsupported_grant_type', 400);
  }

  const clientService = getOAuthClientService();
  const codeService = getOAuthCodeService();
  const tokenService = getOAuthTokenService();
  if (!clientService || !codeService || !tokenService) {
    return oauthError('server_error', 503, 'OAuth service unavailable');
  }

  let clientAuth;
  try {
    clientAuth = await clientService.verifyClientSecret(clientId, clientSecret);
  } catch {
    return oauthError('server_error', 503, 'OAuth client verification is unavailable');
  }
  if (!clientAuth.valid || !clientAuth.client) {
    return oauthError('invalid_client', 401);
  }

  // Public clients identify with client_id only; confidential clients must prove
  // possession of their registered secret using exactly one supported method.
  if (clientAuth.client.isPublic) {
    if (authMethod !== 'none' || hasBodyClientSecret) {
      return oauthError('invalid_client', 401, 'Public clients must identify with client_id only');
    }
  } else if (authMethod === 'none' || !clientSecret) {
    return oauthError('invalid_client', 401, 'Confidential clients must authenticate');
  }

  const issuer = getOAuthIssuer();
  const signingPrivateKeyPem = process.env.OAUTH_SIGNING_PRIVATE_KEY_PEM;
  const signingPublicJwk = parseOAuthPublicJwk();
  if (!issuer || !signingPrivateKeyPem || !signingPublicJwk) {
    return oauthError('server_error', 503, 'OAuth signing configuration is unavailable');
  }
  try {
    if (!(await validateRs256KeyPair(signingPrivateKeyPem, signingPublicJwk))) {
      return oauthError('server_error', 503, 'OAuth signing configuration is invalid');
    }
  } catch {
    return oauthError('server_error', 503, 'OAuth signing configuration is invalid');
  }

  if (grantType === 'authorization_code') {
    const code = typeof params.code === 'string' ? params.code : '';
    const redirectUri = typeof params.redirect_uri === 'string' ? params.redirect_uri : '';
    const codeVerifier = typeof params.code_verifier === 'string' ? params.code_verifier : '';
    if (!code || !redirectUri || !codeVerifier) return oauthError('invalid_request', 400);
    let codeRecord;
    try {
      codeRecord = await codeService.consumeAuthorizationCode({ code, clientId, redirectUri, codeVerifier });
    } catch {
      return oauthError('invalid_grant', 400, 'Authorization code is invalid, expired, mismatched, or already used');
    }
    try {
      const tokens = await tokenService.issueTokens({
        clientId: codeRecord.clientId,
        userId: codeRecord.userId,
        workspaceId: codeRecord.workspaceId,
        scope: codeRecord.scope,
        signingPrivateKeyPem,
        signingPublicJwk,
        issuer,
        nonce: codeRecord.nonce || undefined,
      });
      return NextResponse.json(tokens, { status: 200, headers: corsHeaders() });
    } catch {
      return oauthError('server_error', 503, 'Token issuance failed; restart authorization');
    }
  }

  const refreshToken = typeof params.refresh_token === 'string' ? params.refresh_token : '';
  if (!refreshToken) return oauthError('invalid_request', 400);
  try {
    const tokens = await tokenService.refreshTokens({
      refreshToken,
      clientId,
      signingPrivateKeyPem,
      signingPublicJwk,
      issuer,
    });
    return NextResponse.json(tokens, { status: 200, headers: corsHeaders() });
  } catch {
    return oauthError('invalid_grant', 400, 'Refresh token is invalid, expired, revoked, or already rotated');
  }
}
