import { describe, expect, it } from 'bun:test';
import { DegradedMemoryProvider, MemoryService } from '@debo/memory';
import { ForbiddenError, TenantMismatchError } from '@debo/types';
import { createDeboAgentGraph, createInitialAgentState } from '../src/graph';
import { DurableCheckpointRequiredError, MemoryCheckpointer, resolveAgentCheckpointer } from '../src/checkpointer';
import { isNeonConnectionString, NeonAgentCheckpointer } from '../src/neon-checkpointer';
import { validateNode } from '../src/nodes/validate';
import { AgentState } from '../src/state';

describe('@debo/agent StateGraph runtime', () => {
  it('fails closed outside explicit development/test runtimes', () => {
    expect(() => resolveAgentCheckpointer(undefined, 'production')).toThrow(DurableCheckpointRequiredError);
    expect(() => resolveAgentCheckpointer(new MemoryCheckpointer(), 'production')).toThrow(DurableCheckpointRequiredError);
    expect(() => resolveAgentCheckpointer(
      { durability: 'durable' } as unknown as import('../src/checkpointer').AgentCheckpointer,
      'production',
    )).toThrow(DurableCheckpointRequiredError);
    expect(() => resolveAgentCheckpointer(undefined, 'staging')).toThrow(DurableCheckpointRequiredError);
    expect(resolveAgentCheckpointer(undefined, 'test')).toBeInstanceOf(MemoryCheckpointer);
    expect(resolveAgentCheckpointer(undefined, 'development')).toBeInstanceOf(MemoryCheckpointer);
  });

  it('validates Neon URLs but does not treat snapshot storage as a production LangGraph saver', () => {
    const connectionString = 'postgresql://debo_user:debo_password@ep-test-123.us-east-2.aws.neon.tech/debo?sslmode=require';
    expect(isNeonConnectionString(connectionString)).toBe(true);
    expect(isNeonConnectionString('postgres://localhost:5432/debo')).toBe(false);
    expect(isNeonConnectionString('https://ep-test-123.us-east-2.aws.neon.tech/debo')).toBe(false);

    const neon = new NeonAgentCheckpointer(connectionString);
    expect(resolveAgentCheckpointer(neon, 'test')).toBe(neon);
    expect(() => resolveAgentCheckpointer(neon, 'production')).toThrow(DurableCheckpointRequiredError);
  });

  it('executes full graph pipeline: plan -> retrieve -> reason -> validate -> respond', async () => {
    const memoryService = new MemoryService(new DegradedMemoryProvider());
    await memoryService.remember(
      { workspaceId: 'ws_agent_test', userId: 'usr_alice', role: 'member' },
      { content: 'Project Debo was architected on October 4, 2026.' },
    );

    const graph = createDeboAgentGraph(memoryService);
    const initialState = createInitialAgentState({
      workspaceId: 'ws_agent_test',
      userId: 'usr_alice',
      query: 'When was Debo architected?',
    });

    const finalState = await graph.invoke(initialState);

    expect(finalState.stepCount).toBeGreaterThan(0);
    expect(finalState.plan.length).toBeGreaterThan(0);
    expect(finalState.retrievedChunks.length).toBe(1);
    expect(finalState.citations.length).toBe(1);
    expect(finalState.citations[0]?.verified).toBe(true);
    expect(finalState.messages.length).toBe(2);
    expect(finalState.messages[1]?.role).toBe('assistant');
    expect(finalState.messages[1]?.content).toContain(
      'Project Debo was architected on October 4, 2026.',
    );
  });

  it('citation gate strips hallucinated references and appends disclaimer if confidence is low', async () => {
    const mockState: AgentState = {
      threadId: 'th_test',
      workspaceId: 'ws_test',
      userId: 'usr_test',
      messages: [],
      query: 'test',
      plan: [],
      retrievedChunks: [{ id: 'chunk_real', content: 'Real retrieved memory.' }],
      citations: [
        {
          chunkId: 'chunk_real',
          claim: 'Real',
          quote: 'Real retrieved memory.',
          verified: false,
          confidence: 1.0,
        },
      ],
      pendingApproval: null,
      finalResponse:
        'This fact is true [^chunk_real], but this other fact is fake [^chunk_hallucinated] and another [^chunk_fake2].',
      stepCount: 3,
      isInterrupted: false,
      disclaimerAppended: false,
    };

    const validatedPatch = await validateNode(mockState);
    expect(validatedPatch.finalResponse).toBeDefined();
    // One unresolvable citation invalidates the whole answer, rather than
    // stripping citation tags and leaving the claim looking authoritative.
    expect(validatedPatch.finalResponse).toContain('withholding it');
    expect(validatedPatch.finalResponse).not.toContain('This fact is true');
    expect(validatedPatch.citations).toEqual([]);
    expect(validatedPatch.disclaimerAppended).toBe(true);
  });

  it('fails closed for sensitive intents without synthesizing pending approvals', async () => {
    const memoryService = new MemoryService(new DegradedMemoryProvider());
    const graph = createDeboAgentGraph(memoryService);
    const sensitiveQueries = [
      'Please delete repo SH20RAJ/debo right now',
      'Please send email to the team',
    ];

    for (const query of sensitiveQueries) {
      const initialState = createInitialAgentState({
        workspaceId: 'ws_agent_test',
        userId: 'usr_alice',
        query,
      });
      const state = await graph.invoke(initialState);

      expect(state.isInterrupted).toBe(false);
      expect(state.pendingApproval).toBeNull();
      expect(state.finalResponse).toContain('This action is unavailable');
      expect(state.finalResponse).toContain('No action was executed.');
      expect(state.messages[state.messages.length - 1]?.content).toContain('No action was executed.');

      const saved = await graph.getCheckpointer().getLatest(state.workspaceId, state.userId, state.threadId);
      expect(saved?.isInterrupted).toBe(false);
      expect(saved?.pendingApproval).toBeNull();
      await expect(
        graph.resumeWithApproval(state.threadId, state.workspaceId, state.userId, 'appr_v1.fake.payload'),
      ).rejects.toThrow(/not currently paused on approval/);
    }
  });

  it('enforces tenant boundary on checkpointer state and history', async () => {
    const memoryService = new MemoryService(new DegradedMemoryProvider());
    const graph = createDeboAgentGraph(memoryService);

    const initialState = createInitialAgentState({
      workspaceId: 'ws_company_a',
      userId: 'usr_alice',
      query: 'Secret strategy',
    });

    const completedState = await graph.invoke(initialState);
    const checkpointer = graph.getCheckpointer();

    // Access from legitimate workspace succeeds.
    const originalQuery = completedState.query;
    const latest = await checkpointer.getLatest('ws_company_a', 'usr_alice', completedState.threadId);
    expect(latest?.threadId).toBe(completedState.threadId);
    if (!latest) throw new Error('Expected a checkpoint for the legitimate workspace');

    // Returned snapshots are defensive copies, not mutable references to stored state.
    latest.query = 'mutated by caller';
    expect((await checkpointer.getLatest('ws_company_a', 'usr_alice', completedState.threadId))?.query).toBe(
      originalQuery,
    );

    const history = await checkpointer.getHistory('ws_company_a', 'usr_alice', completedState.threadId);
    expect(history.length).toBeGreaterThan(0);
    history[0]!.state.query = 'mutated through history';
    history[0]!.workspaceId = 'ws_company_b';
    expect((await checkpointer.getLatest('ws_company_a', 'usr_alice', completedState.threadId))?.query).toBe(
      originalQuery,
    );
    expect((await checkpointer.getHistory('ws_company_a', 'usr_alice', completedState.threadId))[0]?.workspaceId).toBe(
      'ws_company_a',
    );

    // Neither cross-workspace reads nor writes may reuse the thread.
    await expect(checkpointer.getLatest('ws_company_b', 'usr_alice', completedState.threadId)).rejects.toThrow(
      TenantMismatchError,
    );
    await expect(checkpointer.getHistory('ws_company_b', 'usr_alice', completedState.threadId)).rejects.toThrow(
      TenantMismatchError,
    );
    await expect(
      checkpointer.save({ ...completedState, workspaceId: 'ws_company_b' }),
    ).rejects.toThrow(TenantMismatchError);

    await expect(checkpointer.getLatest('ws_company_a', 'usr_bob', completedState.threadId)).rejects.toThrow(ForbiddenError);
    await expect(checkpointer.getHistory('ws_company_a', 'usr_bob', completedState.threadId)).rejects.toThrow(ForbiddenError);
    await expect(checkpointer.save({ ...completedState, userId: 'usr_bob' })).rejects.toThrow(ForbiddenError);
  });
});
