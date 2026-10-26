import { NextResponse } from 'next/server';
import { apiErrorResponse } from '@/lib/api-error';
import { readBoundedJsonBody } from '@/lib/bounded-json';
import { isApiKeyScope } from '@debo/auth';

const MAX_BODY_BYTES = 16 * 1024;
const MAX_NAME_LENGTH = 100;
const MAX_SCOPE_COUNT = 20;
const MAX_SCOPE_LENGTH = 64;
const MAX_EXPIRY_DAYS = 3650;

const PRIVATE_HEADERS: Record<string, string> = {
  'Cache-Control': 'no-store',
  Pragma: 'no-cache',
  'X-Content-Type-Options': 'nosniff',
};

export function withPrivateApiKeyHeaders(response: Response): Response {
  const headers = new Headers(response.headers);
  for (const [name, value] of Object.entries(PRIVATE_HEADERS)) headers.set(name, value);
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

export function privateApiKeyJson(body: unknown, init: ResponseInit = {}): Response {
  return withPrivateApiKeyHeaders(NextResponse.json(body, init));
}

export function privateApiKeyError(error: unknown, operation: string): Response {
  return withPrivateApiKeyHeaders(apiErrorResponse(error, operation));
}

export function invalidApiKeyInput(error: string): Response {
  return privateApiKeyJson({ error, code: 'INVALID_REQUEST' }, { status: 400 });
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function hasOnlyKeys(body: Record<string, unknown>, allowed: readonly string[]): boolean {
  return Object.keys(body).every((key) => allowed.includes(key));
}

export type ApiKeyObjectBodyResult =
  | { ok: true; value: Record<string, unknown> }
  | { ok: false; response: Response };

export async function readApiKeyObjectBody(
  request: Request,
  allowEmpty = false,
): Promise<ApiKeyObjectBodyResult> {
  const contentType = request.headers.get('content-type');
  const mediaType = contentType?.split(';', 1)[0]?.trim().toLowerCase();

  if (allowEmpty && request.body === null) {
    const contentLength = request.headers.get('content-length');
    if (contentLength === null || contentLength === '0') {
      if (mediaType && mediaType !== 'application/json') {
        return {
          ok: false,
          response: privateApiKeyJson(
            { error: 'Content-Type must be application/json', code: 'UNSUPPORTED_MEDIA_TYPE' },
            { status: 415 },
          ),
        };
      }
      return { ok: true, value: {} };
    }
  }

  if (mediaType !== 'application/json') {
    return {
      ok: false,
      response: privateApiKeyJson(
        { error: 'Content-Type must be application/json', code: 'UNSUPPORTED_MEDIA_TYPE' },
        { status: 415 },
      ),
    };
  }

  const parsed = await readBoundedJsonBody(request, MAX_BODY_BYTES, 'API key request');
  if (!parsed.ok) {
    return {
      ok: false,
      response: privateApiKeyJson(
        { error: parsed.error, code: parsed.code },
        { status: parsed.status },
      ),
    };
  }

  if (!isRecord(parsed.value)) {
    return {
      ok: false,
      response: invalidApiKeyInput('Request body must be a JSON object.'),
    };
  }

  return { ok: true, value: parsed.value };
}

function normalizeName(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const name = value.trim();
  if (!name || name.length > MAX_NAME_LENGTH || /[\u0000-\u001f\u007f]/.test(name)) return null;
  return name;
}

function normalizeScopes(value: unknown, allowEmpty: boolean): string[] | undefined | null {
  if (value === undefined) return undefined;
  if (
    !Array.isArray(value) ||
    value.length > MAX_SCOPE_COUNT ||
    (!allowEmpty && value.length === 0)
  ) {
    return null;
  }

  const scopes: string[] = [];
  for (const scope of value) {
    if (
      typeof scope !== 'string' ||
      !isApiKeyScope(scope) ||
      scope.length === 0 ||
      scope.length > MAX_SCOPE_LENGTH ||
      scope.trim() !== scope ||
      /\s/.test(scope)
    ) {
      return null;
    }
    scopes.push(scope);
  }

  return new Set(scopes).size === scopes.length ? scopes : null;
}

function normalizeExpiryDays(value: unknown): number | undefined | null {
  if (value === undefined) return undefined;
  if (
    typeof value !== 'number' ||
    !Number.isSafeInteger(value) ||
    value < 1 ||
    value > MAX_EXPIRY_DAYS
  ) {
    return null;
  }
  return value;
}

export type ApiKeyInputResult<T> =
  | { ok: true; value: T }
  | { ok: false; error: string };

export interface CreateApiKeyRouteInput {
  name: string;
  scopes?: string[];
  expiresInDays?: number;
}

export function parseApiKeyCreateInput(
  body: Record<string, unknown>,
): ApiKeyInputResult<CreateApiKeyRouteInput> {
  if (!hasOnlyKeys(body, ['name', 'scopes', 'expiresInDays'])) {
    return { ok: false, error: 'Unsupported API key registration field.' };
  }

  const name = body.name === undefined ? 'New API Key' : normalizeName(body.name);
  if (!name) {
    return { ok: false, error: 'name must be a non-empty string of at most 100 characters.' };
  }

  const scopes = normalizeScopes(body.scopes, false);
  if (scopes === null) {
    return {
      ok: false,
      error: 'scopes must contain 1-20 unique supported values: read, write, memory.read, memory.write.',
    };
  }

  const expiresInDays = normalizeExpiryDays(body.expiresInDays);
  if (expiresInDays === null) {
    return { ok: false, error: 'expiresInDays must be an integer between 1 and 3650.' };
  }

  const value: CreateApiKeyRouteInput = { name };
  if (scopes !== undefined) value.scopes = scopes;
  if (expiresInDays !== undefined) value.expiresInDays = expiresInDays;
  return { ok: true, value };
}

export interface UpdateApiKeyRouteInput {
  name?: string;
  enabled?: boolean;
  scopes?: string[];
}

export function parseApiKeyUpdateInput(
  body: Record<string, unknown>,
): ApiKeyInputResult<UpdateApiKeyRouteInput> {
  if (!hasOnlyKeys(body, ['name', 'enabled', 'scopes'])) {
    return { ok: false, error: 'Unsupported API key update field.' };
  }
  if (Object.keys(body).length === 0) {
    return { ok: false, error: 'At least one API key field must be updated.' };
  }

  const value: UpdateApiKeyRouteInput = {};
  if (Object.prototype.hasOwnProperty.call(body, 'name')) {
    const name = normalizeName(body.name);
    if (!name) {
      return { ok: false, error: 'name must be a non-empty string of at most 100 characters.' };
    }
    value.name = name;
  }
  if (Object.prototype.hasOwnProperty.call(body, 'enabled')) {
    if (typeof body.enabled !== 'boolean') {
      return { ok: false, error: 'enabled must be a boolean.' };
    }
    value.enabled = body.enabled;
  }
  if (Object.prototype.hasOwnProperty.call(body, 'scopes')) {
    const scopes = normalizeScopes(body.scopes, true);
    if (scopes === null || scopes === undefined) {
      return {
        ok: false,
        error: 'scopes must be an array of at most 20 unique supported values: read, write, memory.read, memory.write.',
      };
    }
    value.scopes = scopes;
  }

  return { ok: true, value };
}

export function parseApiKeyRotationInput(
  body: Record<string, unknown>,
): ApiKeyInputResult<{ expiresInDays?: number }> {
  if (!hasOnlyKeys(body, ['expiresInDays'])) {
    return { ok: false, error: 'Unsupported API key rotation field.' };
  }
  const expiresInDays = normalizeExpiryDays(body.expiresInDays);
  if (expiresInDays === null) {
    return { ok: false, error: 'expiresInDays must be an integer between 1 and 3650.' };
  }
  return {
    ok: true,
    value: expiresInDays === undefined ? {} : { expiresInDays },
  };
}

export function validApiKeyId(id: string): boolean {
  return id.length > 0 && id.length <= 128 && id.trim() === id;
}
