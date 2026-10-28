import { NextResponse } from 'next/server';
import { OAuthClientAuthorizationError, OAuthClientRegistrationError, SUPPORTED_SCOPES } from '@debo/auth';
import type { OAuthClientRegistration } from '@debo/auth';
import { readBoundedJsonBody } from '@/lib/bounded-json';
import { getOAuthClientService, resolveTenantContext } from '@/lib/auth';
import { rejectCrossOriginSessionMutation } from '@/lib/csrf';

const MAX_BODY_BYTES = 16 * 1024;
const MAX_NAME_LENGTH = 100;
const MAX_DESCRIPTION_LENGTH = 500;
const MAX_URL_LENGTH = 2048;
const MAX_REDIRECT_URIS = 10;
const PRIVATE_HEADERS: Record<string, string> = {
  'Cache-Control': 'no-store',
  Pragma: 'no-cache',
  'X-Content-Type-Options': 'nosniff',
};

type RegistrationInput = Omit<OAuthClientRegistration, 'workspaceId' | 'ownerUserId'>;
type ParseRegistrationResult =
  | { ok: true; value: RegistrationInput }
  | { ok: false; error: string };

function privateJson(body: unknown, init: ResponseInit = {}) {
  const headers = new Headers(init.headers);
  for (const [name, value] of Object.entries(PRIVATE_HEADERS)) headers.set(name, value);
  return NextResponse.json(body, { ...init, headers });
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function statusCodeFromError(error: unknown): number | undefined {
  if (!error || typeof error !== 'object') return undefined;
  const value = (error as { statusCode?: unknown }).statusCode;
  return typeof value === 'number' && Number.isInteger(value) ? value : undefined;
}

function authFailure(error: unknown) {
  const candidate = statusCodeFromError(error);
  const status = candidate === 401 || candidate === 403 || candidate === 429 || candidate === 503
    ? candidate
    : 503;
  const message = status === 401
    ? 'Authentication required'
    : status === 403
      ? 'Insufficient permissions'
      : status === 429
        ? 'Too many requests'
        : 'Authentication service unavailable';
  return privateJson({ error: message }, { status });
}

function safeClient(value: unknown): unknown {
  if (!isRecord(value)) return value;
  const result: Record<string, unknown> = { ...value };
  delete result.secretHash;
  return result;
}

function optionalText(
  body: Record<string, unknown>,
  key: string,
  maxLength: number,
): { ok: true; value?: string } | { ok: false; error: string } {
  const raw = body[key];
  if (raw === undefined) return { ok: true };
  if (typeof raw !== 'string') return { ok: false, error: key + ' must be a string' };
  const value = raw.trim();
  if (value.length > maxLength) {
    return { ok: false, error: key + ' must not exceed ' + maxLength + ' characters' };
  }
  return value ? { ok: true, value } : { ok: true };
}

function parseRegistrationBody(value: unknown): ParseRegistrationResult {
  if (!isRecord(value)) return { ok: false, error: 'A JSON object is required' };

  const allowedKeys = new Set([
    'name', 'description', 'logoUrl', 'websiteUrl', 'redirectUris', 'allowedScopes', 'isPublic',
  ]);
  if (Object.keys(value).some((key) => !allowedKeys.has(key))) {
    return { ok: false, error: 'Unexpected OAuth client registration field' };
  }

  if (typeof value.name !== 'string') {
    return { ok: false, error: 'name must be a string' };
  }
  const name = value.name.trim();
  if (!name || name.length > MAX_NAME_LENGTH) {
    return { ok: false, error: 'name must contain 1 to ' + MAX_NAME_LENGTH + ' characters' };
  }

  const descriptionResult = optionalText(value, 'description', MAX_DESCRIPTION_LENGTH);
  if (!descriptionResult.ok) return descriptionResult;
  const logoUrlResult = optionalText(value, 'logoUrl', MAX_URL_LENGTH);
  if (!logoUrlResult.ok) return logoUrlResult;
  const websiteUrlResult = optionalText(value, 'websiteUrl', MAX_URL_LENGTH);
  if (!websiteUrlResult.ok) return websiteUrlResult;

  if (!Array.isArray(value.redirectUris) ||
      value.redirectUris.length < 1 ||
      value.redirectUris.length > MAX_REDIRECT_URIS) {
    return { ok: false, error: 'redirectUris must contain 1 to ' + MAX_REDIRECT_URIS + ' entries' };
  }

  const redirectUris: string[] = [];
  for (const uri of value.redirectUris) {
    if (typeof uri !== 'string' || !uri || uri.length > MAX_URL_LENGTH || uri.trim() !== uri) {
      return { ok: false, error: 'Each redirect URI must be a non-empty, bounded string' };
    }
    redirectUris.push(uri);
  }
  if (new Set(redirectUris).size !== redirectUris.length) {
    return { ok: false, error: 'Duplicate redirect URIs are not allowed' };
  }

  let allowedScopes: string[] | undefined;
  if (value.allowedScopes !== undefined) {
    if (!Array.isArray(value.allowedScopes) || value.allowedScopes.length > SUPPORTED_SCOPES.length) {
      return { ok: false, error: 'allowedScopes must be an array of supported OAuth scopes' };
    }
    if (value.allowedScopes.some((scope) => typeof scope !== 'string')) {
      return { ok: false, error: 'Every OAuth scope must be a string' };
    }
    allowedScopes = value.allowedScopes as string[];
    if (new Set(allowedScopes).size !== allowedScopes.length) {
      return { ok: false, error: 'Duplicate OAuth scopes are not allowed' };
    }
    if (allowedScopes.some((scope) => !SUPPORTED_SCOPES.includes(scope as (typeof SUPPORTED_SCOPES)[number]))) {
      return { ok: false, error: 'Unsupported OAuth scope' };
    }
  }

  if (value.isPublic !== undefined && typeof value.isPublic !== 'boolean') {
    return { ok: false, error: 'isPublic must be a boolean' };
  }

  return {
    ok: true,
    value: {
      name,
      redirectUris,
      ...(descriptionResult.value ? { description: descriptionResult.value } : {}),
      ...(logoUrlResult.value ? { logoUrl: logoUrlResult.value } : {}),
      ...(websiteUrlResult.value ? { websiteUrl: websiteUrlResult.value } : {}),
      ...(allowedScopes !== undefined ? { allowedScopes } : {}),
      ...(value.isPublic !== undefined ? { isPublic: value.isPublic } : {}),
    },
  };
}

function safeClientService() {
  try {
    return getOAuthClientService();
  } catch {
    return null;
  }
}

export async function GET(request: Request) {
  let tenantCtx;
  try {
    tenantCtx = await resolveTenantContext(request, { requiredRole: 'member' });
  } catch (error) {
    return authFailure(error);
  }

  const clientService = safeClientService();
  if (!clientService) {
    return privateJson({ error: 'OAuth service unavailable' }, { status: 503 });
  }

  try {
    // OAuth applications are developer-owned. Workspace admins can audit all
    // registrations; ordinary members can only enumerate their own clients.
    const ownerUserId = tenantCtx.role === 'owner' || tenantCtx.role === 'admin'
      ? undefined
      : tenantCtx.userId;
    const clients = await clientService.listClients(tenantCtx.workspaceId, ownerUserId);
    return privateJson({ clients: clients.map(safeClient) });
  } catch {
    return privateJson({ error: 'Unable to load OAuth clients' }, { status: 503 });
  }
}

export async function POST(request: Request) {
  let tenantCtx;
  try {
    const csrfResponse = rejectCrossOriginSessionMutation(request);
    if (csrfResponse) return csrfResponse;
    tenantCtx = await resolveTenantContext(request, { requiredRole: 'member' });
  } catch (error) {
    return authFailure(error);
  }

  const clientService = safeClientService();
  if (!clientService) {
    return privateJson({ error: 'OAuth service unavailable' }, { status: 503 });
  }

  const contentType = (request.headers.get('content-type') || '').split(';', 1)[0]!.trim().toLowerCase();
  if (contentType !== 'application/json') {
    return privateJson({ error: 'Content-Type must be application/json' }, { status: 415 });
  }

  const bodyResult = await readBoundedJsonBody(request, MAX_BODY_BYTES, 'OAuth client registration');
  if (!bodyResult.ok) {
    return privateJson({ error: bodyResult.error, code: bodyResult.code }, { status: bodyResult.status });
  }

  const parsed = parseRegistrationBody(bodyResult.value);
  if (!parsed.ok) {
    return privateJson({ error: parsed.error }, { status: 400 });
  }

  try {
    const result = await clientService.registerClient({
      ...parsed.value,
      workspaceId: tenantCtx.workspaceId,
      ownerUserId: tenantCtx.userId,
    });
    return privateJson({
      client: safeClient(result.client),
      ...(result.clientSecret ? { clientSecret: result.clientSecret } : {}),
    }, { status: 201 });
  } catch (error) {
    if (error instanceof OAuthClientAuthorizationError) {
      return privateJson({ error: 'Insufficient permissions' }, { status: 403 });
    }
    if (error instanceof OAuthClientRegistrationError) {
      return privateJson({ error: error.message }, { status: 400 });
    }
    return privateJson({ error: 'OAuth client registration failed' }, { status: 503 });
  }
}

export async function DELETE(request: Request) {
  let tenantCtx;
  try {
    const csrfResponse = rejectCrossOriginSessionMutation(request);
    if (csrfResponse) return csrfResponse;
    tenantCtx = await resolveTenantContext(request, { requiredRole: 'admin' });
  } catch (error) {
    return authFailure(error);
  }

  const url = new URL(request.url);
  const clientIds = url.searchParams.getAll('clientId');
  const clientId = clientIds[0];
  if (clientIds.length !== 1 || !clientId || !/^client_[A-Za-z0-9_-]{1,128}$/.test(clientId)) {
    return privateJson({ error: 'Exactly one valid clientId is required' }, { status: 400 });
  }

  const clientService = safeClientService();
  if (!clientService) {
    return privateJson({ error: 'OAuth service unavailable' }, { status: 503 });
  }

  try {
    const deleted = await clientService.deleteClient(clientId, tenantCtx.workspaceId, tenantCtx.userId);
    if (!deleted) {
      return privateJson({ error: 'OAuth client not found or not manageable' }, { status: 404 });
    }
    return privateJson({ success: true });
  } catch {
    return privateJson({ error: 'Unable to delete OAuth client' }, { status: 503 });
  }
}
