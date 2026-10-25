import { timingSafeEqualStrings } from '../hash';

export function base64UrlEncode(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]!);
  }
  return btoa(binary)
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

export function base64UrlDecode(str: string): Uint8Array {
  let base64 = str.replace(/-/g, '+').replace(/_/g, '/');
  while (base64.length % 4) {
    base64 += '=';
  }
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export function generateRandomToken(prefix: string, byteLength = 32): string {
  const bytes = new Uint8Array(byteLength);
  crypto.getRandomValues(bytes);
  let hex = '';
  for (let i = 0; i < bytes.length; i++) {
    hex += bytes[i]!.toString(16).padStart(2, '0');
  }
  return prefix ? `${prefix}${hex}` : hex;
}

/**
 * Verifies RFC 7636 PKCE Challenge:
 * code_challenge = base64url(SHA256(code_verifier))
 */
export async function verifyPkceChallenge(
  verifier: string,
  challenge: string,
  method = 'S256',
): Promise<boolean> {
  if (method !== 'S256') {
    return false;
  }
  if (!verifier || !challenge) {
    return false;
  }

  const encoder = new TextEncoder();
  const verifierBytes = encoder.encode(verifier);
  const hashBuffer = await crypto.subtle.digest('SHA-256', verifierBytes);
  const computedChallenge = base64UrlEncode(new Uint8Array(hashBuffer));

  return timingSafeEqualStrings(computedChallenge, challenge);
}

/**
 * Signs a JWT using HMAC-SHA256 (HS256)
 */
export async function signJwt(
  payload: Record<string, unknown>,
  secret: string,
  headerOverride: Record<string, unknown> = {},
): Promise<string> {
  const encoder = new TextEncoder();
  const header = {
    alg: 'HS256',
    typ: 'JWT',
    ...headerOverride,
  };

  const headerB64 = base64UrlEncode(encoder.encode(JSON.stringify(header)));
  const payloadB64 = base64UrlEncode(encoder.encode(JSON.stringify(payload)));
  const dataToSign = `${headerB64}.${payloadB64}`;

  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );

  const signatureBuffer = await crypto.subtle.sign(
    'HMAC',
    key,
    encoder.encode(dataToSign),
  );
  const signatureB64 = base64UrlEncode(new Uint8Array(signatureBuffer));

  return `${dataToSign}.${signatureB64}`;
}

/**
 * Verifies a JWT signed with HMAC-SHA256 (HS256)
 */
export async function verifyJwt<T = Record<string, unknown>>(
  jwt: string,
  secret: string,
): Promise<T | null> {
  const parts = jwt.split('.');
  if (parts.length !== 3) {
    return null;
  }

  const [headerB64, payloadB64, signatureB64] = parts;
  if (!headerB64 || !payloadB64 || !signatureB64) {
    return null;
  }

  const encoder = new TextEncoder();
  const dataToSign = `${headerB64}.${payloadB64}`;

  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['verify'],
  );

  try {
    const signatureBytes = base64UrlDecode(signatureB64);
    const isValid = await crypto.subtle.verify(
      'HMAC',
      key,
      signatureBytes as unknown as BufferSource,
      encoder.encode(dataToSign),
    );

    if (!isValid) {
      return null;
    }

    const payloadJson = new TextDecoder().decode(base64UrlDecode(payloadB64));
    const payload = JSON.parse(payloadJson) as Record<string, unknown>;

    // Expiry check
    if (typeof payload.exp === 'number' && payload.exp * 1000 <= Date.now()) {
      return null;
    }

    return payload as T;
  } catch {
    return null;
  }
}
