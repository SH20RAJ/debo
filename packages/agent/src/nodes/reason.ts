import { normalizeAssistantPreferences } from '@debo/types';
import { AgentState, CitationAssertion, RetrievedChunk } from '../state';

const TONE_INTROS = {
  warm: 'I found these relevant notes in your saved context:',
  direct: 'Relevant saved context:',
  professional: 'Relevant records from your saved context:',
  casual: 'Here is what your notes say:',
  reflective: "Looking back at what you've saved:",
} as const;

const NO_MEMORY_RESPONSES = {
  warm: "I couldn't find a relevant memory for this yet. Try another phrasing or save a note first.",
  direct: 'No relevant saved memories found.',
  professional: 'No matching records were retrieved from your saved context.',
  casual: "I couldn't find anything matching in your notes yet.",
  reflective: "I don't see a matching memory in what you've saved so far.",
} as const;

function responseChunkLimit(length: 'concise' | 'balanced' | 'detailed'): number {
  if (length === 'concise') return 1;
  if (length === 'detailed') return 4;
  return 2;
}

function confidenceFromScore(score: number | undefined): number {
  if (typeof score !== 'number' || !Number.isFinite(score)) return 0;
  return Math.max(0, Math.min(1, score));
}

function buildGroundedExcerptResponse(
  chunks: RetrievedChunk[],
  preferences: ReturnType<typeof normalizeAssistantPreferences>,
): { finalResponse: string; citations: CitationAssertion[] } {
  const selected = chunks.slice(0, responseChunkLimit(preferences.responseLength));
  const excerpts = selected.map(chunk => {
    const exactExcerpt = chunk.content + ' [^' + chunk.id + ']';
    return preferences.format === 'bullets' ? '- ' + exactExcerpt : exactExcerpt;
  });
  const separator = preferences.format === 'bullets' ? '\n' : '\n\n';
  return {
    finalResponse: TONE_INTROS[preferences.tone] + '\n\n' + excerpts.join(separator),
    citations: selected.map(chunk => ({
      chunkId: chunk.id,
      claim: chunk.content,
      quote: chunk.content,
      verified: false,
      confidence: confidenceFromScore(chunk.score),
    })),
  };
}

export async function reasonNode(state: AgentState): Promise<Partial<AgentState>> {
  const query = state.query.toLowerCase();

  // Recognize sensitive intent deterministically, but never manufacture a pending
  // approval ID or imply that a durable approval record exists.
  if (
    query.includes('delete repo') ||
    query.includes('delete database') ||
    query.includes('purge') ||
    query.includes('drop table') ||
    query.includes('create issue') ||
    query.includes('send email')
  ) {
    return {
      finalResponse:
        'This action is unavailable until Debo has durable server-owned approval records, atomic one-time consumption, and a real idempotent executor. No action was executed.',
      citations: [],
      pendingApproval: null,
      isInterrupted: false,
      stepCount: state.stepCount + 1,
    };
  }

  const preferences = normalizeAssistantPreferences(state.assistantPreferences);
  if (state.retrievedChunks.length > 0) {
    const response = buildGroundedExcerptResponse(state.retrievedChunks, preferences);
    return {
      finalResponse: response.finalResponse,
      citations: response.citations,
      stepCount: state.stepCount + 1,
    };
  }
  return {
    finalResponse: NO_MEMORY_RESPONSES[preferences.tone],
    citations: [],
    stepCount: state.stepCount + 1,
  };
}
