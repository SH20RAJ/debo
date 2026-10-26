import { claimsMatchQuotedText, verifyCitationAgainstChunk } from '@debo/citations';
import { AgentState, CitationAssertion } from '../state';

const UNVERIFIED_ANSWER =
  "I couldn't verify this answer against the exact saved source text, so I'm withholding it rather than presenting an unsupported claim. Try a narrower query or open the saved source directly.";

const ALLOWED_SOURCE_INTROS = [
  'I found these relevant notes in your saved context:',
  'Relevant saved context:',
  'Relevant records from your saved context:',
  'Here is what your notes say:',
  "Looking back at what you've saved:",
] as const;

function isCanonicalExcerptResponse(
  response: string,
  chunkIds: string[],
  assertions: CitationAssertion[],
): boolean {
  if (chunkIds.length === 0 || chunkIds.length !== assertions.length) return false;
  if (chunkIds.some((id, index) => assertions[index]?.chunkId !== id)) return false;

  const excerpts: string[] = [];
  for (let index = 0; index < chunkIds.length; index += 1) {
    const assertion = assertions[index];
    if (!assertion || !claimsMatchQuotedText(assertion.claim, assertion.quote)) return false;
    excerpts.push(assertion.quote + ' [^' + assertion.chunkId + ']');
  }

  const normalizedResponse = response.trim();
  return ALLOWED_SOURCE_INTROS.some(intro =>
    [false, true].some(bullets => {
      const rows = excerpts.map(excerpt => bullets ? '- ' + excerpt : excerpt);
      const separator = bullets ? '\n' : '\n\n';
      return normalizedResponse === intro + '\n\n' + rows.join(separator);
    })
  );
}

export async function validateNode(state: AgentState): Promise<Partial<AgentState>> {
  if (!state.finalResponse) {
    return { stepCount: state.stepCount + 1 };
  }

  const chunkMap = new Map<string, string>();
  for (const chunk of state.retrievedChunks) {
    if (typeof chunk.id === 'string' && typeof chunk.content === 'string') {
      chunkMap.set(chunk.id, chunk.content);
    }
  }

  const backslash = String.fromCharCode(92);
  const citationRegex = new RegExp(backslash + '[' + backslash + '^([a-zA-Z0-9_-]+)' + backslash + ']', 'g');
  const foundChunkIds: string[] = [];
  let match: RegExpExecArray | null;
  while ((match = citationRegex.exec(state.finalResponse)) !== null) {
    foundChunkIds.push(match[1]!);
  }

  if (
    foundChunkIds.length === 0 &&
    (state.citations.length > 0 || state.finalResponse.includes('[^'))
  ) {
    return {
      finalResponse: UNVERIFIED_ANSWER,
      citations: [],
      disclaimerAppended: true,
      stepCount: state.stepCount + 1,
    };
  }

  const updatedCitations: CitationAssertion[] = [];
  for (const chunkId of foundChunkIds) {
    const chunkContent = chunkMap.get(chunkId);
    const assertion = state.citations.find(item => item.chunkId === chunkId);
    if (!chunkContent || !assertion || typeof assertion.quote !== 'string') {
      return {
        finalResponse: UNVERIFIED_ANSWER,
        citations: [],
        disclaimerAppended: true,
        stepCount: state.stepCount + 1,
      };
    }

    const verification = verifyCitationAgainstChunk(assertion.quote, chunkContent);
    if (!verification.valid || !claimsMatchQuotedText(assertion.claim, assertion.quote)) {
      return {
        finalResponse: UNVERIFIED_ANSWER,
        citations: [],
        disclaimerAppended: true,
        stepCount: state.stepCount + 1,
      };
    }

    updatedCitations.push({
      ...assertion,
      verified: true,
      confidence: verification.confidence,
    });
  }

  // The current agent is intentionally excerpt-based, not an LLM paraphraser.
  // Accept only that exact, source-excerpt template. A marker attached to any
  // extra or paraphrased prose does not establish support for that prose.
  if (foundChunkIds.length > 0 && !isCanonicalExcerptResponse(state.finalResponse, foundChunkIds, updatedCitations)) {
    return {
      finalResponse: UNVERIFIED_ANSWER,
      citations: [],
      disclaimerAppended: true,
      stepCount: state.stepCount + 1,
    };
  }

  return {
    finalResponse: state.finalResponse.trim(),
    citations: updatedCitations,
    disclaimerAppended: state.disclaimerAppended,
    stepCount: state.stepCount + 1,
  };
}
