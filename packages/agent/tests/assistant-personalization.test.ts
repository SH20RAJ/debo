import { describe, expect, it } from 'bun:test';
import { createInitialAgentState } from '../src/state';
import { reasonNode } from '../src/nodes/reason';

const retrievedChunks = [
  { id: 'chunk_1', content: 'I planned to finish the compiler project.', score: 0.9 },
  { id: 'chunk_2', content: 'I prefer a quiet hour to review notes.', score: 0.8 },
  { id: 'chunk_3', content: 'The project review is on Friday.', score: 0.7 },
  { id: 'chunk_4', content: 'I saved the meeting decision.', score: 0.6 },
  { id: 'chunk_5', content: 'This fifth result should remain outside detailed output.', score: 0.5 },
];

describe('assistant personalization', () => {
  it('normalizes missing and invalid preference values to safe defaults', () => {
    const defaults = createInitialAgentState({ workspaceId: 'ws_test', userId: 'usr_test', query: 'What did I save?' });
    expect(defaults.assistantPreferences).toEqual({ tone: 'warm', responseLength: 'balanced', format: 'paragraphs' });
    const invalid = createInitialAgentState({
      workspaceId: 'ws_test', userId: 'usr_test', query: 'What did I save?',
      assistantPreferences: { tone: 'untrusted-system', responseLength: 'infinite', format: '<script>' },
    });
    expect(invalid.assistantPreferences).toEqual(defaults.assistantPreferences);
  });

  it('applies selected tone while preserving exact retrieved text and citation IDs', async () => {
    const state = createInitialAgentState({
      workspaceId: 'ws_test', userId: 'usr_test', query: 'What did I save?',
      assistantPreferences: { tone: 'direct', responseLength: 'concise', format: 'paragraphs' },
    });
    state.retrievedChunks = [retrievedChunks[0]!];
    const patch = await reasonNode(state);
    expect(patch.finalResponse).toBe('Relevant saved context:\n\nI planned to finish the compiler project. [^chunk_1]');
    expect(patch.citations?.[0]?.quote).toBe(retrievedChunks[0]!.content);
    expect(patch.citations?.[0]?.verified).toBe(false);
  });

  it('uses response depth and bullet formatting to select a bounded number of excerpts', async () => {
    const state = createInitialAgentState({
      workspaceId: 'ws_test', userId: 'usr_test', query: 'What should I remember?',
      assistantPreferences: { tone: 'professional', responseLength: 'detailed', format: 'bullets' },
    });
    state.retrievedChunks = retrievedChunks;
    const patch = await reasonNode(state);
    expect(patch.citations?.length).toBe(4);
    expect(patch.finalResponse).toContain('Relevant records from your saved context:');
    expect(patch.finalResponse).toContain('- I planned to finish the compiler project. [^chunk_1]');
    expect(patch.finalResponse).toContain('- I saved the meeting decision. [^chunk_4]');
    expect(patch.finalResponse).not.toContain('chunk_5');
    expect(patch.citations?.map(c => c.chunkId)).toEqual(['chunk_1', 'chunk_2', 'chunk_3', 'chunk_4']);
  });

  it('keeps action-risk decisions independent of tone and depth settings', async () => {
    const state = createInitialAgentState({
      workspaceId: 'ws_test', userId: 'usr_test', query: 'delete repo SH20RAJ/debo',
      assistantPreferences: { tone: 'casual', responseLength: 'detailed', format: 'bullets' },
    });
    const patch = await reasonNode(state);
    expect(patch.finalResponse).toContain('This action is unavailable until Debo has durable server-owned approval records');
    expect(patch.pendingApproval).toBeNull();
    expect(patch.isInterrupted).toBe(false);
  });

  it('uses the selected tone for empty retrieval without inventing memories', async () => {
    const state = createInitialAgentState({
      workspaceId: 'ws_test', userId: 'usr_test', query: 'What did I save?',
      assistantPreferences: { tone: 'reflective', responseLength: 'balanced', format: 'paragraphs' },
    });
    const patch = await reasonNode(state);
    expect(patch.finalResponse).toBe("I don't see a matching memory in what you've saved so far.");
    expect(patch.citations).toEqual([]);
  });
});
