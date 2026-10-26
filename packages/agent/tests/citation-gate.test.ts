import { describe, expect, it } from 'bun:test';
import { validateNode } from '../src/nodes/validate';
import { createInitialAgentState } from '../src/state';

describe('agent citation gate fails closed when a claim is not the quoted source text', () => {
  it('withholds the whole answer instead of leaving an unsupported claim after removing its marker', async () => {
    const state = {
      ...createInitialAgentState({ workspaceId: 'wsp_test', userId: 'usr_test', query: 'What happened?' }),
      retrievedChunks: [{ id: 'chunk_1', content: 'The meeting was held on Monday.' }],
      citations: [{
        chunkId: 'chunk_1',
        claim: 'The CEO resigned on Friday.',
        quote: 'The meeting was held on Monday.',
        verified: false,
        confidence: 0.9,
      }],
      finalResponse: 'The CEO resigned on Friday. [^chunk_1]',
    };

    const result = await validateNode(state);
    expect(result.citations).toEqual([]);
    expect(result.finalResponse).toContain('withholding it');
    expect(result.finalResponse).not.toContain('The CEO resigned on Friday');
    expect(result.disclaimerAppended).toBe(true);
  });

  it('keeps a source excerpt when claim and quote match exactly', async () => {
    const state = {
      ...createInitialAgentState({ workspaceId: 'wsp_test', userId: 'usr_test', query: 'What happened?' }),
      retrievedChunks: [{ id: 'chunk_1', content: 'The meeting was held on Monday.' }],
      citations: [{
        chunkId: 'chunk_1',
        claim: 'The meeting was held on Monday.',
        quote: 'The meeting was held on Monday.',
        verified: false,
        confidence: 0,
      }],
      finalResponse: 'Relevant saved context:\n\nThe meeting was held on Monday. [^chunk_1]',
    };

    const result = await validateNode(state);
    expect(result.finalResponse).toContain('The meeting was held on Monday.');
    expect(result.citations).toHaveLength(1);
    expect(result.citations[0]?.verified).toBe(true);
  });

  it('withholds free-form uncited prose instead of treating it as verified', async () => {
    const state = {
      ...createInitialAgentState({ workspaceId: 'wsp_test', userId: 'usr_test', query: 'When was it?' }),
      retrievedChunks: [],
      citations: [],
      finalResponse: 'The meeting happened on Friday.',
    };

    const result = await validateNode(state);
    expect(result.finalResponse).toContain('withholding it');
    expect(result.citations).toEqual([]);
  });

  it('preserves an allowlisted no-result response without citations', async () => {
    const state = {
      ...createInitialAgentState({ workspaceId: 'wsp_test', userId: 'usr_test', query: 'What happened?' }),
      retrievedChunks: [],
      citations: [],
      finalResponse: 'No relevant saved memories found.',
    };

    const result = await validateNode(state);
    expect(result.finalResponse).toBe('No relevant saved memories found.');
    expect(result.citations).toEqual([]);
    expect(result.disclaimerAppended).toBe(false);
  });

  it('withholds a response with a citation marker that does not resolve to a retrieved chunk', async () => {
    const state = {
      ...createInitialAgentState({ workspaceId: 'wsp_test', userId: 'usr_test', query: 'What happened?' }),
      retrievedChunks: [],
      citations: [],
      finalResponse: 'Something happened. [^missing_chunk]',
    };

    const result = await validateNode(state);
    expect(result.finalResponse).toContain('withholding it');
    expect(result.citations).toEqual([]);
  });
});
