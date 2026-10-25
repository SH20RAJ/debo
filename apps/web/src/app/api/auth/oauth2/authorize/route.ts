import { NextResponse } from 'next/server';
import {
  getOAuthClientService,
  getOAuthCodeService,
  getOAuthConsentService,
  resolveTenantContext,
} from '@/lib/auth';

export async function GET(request: Request) {
  const url = new URL(request.url);
  const clientId = url.searchParams.get('client_id');
  const redirectUri = url.searchParams.get('redirect_uri');
  const responseType = url.searchParams.get('response_type');
  const scope = url.searchParams.get('scope') || 'openid profile email';
  const state = url.searchParams.get('state') || '';
  const codeChallenge = url.searchParams.get('code_challenge');
  const codeChallengeMethod = url.searchParams.get('code_challenge_method');

  if (!clientId) {
    return NextResponse.json({ error: 'invalid_request', error_description: 'client_id is required' }, { status: 400 });
  }

  const clientService = getOAuthClientService();
  const codeService = getOAuthCodeService();
  const consentService = getOAuthConsentService();

  if (!clientService || !codeService || !consentService) {
    return NextResponse.json({ error: 'server_error', error_description: 'OAuth service unavailable' }, { status: 503 });
  }

  const client = await clientService.getClient(clientId);
  if (!client) {
    return NextResponse.json({ error: 'invalid_client', error_description: 'Unknown client_id' }, { status: 400 });
  }

  if (!redirectUri || !clientService.validateRedirectUri(client, redirectUri)) {
    return NextResponse.json(
      { error: 'invalid_request', error_description: 'Invalid or unregistered redirect_uri' },
      { status: 400 },
    );
  }

  if (responseType !== 'code') {
    const redirectUrl = new URL(redirectUri);
    redirectUrl.searchParams.set('error', 'unsupported_response_type');
    if (state) redirectUrl.searchParams.set('state', state);
    return NextResponse.redirect(redirectUrl.toString(), 302);
  }

  // Verify User Session
  let tenantCtx;
  try {
    tenantCtx = await resolveTenantContext(request);
  } catch {
    // Redirect to login with callback URL returning back here
    const loginUrl = new URL('/login', url.origin);
    loginUrl.searchParams.set('callbackUrl', url.pathname + url.search);
    return NextResponse.redirect(loginUrl.toString(), 302);
  }

  const requestedScopes = scope.split(' ').filter(Boolean);

  // Check if user already consented to these scopes
  const hasConsented = await consentService.hasConsent(
    tenantCtx.userId,
    clientId,
    tenantCtx.workspaceId,
    requestedScopes,
  );

  if (hasConsented) {
    // Generate code and redirect directly to client
    const code = await codeService.createAuthorizationCode({
      clientId,
      userId: tenantCtx.userId,
      workspaceId: tenantCtx.workspaceId,
      redirectUri,
      scope,
      codeChallenge: codeChallenge || undefined,
      codeChallengeMethod: codeChallengeMethod || undefined,
    });

    const targetUrl = new URL(redirectUri);
    targetUrl.searchParams.set('code', code);
    if (state) targetUrl.searchParams.set('state', state);
    return NextResponse.redirect(targetUrl.toString(), 302);
  }

  // Otherwise, redirect to interactive consent screen
  const consentScreenUrl = new URL('/oauth/authorize', url.origin);
  consentScreenUrl.search = url.search;
  return NextResponse.redirect(consentScreenUrl.toString(), 302);
}

export async function POST(request: Request) {
  let tenantCtx;
  try {
    tenantCtx = await resolveTenantContext(request);
  } catch {
    return NextResponse.json({ error: 'unauthorized', error_description: 'Authentication required' }, { status: 401 });
  }

  const clientService = getOAuthClientService();
  const codeService = getOAuthCodeService();
  const consentService = getOAuthConsentService();

  if (!clientService || !codeService || !consentService) {
    return NextResponse.json({ error: 'server_error', error_description: 'OAuth service unavailable' }, { status: 503 });
  }

  let body: any;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'invalid_request', error_description: 'Invalid JSON body' }, { status: 400 });
  }

  const {
    clientId,
    redirectUri,
    scope = 'openid profile email',
    state = '',
    codeChallenge,
    codeChallengeMethod,
    action, // 'approve' | 'deny'
  } = body;

  if (!clientId || !redirectUri) {
    return NextResponse.json({ error: 'invalid_request', error_description: 'clientId and redirectUri are required' }, { status: 400 });
  }

  const client = await clientService.getClient(clientId);
  if (!client || !clientService.validateRedirectUri(client, redirectUri)) {
    return NextResponse.json({ error: 'invalid_request', error_description: 'Invalid client or redirect URI' }, { status: 400 });
  }

  if (action === 'deny') {
    const targetUrl = new URL(redirectUri);
    targetUrl.searchParams.set('error', 'access_denied');
    if (state) targetUrl.searchParams.set('state', state);
    return NextResponse.json({ redirectUrl: targetUrl.toString() });
  }

  const requestedScopes = scope.split(' ').filter(Boolean);

  // Grant persistent consent
  await consentService.grantConsent(
    tenantCtx.userId,
    clientId,
    tenantCtx.workspaceId,
    requestedScopes,
  );

  // Issue single-use authorization code
  const code = await codeService.createAuthorizationCode({
    clientId,
    userId: tenantCtx.userId,
    workspaceId: tenantCtx.workspaceId,
    redirectUri,
    scope,
    codeChallenge,
    codeChallengeMethod,
  });

  const targetUrl = new URL(redirectUri);
  targetUrl.searchParams.set('code', code);
  if (state) targetUrl.searchParams.set('state', state);

  return NextResponse.json({ redirectUrl: targetUrl.toString() });
}
