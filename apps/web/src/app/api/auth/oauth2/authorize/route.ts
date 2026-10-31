import { NextResponse } from 'next/server';
import { readBoundedJsonBody } from '@/lib/bounded-json';
import { isSameOriginRequest } from '@/lib/csrf';
import {
  getOAuthClientService,
  getOAuthCodeService,
  getOAuthConsentService,
  resolveBrowserSessionTenantContext,
} from '@/lib/auth';

const DEFAULT_SCOPE = 'openid profile email';
const MAX_BODY_BYTES = 16 * 1024;
const MAX_STATE_LENGTH = 1024;
const MAX_NONCE_LENGTH = 1024;
const MAX_CLIENT_ID_LENGTH = 256;
const MAX_REDIRECT_URI_LENGTH = 2048;
const MAX_SCOPE_TEXT_LENGTH = 512;
const PRIVATE_HEADERS: Record<string, string> = {
  'Cache-Control': 'no-store',
  Pragma: 'no-cache',
  'X-Content-Type-Options': 'nosniff',
};
const AUTHORIZATION_QUERY_KEYS = [
  'client_id', 'redirect_uri', 'response_type', 'scope', 'state', 'nonce',
  'code_challenge', 'code_challenge_method',
] as const;

function badRequest(error: string, status = 400, description = error) {
  return NextResponse.json(
    { error, error_description: description },
    { status, headers: PRIVATE_HEADERS },
  );
}

function redirectNoStore(target: URL) {
  return NextResponse.redirect(target, { headers: PRIVATE_HEADERS });
}

function parseScope(value: unknown): string[] | null {
  if (typeof value !== 'string' || value.length > MAX_SCOPE_TEXT_LENGTH) return null;
  const scopes = value.trim().split(/\s+/).filter(Boolean);
  return scopes.length ? scopes : null;
}

function validPkce(challenge: unknown, method: unknown): challenge is string {
  return typeof challenge === 'string' && /^[A-Za-z0-9_-]{43}$/.test(challenge) && method === 'S256';
}

function hasDuplicateAuthorizationParameters(url: URL): boolean {
  return AUTHORIZATION_QUERY_KEYS.some((key) => url.searchParams.getAll(key).length > 1);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  if (hasDuplicateAuthorizationParameters(url)) {
    return badRequest('invalid_request', 400, 'Duplicate authorization parameters are not allowed');
  }

  const clientId = url.searchParams.get('client_id') || '';
  const redirectUri = url.searchParams.get('redirect_uri') || '';
  const responseType = url.searchParams.get('response_type') || '';
  const scopeText = url.searchParams.get('scope') || DEFAULT_SCOPE;
  const state = url.searchParams.get('state') || '';
  const nonce = url.searchParams.get('nonce') || undefined;
  const codeChallenge = url.searchParams.get('code_challenge') || '';
  const codeChallengeMethod = url.searchParams.get('code_challenge_method') || '';

  if (!clientId || clientId.length > MAX_CLIENT_ID_LENGTH || !redirectUri ||
      redirectUri.length > MAX_REDIRECT_URI_LENGTH || scopeText.length > MAX_SCOPE_TEXT_LENGTH) {
    return badRequest('invalid_request', 400, 'Required authorization parameters are missing or too long');
  }
  if (!state || state.length > MAX_STATE_LENGTH || (nonce && nonce.length > MAX_NONCE_LENGTH)) {
    return badRequest('invalid_request', 400, 'state is required and state or nonce must not exceed length limits');
  }

  const clientService = getOAuthClientService();
  const codeService = getOAuthCodeService();
  const consentService = getOAuthConsentService();
  if (!clientService || !codeService || !consentService) {
    return badRequest('server_error', 503, 'OAuth service unavailable');
  }

  let client;
  try {
    client = await clientService.getClient(clientId);
  } catch {
    return badRequest('server_error', 503, 'OAuth client lookup is unavailable');
  }
  if (!client || !clientService.validateRedirectUri(client, redirectUri)) {
    return badRequest('invalid_client', 400, 'Client or redirect_uri is invalid');
  }

  if (responseType !== 'code') {
    const target = new URL(redirectUri);
    target.searchParams.set('error', 'unsupported_response_type');
    target.searchParams.set('state', state);
    return redirectNoStore(target);
  }

  const requestedScopes = parseScope(scopeText);
  if (!requestedScopes || !clientService.validateRequestedScopes(client, requestedScopes)) {
    return badRequest('invalid_scope');
  }
  if (!validPkce(codeChallenge, codeChallengeMethod)) {
    return badRequest('invalid_request', 400, 'PKCE S256 code_challenge is required');
  }

  let tenantCtx;
  try {
    tenantCtx = await resolveBrowserSessionTenantContext(request);
  } catch {
    const loginUrl = new URL('/login', url.origin);
    loginUrl.searchParams.set('callbackUrl', url.pathname + url.search);
    return redirectNoStore(loginUrl);
  }

  try {
    const hasConsent = await consentService.hasConsent(
      tenantCtx.userId, clientId, tenantCtx.workspaceId, requestedScopes,
    );
    if (hasConsent) {
      const code = await codeService.createAuthorizationCode({
        clientId,
        userId: tenantCtx.userId,
        workspaceId: tenantCtx.workspaceId,
        redirectUri,
        scope: requestedScopes.join(' '),
        codeChallenge,
        codeChallengeMethod: 'S256',
        nonce,
      });
      const target = new URL(redirectUri);
      target.searchParams.set('code', code);
      target.searchParams.set('state', state);
      return redirectNoStore(target);
    }
  } catch {
    return badRequest('server_error', 503, 'OAuth authorization could not be completed');
  }

  const consentUrl = new URL('/oauth/authorize', url.origin);
  consentUrl.search = url.searchParams.toString();
  return redirectNoStore(consentUrl);
}

export async function POST(request: Request) {
  // This browser-session consent mutation has its own same-origin boundary;
  // PKCE and OAuth state remain required and are not replaced by this check.
  if (!isSameOriginRequest(request)) {
    return badRequest('invalid_request', 403, 'Same-origin browser context is required');
  }

  let tenantCtx;
  try {
    tenantCtx = await resolveBrowserSessionTenantContext(request);
  } catch {
    return badRequest('unauthorized', 401, 'Interactive browser session required');
  }

  const contentType = (request.headers.get('content-type') || '').split(';', 1)[0]!.trim().toLowerCase();
  if (contentType !== 'application/json') {
    return badRequest('invalid_request', 415, 'Content-Type must be application/json');
  }

  const bodyResult = await readBoundedJsonBody(request, MAX_BODY_BYTES, 'OAuth authorization');
  if (!bodyResult.ok) {
    return badRequest('invalid_request', bodyResult.status, bodyResult.error);
  }
  if (!isRecord(bodyResult.value)) {
    return badRequest('invalid_request', 400, 'A JSON object is required');
  }

  const body = bodyResult.value;
  const clientId = typeof body.clientId === 'string' ? body.clientId : '';
  const redirectUri = typeof body.redirectUri === 'string' ? body.redirectUri : '';
  if ((body.scope !== undefined && typeof body.scope !== 'string') ||
      (body.state !== undefined && typeof body.state !== 'string') ||
      (body.nonce !== undefined && typeof body.nonce !== 'string')) {
    return badRequest('invalid_request', 400, 'scope, state and nonce must be strings when provided');
  }
  const scopeText = typeof body.scope === 'string' ? body.scope : DEFAULT_SCOPE;
  const state = typeof body.state === 'string' ? body.state : '';
  const nonce = typeof body.nonce === 'string' ? body.nonce : undefined;
  const codeChallenge = body.codeChallenge;
  const codeChallengeMethod = body.codeChallengeMethod;
  const action = body.action;

  if (!clientId || clientId.length > MAX_CLIENT_ID_LENGTH || !redirectUri ||
      redirectUri.length > MAX_REDIRECT_URI_LENGTH || scopeText.length > MAX_SCOPE_TEXT_LENGTH) {
    return badRequest('invalid_request', 400, 'Required authorization parameters are missing or too long');
  }
  if (action !== 'approve' && action !== 'deny') {
    return badRequest('invalid_request', 400, 'Invalid consent action');
  }
  if (!state || state.length > MAX_STATE_LENGTH || (nonce && nonce.length > MAX_NONCE_LENGTH)) {
    return badRequest('invalid_request', 400, 'state is required and state or nonce must not exceed length limits');
  }
  if (!validPkce(codeChallenge, codeChallengeMethod)) {
    return badRequest('invalid_request', 400, 'PKCE S256 code_challenge is required');
  }

  const clientService = getOAuthClientService();
  const codeService = getOAuthCodeService();
  const consentService = getOAuthConsentService();
  if (!clientService || !codeService || !consentService) {
    return badRequest('server_error', 503, 'OAuth service unavailable');
  }

  let client;
  try {
    client = await clientService.getClient(clientId);
  } catch {
    return badRequest('server_error', 503, 'OAuth client lookup is unavailable');
  }
  if (!client || !clientService.validateRedirectUri(client, redirectUri)) {
    return badRequest('invalid_client', 400, 'Client or redirect_uri is invalid');
  }

  const requestedScopes = parseScope(scopeText);
  if (!requestedScopes || !clientService.validateRequestedScopes(client, requestedScopes)) {
    return badRequest('invalid_scope');
  }

  const target = new URL(redirectUri);
  if (action === 'deny') {
    target.searchParams.set('error', 'access_denied');
    target.searchParams.set('state', state);
    return NextResponse.json({ redirectUrl: target.toString() }, { headers: PRIVATE_HEADERS });
  }

  try {
    await consentService.grantConsent(tenantCtx.userId, clientId, tenantCtx.workspaceId, requestedScopes);
    const code = await codeService.createAuthorizationCode({
      clientId,
      userId: tenantCtx.userId,
      workspaceId: tenantCtx.workspaceId,
      redirectUri,
      scope: requestedScopes.join(' '),
      codeChallenge,
      codeChallengeMethod: 'S256',
      nonce,
    });
    target.searchParams.set('code', code);
    target.searchParams.set('state', state);
    return NextResponse.json({ redirectUrl: target.toString() }, { headers: PRIVATE_HEADERS });
  } catch {
    return badRequest('server_error', 503, 'OAuth consent could not be saved');
  }
}
