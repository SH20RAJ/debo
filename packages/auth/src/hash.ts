/**
 * Timing-safe crypto utilities for Debo authentication
 */

const MIN_AUTH_SECRET_BYTES = 32;

/**
 * Shared authentication-secret policy for Better Auth, signed bearer tokens,
 * and the MCP server: at least 32 UTF-8 bytes and no whitespace.
 */
export function isStrongAuthSecret(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    value.trim() === value &&
    !/\s/.test(value) &&
    new TextEncoder().encode(value).byteLength >= MIN_AUTH_SECRET_BYTES
  );
}

export async function sha256Hex(input: string): Promise<string> {
  const encoder = new TextEncoder();
  const data = encoder.encode(input);
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
}

export async function hmacSha256Hex(secret: string, message: string): Promise<string> {
  const encoder = new TextEncoder();
  const keyData = encoder.encode(secret);
  const cryptoKey = await crypto.subtle.importKey(
    'raw',
    keyData,
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const signature = await crypto.subtle.sign(
    'HMAC',
    cryptoKey,
    encoder.encode(message)
  );
  const hashArray = Array.from(new Uint8Array(signature));
  return hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
}

export function timingSafeEqualStrings(a: string, b: string): boolean {
  if (a.length !== b.length) {
    return false;
  }
  let mismatch = 0;
  for (let i = 0; i < a.length; i++) {
    mismatch |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return mismatch === 0;
}
