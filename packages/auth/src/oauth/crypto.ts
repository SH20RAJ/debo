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


export interface OAuthPublicSigningJwk {
  kty: 'RSA';
  use: 'sig';
  kid: string;
  alg: 'RS256';
  n: string;
  e: string;
}

function pemToPkcs8Bytes(pem: string): Uint8Array {
  const normalized = pem.replace(/\\n/g, '\n');
  const match = normalized.match(/-----BEGIN PRIVATE KEY-----([\s\S]+?)-----END PRIVATE KEY-----/);
  if (!match || !match[1]) throw new Error('OAuth signing key must be a PKCS#8 PRIVATE KEY PEM');
  const encoded = match[1].replace(/\s+/g, '');
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(encoded)) throw new Error('OAuth signing key PEM contains invalid base64');
  const binary = atob(encoded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

export async function signRs256Jwt(
  payload: Record<string, unknown>,
  privateKeyPem: string,
  keyId: string,
): Promise<string> {
  if (!privateKeyPem.trim() || !keyId) throw new Error('OAuth RS256 signing configuration is missing');
  const header = { alg: 'RS256', typ: 'JWT', kid: keyId };
  const encodedHeader = base64UrlEncode(new TextEncoder().encode(JSON.stringify(header)));
  const encodedPayload = base64UrlEncode(new TextEncoder().encode(JSON.stringify(payload)));
  const signingInput = encodedHeader + '.' + encodedPayload;
  const key = await crypto.subtle.importKey(
    'pkcs8',
    pemToPkcs8Bytes(privateKeyPem) as unknown as BufferSource,
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const signature = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, new TextEncoder().encode(signingInput));
  return signingInput + '.' + base64UrlEncode(new Uint8Array(signature));
}

export async function verifyRs256Jwt<T extends Record<string, unknown>>(
  token: string,
  publicJwk: OAuthPublicSigningJwk,
): Promise<T | null> {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const [part0, part1, part2] = parts;
    if (!part0 || !part1 || !part2) return null;
    const header = JSON.parse(new TextDecoder().decode(base64UrlDecode(part0))) as Record<string, unknown>;
    if (header.alg !== 'RS256' || header.kid !== publicJwk.kid || header.typ !== 'JWT') return null;
    const payload = JSON.parse(new TextDecoder().decode(base64UrlDecode(part1))) as Record<string, unknown>;
    if (!payload || Array.isArray(payload)) return null;
    const nowSeconds = Math.floor(Date.now() / 1000);
    if (typeof payload.exp !== 'number' || payload.exp <= nowSeconds) return null;
    if (typeof payload.iat !== 'number' || payload.iat > nowSeconds + 60) return null;
    if (typeof payload.iss !== 'string' || typeof payload.sub !== 'string' || typeof payload.aud !== 'string') return null;
    const key = await crypto.subtle.importKey(
      'jwk',
      { kty: 'RSA', n: publicJwk.n, e: publicJwk.e, alg: 'RS256', use: 'sig', ext: true } as JsonWebKey,
      { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
      false,
      ['verify'],
    );
    const valid = await crypto.subtle.verify(
      'RSASSA-PKCS1-v1_5',
      key,
      base64UrlDecode(part2) as unknown as BufferSource,
      new TextEncoder().encode(part0 + '.' + part1),
    );
    return valid ? payload as T : null;
  } catch {
    return null;
  }
}

let cachedRs256Validation: {
  privateKeyPem: string;
  publicJwkFingerprint: string;
  result: Promise<boolean>;
} | null = null;

export function validateRs256KeyPair(
  privateKeyPem: string,
  publicJwk: OAuthPublicSigningJwk,
): Promise<boolean> {
  const publicJwkFingerprint = [publicJwk.kty, publicJwk.kid, publicJwk.n, publicJwk.e].join('|');
  if (
    cachedRs256Validation &&
    cachedRs256Validation.privateKeyPem === privateKeyPem &&
    cachedRs256Validation.publicJwkFingerprint === publicJwkFingerprint
  ) {
    return cachedRs256Validation.result;
  }
  const result = (async () => {
    try {
      const now = Math.floor(Date.now() / 1000);
      const probe = await signRs256Jwt(
        { iss: 'debo-key-check', sub: 'debo-key-check', aud: 'debo-key-check', iat: now, exp: now + 60 },
        privateKeyPem,
        publicJwk.kid,
      );
      return (await verifyRs256Jwt(probe, publicJwk)) !== null;
    } catch {
      return false;
    }
  })();
  cachedRs256Validation = { privateKeyPem, publicJwkFingerprint, result };
  return result;
}
