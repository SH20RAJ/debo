import { claimsMatchQuotedText, verifyCitationAgainstChunk } from '@debo/citations';
import { AgentState, CitationAssertion } from '../state';

const UNVERIFIED_ANSWER =
  "I couldn't verify this answer against the exact saved source text, so I'm withholding it rather than presenting an unsupported claim. Try a narrower question or open the saved source directly.";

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

  const citationRegex = /\\[\\^([a-zA-Z0-9_-]+)\\]/g;
  const foundChunkIds: string[] = [];
  let match: RegExpExecArray | null;

  while ((match = citationRegex.exec(state.finalResponse)) !== null) {
    foundChunkIds.push(match[1]!);
  }

  // A cited answer is trusted only when every marker resolves to a retrieved
  // chunk, its quote exists in that chunk, and the claim itself is a conservative
  // verbatim match for the quote. Do not leave the surrounding claim in the
  // response after stripping a bad citation: that would turn an unsupported
  // statement into an apparently uncited answer.
  const updatedCitations: CitationAssertion[] = [];
  for (const chunkId of foundChunkIds) {
    const chunkContent = chunkMap.get(chunkId);
    const assertion = state.citations.find(item => item.chunkId === chunkId);
    const quote = assertion?.quote ?? chunkContent;

    if (!chunkContent || typeof quote !== 'string') {
      return {
        finalResponse: UNVERIFIED_ANSWER,
        citations: [],
        disclaimerAppended: true,
        stepCount: state.stepCount + 1,
      };
    }

    const verification = verifyCitationAgainstChunk(quote, chunkContent);
    const claim = assertion?.claim ?? quote;
    if (!verification.valid || !claimsMatchQuotedText(claim, quote)) {
      return {
        finalResponse: UNVERIFIED_ANSWER,
        citations: [],
        disclaimerAppended: true,
        stepCount: state.stepCount + 1,
      };
    }

    updatedCitations.push({
      chunkId,
      claim,
      quote,
      verified: true,
      confidence: verification.confidence,
    });
  }

  if (foundChunkIds.length === 0 && state.citations.length > 0) {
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
