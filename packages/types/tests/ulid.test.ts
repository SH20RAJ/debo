import { describe, expect, it } from 'bun:test';
import { generateUlid, isValidPrefixedUlid, ULID_ALPHABET } from '../src/ulid';

describe('ULID Entity Identifier Generator', () => {
  it('generates raw ULID of exactly 26 characters using Crockford Base32', () => {
    const id = generateUlid();
    expect(id).toHaveLength(26);
    for (const char of id) {
      expect(ULID_ALPHABET).toContain(char);
    }
  });

  it('generates prefixed ULID conforming to entity contract (e.g. wsp_, wmb_, key_, jrn_)', () => {
    const wspId = generateUlid('wsp_');
    expect(wspId.startsWith('wsp_')).toBe(true);
    expect(wspId).toHaveLength(30); // 4 char prefix + 26 char ULID
    expect(isValidPrefixedUlid(wspId, 'wsp_')).toBe(true);

    const wmbId = generateUlid('wmb_');
    expect(wmbId.startsWith('wmb_')).toBe(true);
    expect(wmbId).toHaveLength(30);
    expect(isValidPrefixedUlid(wmbId, 'wmb_')).toBe(true);

    const keyId = generateUlid('key_');
    expect(keyId.startsWith('key_')).toBe(true);
    expect(keyId).toHaveLength(30);
    expect(isValidPrefixedUlid(keyId, 'key_')).toBe(true);
  });

  it('validates prefixed ULIDs and rejects malformed IDs', () => {
    const valid = generateUlid('wsp_');
    expect(isValidPrefixedUlid(valid, 'wsp_')).toBe(true);
    expect(isValidPrefixedUlid(valid, 'wmb_')).toBe(false); // wrong prefix
    expect(isValidPrefixedUlid(valid)).toBe(true); // prefix-agnostic check

    // Reject legacy timestamp + random base36 format
    expect(isValidPrefixedUlid('wsp_1730000000000_abc123', 'wsp_')).toBe(false);
    expect(isValidPrefixedUlid('invalid', 'wsp_')).toBe(false);
    expect(isValidPrefixedUlid('', 'wsp_')).toBe(false);
    expect(isValidPrefixedUlid('wsp_01HZX8N6', 'wsp_')).toBe(false); // too short

    // Reject 48-bit timestamp overflow (first character above 7)
    expect(isValidPrefixedUlid('wsp_80000000000000000000000000', 'wsp_')).toBe(false);
    expect(isValidPrefixedUlid('wsp_90000000000000000000000000', 'wsp_')).toBe(false);
    expect(isValidPrefixedUlid('wsp_A0000000000000000000000000', 'wsp_')).toBe(false);
    expect(isValidPrefixedUlid('wsp_Z0000000000000000000000000', 'wsp_')).toBe(false);
  });

  it('ensures collision resistance and timestamp monotonicity over 1,000 rapid iterations', async () => {
    const ids = new Set<string>();
    let prevTimestampPrefix = '';
    for (let i = 0; i < 1000; i++) {
      const id = generateUlid('wsp_');
      expect(ids.has(id)).toBe(false);
      ids.add(id);

      // Extract 10-char timestamp portion
      const currentTimestampPrefix = id.slice(4, 14);
      if (prevTimestampPrefix) {
        // Monotonicity: timestamp component must be non-decreasing
        expect(currentTimestampPrefix >= prevTimestampPrefix).toBe(true);
      }
      prevTimestampPrefix = currentTimestampPrefix;
    }
    expect(ids.size).toBe(1000);
  });
});
