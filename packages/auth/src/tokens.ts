import type { TenantContext, TenantRole } from '@debo/types';
import { ROLE_HIERARCHY } from '@debo/permissions';
import { hmacSha256Hex, timingSafeEqualStrings } from './hash';

export interface SignedTokenPayload {
  workspaceId: string;
  userId: string;
  role: TenantRole;
  exp?: number;
  iat?: number;
}

const MIN_SECRET_BYTES = 32;
const MAX_TOKEN_TTL_MS = 15 * 60 * 1000;
const FUTURE_CLOCK_SKEW_MS = 60_000;
const MAX_SIGNED_TOKEN_LENGTH = 8_192;
const VALID_ROLES: readonly TenantRole[] = Object.keys(ROLE_HIERARCHY) as TenantRole[];
const EXPECTED_PAYLOAD_KEYS = ['exp', 'iat', 'role', 'userId', 'workspaceId'];

function hasStrongSecret(secret: string): boolean {
  return typeof secret === 'string' && new TextEncoder().encode(secret).byteLength >= MIN_SECRET_BYTES;
}

function isNonEmptyBoundedString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0 && value.length <= 256;
}

function isTenantRole(value: unknown): value is TenantRole {
  return typeof value === 'string' && VALID_ROLES.includes(value as TenantRole);
}

function base64UrlEncode(str: string): string {
  const bytes = new TextEncoder().encode(str);
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]!);
  }
  return btoa(binary)
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

function base64UrlDecode(str: string): string {
  let base64 = str.replace(/-/g, '+').replace(/_/g, '/');
  while (base64.length % 4) {
    base64 += '=';
  }
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

/**
 * Issues a short-lived HMAC-SHA256 envelope.
 * The issuer must first resolve the user and workspace from canonical identity data.
 */
export async function createSignedToken(
  payload: SignedTokenPayload,
  secret: string,
): Promise<string> {
  if (!hasStrongSecret(secret)) {
    throw new Error('Signed token secret must contain at least 32 UTF-8 bytes');
  }
  if (!isNonEmptyBoundedString(payload.workspaceId) || !isNonEmptyBoundedString(payload.userId)) {
    throw new Error('SignedTokenPayload requires bounded, non-empty workspaceId and userId');
  }
  if (!isTenantRole(payload.role)) {
    throw new Error('SignedTokenPayload requires a valid role');
  }

  const now = Date.now();
  const issuedAt = payload.iat ?? now;
  const expiresAt = payload.exp ?? issuedAt + MAX_TOKEN_TTL_MS;
  if (
    !Number.isSafeInteger(issuedAt) ||
    !Number.isSafeInteger(expiresAt) ||
    issuedAt > now + FUTURE_CLOCK_SKEW_MS ||
    expiresAt <= now ||
    expiresAt <= issuedAt ||
    expiresAt - issuedAt > MAX_TOKEN_TTL_MS
  ) {
    throw new Error('Signed token lifetime must be valid and no longer than 15 minutes');
  }

  // Construct the exact claim set; never serialize arbitrary caller-owned extra properties.
  const body = JSON.stringify({
    workspaceId: payload.workspaceId,
    userId: payload.userId,
    role: payload.role,
    iat: issuedAt,
    exp: expiresAt,
  });
  const encodedPayload = base64UrlEncode(body);
  const signature = await hmacSha256Hex(secret, encodedPayload);
  return `debo_tok_${encodedPayload}.${signature}`;
}

/**
 * Verifies the HMAC envelope only. Callers MUST resolve current canonical membership
 * and derive the role from that source before treating the claims as authenticated.
 */
export async function verifySignedToken(
  tokenOrHeader: string,
  secret: string,
): Promise<TenantContext | null> {
  if (!hasStrongSecret(secret) || typeof tokenOrHeader !== 'string') {
    return null;
  }

  const bearerMatch = tokenOrHeader.match(/^Bearer\s+(.+)$/i);
  const rawToken = (bearerMatch?.[1] ?? tokenOrHeader).trim();
  if (
    rawToken.length > MAX_SIGNED_TOKEN_LENGTH ||
    !rawToken.startsWith('debo_tok_')
  ) {
    return null;
  }

  const withoutPrefix = rawToken.slice('debo_tok_'.length);
  const dotIndex = withoutPrefix.indexOf('.');
  if (dotIndex === -1 || dotIndex !== withoutPrefix.lastIndexOf('.')) {
    return null;
  }

  const encodedPayload = withoutPrefix.slice(0, dotIndex);
  const signature = withoutPrefix.slice(dotIndex + 1);
  if (
    !/^[A-Za-z0-9_-]+$/.test(encodedPayload) ||
    !/^[a-f0-9]{64}$/.test(signature)
  ) {
    return null;
  }

  const expectedSig = await hmacSha256Hex(secret, encodedPayload);
  if (!timingSafeEqualStrings(signature, expectedSig)) {
    return null;
  }

  try {
    const jsonStr = base64UrlDecode(encodedPayload);
    const decoded = JSON.parse(jsonStr) as Record<string, unknown>;
    const actualKeys = Object.keys(decoded).sort();
    if (
      actualKeys.length !== EXPECTED_PAYLOAD_KEYS.length ||
      actualKeys.some((key, index) => key !== EXPECTED_PAYLOAD_KEYS[index])
    ) {
      return null;
    }

    if (
      !isNonEmptyBoundedString(decoded.workspaceId) ||
      !isNonEmptyBoundedString(decoded.userId) ||
      !isTenantRole(decoded.role) ||
      typeof decoded.iat !== 'number' ||
      !Number.isSafeInteger(decoded.iat) ||
      typeof decoded.exp !== 'number' ||
      !Number.isSafeInteger(decoded.exp)
    ) {
      return null;
    }

    const now = Date.now();
    if (
      decoded.iat > now + FUTURE_CLOCK_SKEW_MS ||
      decoded.exp <= now ||
      decoded.exp <= decoded.iat ||
      decoded.exp - decoded.iat > MAX_TOKEN_TTL_MS
    ) {
      return null;
    }

    return {
      workspaceId: decoded.workspaceId,
      userId: decoded.userId,
      role: decoded.role,
    };
  } catch {
    return null;
  }
}
