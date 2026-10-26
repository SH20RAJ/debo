import { describe, expect, it } from 'bun:test';
import { findExactSpan } from '../src/verifier';

describe('citation source offsets with Unicode', () => {
  it('returns offsets into the original string when lowercasing would expand earlier characters', () => {
    const source = 'İ is a dotted capital I; the supported source phrase remains here.';
    const quote = 'the supported source phrase remains here';
    const span = findExactSpan(source, quote);

    expect(span.found).toBe(true);
    expect(source.slice(span.startChar!, span.endChar!)).toBe(quote);
  });

  it('preserves original offsets when the matched quote differs by case', () => {
    const source = 'İ HEADER — Neon PostgreSQL is the canonical store.';
    const quote = 'neon postgresql is the canonical store';
    const span = findExactSpan(source, quote);

    expect(span.found).toBe(true);
    expect(span.startChar).toBe(source.indexOf('Neon PostgreSQL'));
    expect(source.slice(span.startChar!, span.endChar!).toLowerCase()).toBe(quote);
  });

  it('fails closed for invalid minimum quote lengths and non-string runtime inputs', () => {
    expect(findExactSpan('source phrase', 'source phrase', { minQuoteLength: 0 }).found).toBe(false);
    expect(findExactSpan('source phrase', 'source phrase', { minQuoteLength: Number.NaN }).found).toBe(false);
    expect(findExactSpan('source phrase', 123 as unknown as string).found).toBe(false);
  });
});
