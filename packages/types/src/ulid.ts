/**
 * Canonical Crockford Base32 alphabet for ULID encoding.
 * Excludes I, L, O, and U to avoid human transcription confusion.
 */
export const ULID_ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';

/**
 * Generates a cryptographically strong 26-character Crockford Base32 ULID.
 * Consists of:
 * - 48-bit timestamp (milliseconds since epoch) -> 10 Base32 characters
 * - 80-bit cryptographically secure randomness -> 16 Base32 characters
 * Total: exactly 26 characters.
 *
 * @param prefix Optional entity prefix (e.g., 'wsp_', 'wmb_', 'key_', 'jrn_').
 * @returns Prefixed ULID string, e.g. 'wsp_01HZX8N6...', or raw 26-char ULID if prefix omitted.
 */
export function generateUlid(prefix: string = ''): string {
  const randomBytes = crypto.getRandomValues(new Uint8Array(10));
  let randomValue = 0n;
  for (const byte of randomBytes) {
    randomValue = (randomValue << 8n) | BigInt(byte);
  }

  let value = (BigInt(Date.now()) << 80n) | randomValue;
  let encoded = '';
  for (let index = 0; index < 26; index += 1) {
    encoded = ULID_ALPHABET[Number(value & 31n)]! + encoded;
    value >>= 5n;
  }
  return prefix ? `${prefix}${encoded}` : encoded;
}

/**
 * Validates whether an identifier conforms to the prefixed 26-character ULID format.
 */
export function isValidPrefixedUlid(id: string, expectedPrefix?: string): boolean {
  if (!id || typeof id !== 'string') return false;
  let raw = id;
  if (expectedPrefix) {
    if (!id.startsWith(expectedPrefix)) return false;
    raw = id.slice(expectedPrefix.length);
  } else {
    const underscoreIndex = id.indexOf('_');
    if (underscoreIndex !== -1) {
      raw = id.slice(underscoreIndex + 1);
    }
  }
  if (raw.length !== 26) return false;
  // In Crockford Base32, a 48-bit UNIX timestamp fits in 10 characters where the highest character can only be 0-7 (no timestamp overflow).
  if (!'01234567'.includes(raw[0]!)) return false;
  for (let i = 0; i < raw.length; i++) {
    if (!ULID_ALPHABET.includes(raw[i]!)) return false;
  }
  return true;
}
