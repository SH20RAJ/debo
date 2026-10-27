import { NextResponse } from 'next/server';
import { getOAuthClientService, getOAuthTokenService } from '@/lib/auth';

const MAX_BODY_BYTES = 16_384;

function corsHeaders(): Record<string, string> {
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
  const headers = corsHeaders();
  if (status === 401) headers['WWW-Authenticate'] = 'Basic realm="oauth"';
  return NextResponse.json(
    { error, ...(description ? { error_description: description } : {}) },
    { status, headers },
  );
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function decodeBasicComponent(value: string): string {
  return decodeURIComponent(value.replace(/\+/g, ' '));
}

type BodyReadResult =
  | { ok: true; body: string }
  | { ok: false; status: 400 | 413; description: string };

/** Enforce the limit while reading; never buffer an unbounded request via request.text(). */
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
      return { ok: false, status: 413, description: 'Request body is too large' };
    }
  }

  const reader = request.body?.getReader();
  if (!reader) return { ok: false, status: 400, description: 'A request body is required' };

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
          // The streamed-byte limit remains authoritative if cancellation fails.
        }
        return { ok: false, status: 413, description: 'Request body is too large' };
      }
      chunks.push(value);
    }
  } catch {
    return { ok: false, status: 400, description: 'Unable to read the request body' };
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
    return { ok: false, status: 400, description: 'Request body must be valid UTF-8' };
  }
}

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: corsHeaders() });
}

export async function POST(request: Request) {
  const contentType = (request.headers.get('content-type') || '').split(';', 1)[0]!.trim().toLowerCase();
  if (contentType !== 'application/x-www-form-urlencoded' && contentType !== 'application/json') {
    return oauthError('invalid_request', 400, 'Use application/x-www-form-urlencoded or application/json');
  }

  const bodyResult = await readBoundedBody(request);
  if (!bodyResult.ok) {
    return oauthError('invalid_request', bodyResult.status, bodyResult.description);
  }

  const body = bodyResult.body;
  let params: Record<string, unknown>;
  try {
    if (contentType === 'application/x-www-form-urlencoded') {
      const parsed: Record<string, unknown> = Object.create(null) as Record<string, unknown>;
      for (const [key, value] of new URLSearchParams(body).entries()) {
        if (Object.prototype.hasOwnProperty.call(parsed, key)) {
          return oauthError('invalid_request', 400, 'Duplicate form parameters are not allowed');
        }
        parsed[key] = value;
      }
      params = parsed;
    } else {
      const parsed: unknown = JSON.parse(body);
      if (!isRecord(parsed)) return oauthError('invalid_request', 400, 'A JSON object is required');
      params = parsed;
    }
  } catch {
    return oauthError('invalid_request', 400, 'Invalid request body');
  }

  const token = typeof params.token === 'string' ? params.token : '';
  if (!token) return oauthError('invalid_request', 400, 'token is required');

  const tokenService = getOAuthTokenService();
  const clientService = getOAuthClientService();
  if (!tokenService || !clientService) {
    return oauthError('server_error', 503, 'OAuth service unavailable');
  }

  const authHeader = (request.headers.get('authorization') || '').trim();
  const hasBodyClientId = Object.prototype.hasOwnProperty.call(params, 'client_id');
  const hasBodyClientSecret = Object.prototype.hasOwnProperty.call(params, 'client_secret');
  let clientId = '';
  let clientSecret: string | undefined;
  let authMethod: 'basic' | 'body' | 'none' = 'none';

  if (authHeader) {
    if (!/^Basic\s+/i.test(authHeader) || hasBodyClientId || hasBodyClientSecret) {
      return oauthError('invalid_client', 401, 'Use exactly one OAuth client authentication method');
    }
    try {
      const decoded = atob(authHeader.replace(/^Basic\s+/i, '').trim());
      const separator = decoded.indexOf(':');
      if (separator <= 0) return oauthError('invalid_client', 401, 'Invalid client credentials');
      clientId = decodeBasicComponent(decoded.slice(0, separator));
      clientSecret = decodeBasicComponent(decoded.slice(separator + 1));
      authMethod = 'basic';
    } catch {
      return oauthError('invalid_client', 401, 'Invalid client credentials');
    }
  } else {
    clientId = typeof params.client_id === 'string' ? params.client_id.trim() : '';
    if (hasBodyClientSecret) {
      if (typeof params.client_secret !== 'string') {
        return oauthError('invalid_client', 401, 'Invalid client credentials');
      }
      clientSecret = params.client_secret;
      authMethod = 'body';
    }
  }

  if (!clientId || clientId.length > 256 || (clientSecret !== undefined && clientSecret.length > 512)) {
    return oauthError('invalid_client', 401, 'Invalid client credentials');
  }

  let clientAuth;
  try {
    clientAuth = await clientService.verifyClientSecret(clientId, clientSecret);
  } catch {
    return oauthError('server_error', 503, 'OAuth client verification is unavailable');
  }
  if (!clientAuth.valid || !clientAuth.client) {
    return oauthError('invalid_client', 401, 'Client authentication failed');
  }

  // Public clients identify themselves with client_id only; confidential clients
  // must prove possession of their registered secret. Never accept two methods.
  if (clientAuth.client.isPublic) {
    if (authMethod === 'basic' || hasBodyClientSecret) {
      return oauthError('invalid_client', 401, 'Public clients must identify with client_id only');
    }
  } else if (!clientSecret) {
    return oauthError('invalid_client', 401, 'Confidential clients must authenticate');
  }

  try {
    // RFC 7009 requires a non-disclosing success for unknown, expired, already
    // revoked, or foreign-client tokens. The service binds the update to this
    // authenticated client's canonical ID.
    await tokenService.revokeToken(token, clientAuth.client.id);
  } catch {
    return oauthError('server_error', 503, 'Token revocation is unavailable');
  }

  return new NextResponse(null, { status: 200, headers: corsHeaders() });
}
