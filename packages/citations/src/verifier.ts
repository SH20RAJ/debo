import type { Citation, GroundedClaim, ProvenanceLocation } from '@debo/types';

export interface VerifyCitationOptions {
  minQuoteLength?: number;
  caseSensitive?: boolean;
}

export function findExactSpan(
  sourceText: string,
  quote: string,
  options: VerifyCitationOptions = {},
): { found: boolean; startChar?: number; endChar?: number } {
  if (typeof sourceText !== 'string' || typeof quote !== 'string') {
    return { found: false };
  }

  const minLen = options.minQuoteLength ?? 5;
  if (!Number.isSafeInteger(minLen) || minLen < 1) {
    return { found: false };
  }

  const cleanQuote = quote.trim();
  if (!cleanQuote || cleanQuote.length < minLen) {
    return { found: false };
  }

  // Search the original source so returned offsets always slice the original
  // string. Whole-source lowercasing can expand certain Unicode characters.
  let idx: number;
  if (options.caseSensitive) {
    idx = sourceText.indexOf(cleanQuote);
  } else {
    const slash = String.fromCharCode(92);
    const regexSpecial = new Set(['.', '*', '+', '?', '^', '$', '{', '}', '(', ')', '|', '[', ']', slash]);
    const escapedQuote = Array.from(cleanQuote, character =>
      regexSpecial.has(character) ? slash + character : character
    ).join('');
    const match = new RegExp(escapedQuote, 'iu').exec(sourceText);
    idx = match?.index ?? -1;
  }

  if (idx === -1) {
    return { found: false };
  }

  return {
    found: true,
    startChar: idx,
    endChar: idx + cleanQuote.length,
  };
}

/**
 * Conservative claim-to-quote guard. Exact quote presence proves only that the
 * quoted words exist in a source; it does not prove that a paraphrased claim is
 * entailed. Until a separately evaluated entailment model exists, accept only
 * whitespace/case-normalized verbatim equivalence.
 */
export function claimsMatchQuotedText(claim: unknown, quote: unknown): boolean {
  if (typeof claim !== 'string' || typeof quote !== 'string') return false;
  const normalize = (value: string) =>
    value.normalize('NFKC').replace(/\\s+/gu, ' ').trim().toLowerCase();
  const normalizedClaim = normalize(claim);
  const normalizedQuote = normalize(quote);
  return normalizedClaim.length > 0 && normalizedClaim === normalizedQuote;
}

export function verifyCitationAgainstChunk(
  quote: string,
  chunkContent: string,
  baseProvenance: ProvenanceLocation = {},
): { valid: boolean; confidence: number; updatedProvenance: ProvenanceLocation } {
  const span = findExactSpan(chunkContent, quote);
  if (!span.found) {
    return {
      valid: false,
      confidence: 0,
      updatedProvenance: baseProvenance,
    };
  }

  return {
    valid: true,
    confidence: 1.0,
    updatedProvenance: {
      ...baseProvenance,
      startChar: span.startChar,
      endChar: span.endChar,
    },
  };
}

export function validateGroundedClaim(
  claim: string,
  citations: Citation[],
  sourceChunksMap: Map<string, string>, // chunkId -> text
): GroundedClaim {
  if (citations.length === 0) {
    return {
      claim,
      citations: [],
      supported: false,
      unsupportedReason: 'No citations provided for claim',
    };
  }

  const validatedCitations: Citation[] = [];

  for (const cit of citations) {
    if (!cit.chunkId || !sourceChunksMap.has(cit.chunkId)) {
      continue;
    }
    const chunkText = sourceChunksMap.get(cit.chunkId)!;
    const verification = verifyCitationAgainstChunk(cit.quote, chunkText, cit.provenance);

    if (verification.valid && claimsMatchQuotedText(claim, cit.quote)) {
      validatedCitations.push({
        ...cit,
        confidence: verification.confidence,
        provenance: verification.updatedProvenance,
      });
    }
  }

  if (validatedCitations.length === 0) {
    return {
      claim,
      citations: [],
      supported: false,
      unsupportedReason: citations.some(cit => {
        const chunk = cit.chunkId ? sourceChunksMap.get(cit.chunkId) : undefined;
        return chunk !== undefined && verifyCitationAgainstChunk(cit.quote, chunk).valid;
      })
        ? 'The quoted text exists in a source, but the claim is not a whitespace/case-normalized verbatim match. Semantic entailment has not been verified.'
        : 'All citations failed source grounding verification (hallucinated or missing quotes)',
    };
  }

  return {
    claim,
    citations: validatedCitations,
    supported: true,
  };
}
