import { NextResponse } from 'next/server';
import { getOAuthClientService, getOAuthCodeService, getOAuthConsentService, resolveTenantContext } from '@/lib/auth';
const DEFAULT_SCOPE = 'openid profile email';
const MAX_STATE_LENGTH = 1024;
const MAX_NONCE_LENGTH = 1024;
function parseScope(value: unknown): string[] | null {
  if (typeof value !== 'string') return null;
  const scopes = value.trim().split(/\s+/).filter(Boolean);
  return scopes.length ? scopes : null;
}
function validPkce(challenge: unknown, method: unknown): challenge is string {
  return typeof challenge === 'string' && /^[A-Za-z0-9_-]{43}$/.test(challenge) && method === 'S256';
}
function badRequest(error: string, status = 400) {
  return NextResponse.json({ error, error_description: error }, { status, headers: { 'Cache-Control': 'no-store' } });
}
export async function GET(request: Request) {
  const url = new URL(request.url);
  const clientId = url.searchParams.get('client_id') || '';
  const redirectUri = url.searchParams.get('redirect_uri') || '';
  const responseType = url.searchParams.get('response_type') || '';
  const scopeText = url.searchParams.get('scope') || DEFAULT_SCOPE;
  const state = url.searchParams.get('state') || '';
  const nonce = url.searchParams.get('nonce') || undefined;
  const codeChallenge = url.searchParams.get('code_challenge') || '';
  const codeChallengeMethod = url.searchParams.get('code_challenge_method') || '';
  if (!clientId || !redirectUri) return badRequest('client_id and redirect_uri are required');
  if (state.length > MAX_STATE_LENGTH || (nonce && nonce.length > MAX_NONCE_LENGTH)) return badRequest('state or nonce is too long');
  const clientService = getOAuthClientService();
  const codeService = getOAuthCodeService();
  const consentService = getOAuthConsentService();
  if (!clientService || !codeService || !consentService) return badRequest('OAuth service unavailable', 503);
  const client = await clientService.getClient(clientId);
  if (!client || !clientService.validateRedirectUri(client, redirectUri)) return badRequest('invalid_client or redirect_uri');
  if (responseType !== 'code') {
    const target = new URL(redirectUri);
    target.searchParams.set('error', 'unsupported_response_type');
    if (state) target.searchParams.set('state', state);
    return NextResponse.redirect(target);
  }
  const requestedScopes = parseScope(scopeText);
  if (!requestedScopes || !clientService.validateRequestedScopes(client, requestedScopes)) return badRequest('invalid_scope');
  if (!validPkce(codeChallenge, codeChallengeMethod)) return badRequest('PKCE S256 code_challenge is required');
  let tenantCtx;
  try {
    tenantCtx = await resolveTenantContext(request);
  } catch {
    const loginUrl = new URL('/login', url.origin);
    loginUrl.searchParams.set('callbackUrl', url.pathname + url.search);
    return NextResponse.redirect(loginUrl);
  }
  const hasConsent = await consentService.hasConsent(tenantCtx.userId, clientId, tenantCtx.workspaceId, requestedScopes);
  if (hasConsent) {
    const code = await codeService.createAuthorizationCode({
      clientId, userId: tenantCtx.userId, workspaceId: tenantCtx.workspaceId,
      redirectUri, scope: requestedScopes.join(' '), codeChallenge, codeChallengeMethod: 'S256', nonce,
    });
    const target = new URL(redirectUri);
    target.searchParams.set('code', code);
    if (state) target.searchParams.set('state', state);
    return NextResponse.redirect(target);
  }
  return NextResponse.redirect(new URL('/oauth/authorize?' + url.searchParams.toString(), url.origin));
}
export async function POST(request: Request) {
  let body: Record<string, unknown>;
  try {
    const parsed = await request.json();
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return badRequest('Invalid request body');
    body = parsed as Record<string, unknown>;
  } catch { return badRequest('Invalid JSON body'); }
  const clientId = typeof body.clientId === 'string' ? body.clientId : '';
  const redirectUri = typeof body.redirectUri === 'string' ? body.redirectUri : '';
  const scopeText = typeof body.scope === 'string' ? body.scope : DEFAULT_SCOPE;
  const state = typeof body.state === 'string' ? body.state : '';
  const nonce = typeof body.nonce === 'string' ? body.nonce : undefined;
  const codeChallenge = body.codeChallenge;
  const codeChallengeMethod = body.codeChallengeMethod;
  const action = body.action;
  if (!clientId || !redirectUri) return badRequest('clientId and redirectUri are required');
  if (action !== 'approve' && action !== 'deny') return badRequest('Invalid consent action');
  if (state.length > MAX_STATE_LENGTH || (nonce && nonce.length > MAX_NONCE_LENGTH)) return badRequest('state or nonce is too long');
  if (!validPkce(codeChallenge, codeChallengeMethod)) return badRequest('PKCE S256 code_challenge is required');
  let tenantCtx;
  try { tenantCtx = await resolveTenantContext(request); }
  catch { return badRequest('Unauthorized', 401); }
  const clientService = getOAuthClientService();
  const codeService = getOAuthCodeService();
  const consentService = getOAuthConsentService();
  if (!clientService || !codeService || !consentService) return badRequest('OAuth service unavailable', 503);
  const client = await clientService.getClient(clientId);
  if (!client || !clientService.validateRedirectUri(client, redirectUri)) return badRequest('invalid_client or redirect_uri');
  const requestedScopes = parseScope(scopeText);
  if (!requestedScopes || !clientService.validateRequestedScopes(client, requestedScopes)) return badRequest('invalid_scope');
  const target = new URL(redirectUri);
  if (action === 'deny') {
    target.searchParams.set('error', 'access_denied');
    if (state) target.searchParams.set('state', state);
    return NextResponse.json({ redirectUrl: target.toString() });
  }
  await consentService.grantConsent(tenantCtx.userId, clientId, tenantCtx.workspaceId, requestedScopes);
  const code = await codeService.createAuthorizationCode({
    clientId, userId: tenantCtx.userId, workspaceId: tenantCtx.workspaceId,
    redirectUri, scope: requestedScopes.join(' '), codeChallenge, codeChallengeMethod: 'S256', nonce,
  });
  target.searchParams.set('code', code);
  if (state) target.searchParams.set('state', state);
  return NextResponse.json({ redirectUrl: target.toString() });
}
