import { describe, expect, it } from 'bun:test';
import { createHmac } from 'node:crypto';
import { DegradedMemoryProvider, MemoryService } from '@debo/memory';
import { TenantMismatchError } from '@debo/types';
import { createDeboAgentGraph, createInitialAgentState } from '../src/graph';
import { createApprovalPayload, hashParameters, signApprovalToken, verifyApprovalToken } from '../src/safety/approval';
import { validateNode } from '../src/nodes/validate';
import { AgentState } from '../src/state';


const TEST_APPROVAL_SECRET = 'debo_test_approval_secret_with_more_than_32_chars';

describe('approval verifier secret configuration', () => {
  it('rejects correctly signed tokens when the signing secret is missing or too short', () => {
    const payload = createApprovalPayload({
      approvalId: 'appr_weak_secret_test',
      workspaceId: 'ws_weak_secret_test',
      userId: 'usr_weak_secret_test',
      toolName: 'delete_resource',
      riskTier: 'destructive',
      parameters: { target: 'all' },
    });
    const payloadB64 = Buffer.from(JSON.stringify(payload), 'utf-8').toString('base64url');

    for (const secret of ['', 'short']) {
      const signature = createHmac('sha256', secret).update(payloadB64).digest('base64url');
      const token = `appr_v1.${payloadB64}.${signature}`;
      expect(
        verifyApprovalToken(token, secret, {
          workspaceId: payload.workspaceId,
          userId: payload.userId,
          toolName: payload.toolName,
          riskTier: payload.riskTier,
          parameters: { target: 'all' },
        }).valid,
      ).toBe(false);
    }
  });
});

describe('approval parameter hashing', () => {
  it('canonicalizes nested key order and preserves __proto__ as a parameter key', () => {
    expect(hashParameters({ nested: { alpha: 1, beta: 2 } })).toBe(
      hashParameters({ nested: { beta: 2, alpha: 1 } }),
    );

    const withProto = JSON.parse('{"__proto__":{"target":"all"}}') as Record<string, unknown>;
    expect(hashParameters(withProto)).not.toBe(hashParameters({}));

    const token = signApprovalToken(
      createApprovalPayload({
        approvalId: 'appr_hash_test',
        workspaceId: 'ws_hash_test',
        userId: 'usr_hash_test',
        toolName: 'delete_resource',
        riskTier: 'destructive',
        parameters: {},
      }),
      TEST_APPROVAL_SECRET,
    );
    const verification = verifyApprovalToken(token, TEST_APPROVAL_SECRET, {
      workspaceId: 'ws_hash_test',
      userId: 'usr_hash_test',
      toolName: 'delete_resource',
      riskTier: 'destructive',
      parameters: withProto,
    });

    expect(verification.valid).toBe(false);
    expect(verification.reason).toContain('Parameters tampering');
  });
});

describe('@debo/agent StateGraph runtime', () => {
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
    // Hallucinated references should be stripped
    expect(validatedPatch.finalResponse).not.toContain('[^chunk_hallucinated]');
    expect(validatedPatch.finalResponse).not.toContain('[^chunk_fake2]');
    expect(validatedPatch.finalResponse).toContain('[^chunk_real]');
    // More than 50% invalid citations -> disclaimer appended
    expect(validatedPatch.disclaimerAppended).toBe(true);
    expect(validatedPatch.finalResponse).toContain(
      'Some details in this answer could not be fully grounded',
    );
  });

  it('interrupts destructive operations and resumes only with signed approval plus a real executor', async () => {
    const memoryService = new MemoryService(new DegradedMemoryProvider());
    const graph = createDeboAgentGraph(memoryService, {
      approvalSecret: TEST_APPROVAL_SECRET,
      consumeApproval: async () => true,
      executeApprovedAction: async ({ toolName, approvalId }) => `Executed ${toolName} (${approvalId})`,
    });

    const initialState = createInitialAgentState({
      workspaceId: 'ws_agent_test',
      userId: 'usr_alice',
      query: 'Please delete repo SH20RAJ/debo right now',
    });

    const pausedState = await graph.invoke(initialState);

    expect(pausedState.isInterrupted).toBe(true);
    expect(pausedState.pendingApproval).toBeDefined();
    expect(pausedState.pendingApproval?.riskTier).toBe('DESTRUCTIVE');
    expect(pausedState.pendingApproval?.toolName).toBe('delete_resource');

    const pending = pausedState.pendingApproval!;
    const approvalToken = signApprovalToken(
      createApprovalPayload({
        approvalId: pending.approvalId,
        workspaceId: pausedState.workspaceId,
        userId: pausedState.userId,
        toolName: pending.toolName,
        riskTier: 'destructive',
        parameters: pending.parameters,
      }),
      TEST_APPROVAL_SECRET,
    );

    const resumedState = await graph.resumeWithApproval(
      pausedState.threadId,
      pausedState.workspaceId,
      approvalToken,
    );

    expect(resumedState.isInterrupted).toBe(false);
    expect(resumedState.pendingApproval).toBeNull();
    expect(resumedState.finalResponse).toContain('Executed delete_resource');
    expect(resumedState.messages[resumedState.messages.length - 1]?.content).toContain('Executed delete_resource');
  });

  it('rejects fabricated approval strings without changing the paused state or running tools', async () => {
    const memoryService = new MemoryService(new DegradedMemoryProvider());
    let executed = false;
    const graph = createDeboAgentGraph(memoryService, {
      approvalSecret: TEST_APPROVAL_SECRET,
      executeApprovedAction: async () => {
        executed = true;
        return 'should not execute';
      },
    });
    const pausedState = await graph.invoke(createInitialAgentState({
      workspaceId: 'ws_agent_test',
      userId: 'usr_alice',
      query: 'Please delete repo SH20RAJ/debo right now',
    }));

    await expect(
      graph.resumeWithApproval(pausedState.threadId, pausedState.workspaceId, 'appr_signature_verified_123'),
    ).rejects.toThrow('Approval verification failed');

    const latest = await graph.getCheckpointer().getLatest(pausedState.workspaceId, pausedState.threadId);
    expect(latest?.isInterrupted).toBe(true);
    expect(executed).toBe(false);
  });

  it('does not synthesize action success when no executor is configured', async () => {
    const memoryService = new MemoryService(new DegradedMemoryProvider());
    const graph = createDeboAgentGraph(memoryService, { approvalSecret: TEST_APPROVAL_SECRET });
    const pausedState = await graph.invoke(createInitialAgentState({
      workspaceId: 'ws_agent_test',
      userId: 'usr_alice',
      query: 'Please delete repo SH20RAJ/debo right now',
    }));
    const pending = pausedState.pendingApproval!;

    const token = signApprovalToken(
      createApprovalPayload({
        approvalId: pending.approvalId,
        workspaceId: pausedState.workspaceId,
        userId: pausedState.userId,
        toolName: pending.toolName,
        riskTier: 'destructive',
        parameters: pending.parameters,
      }),
      TEST_APPROVAL_SECRET,
    );

    await expect(
      graph.resumeWithApproval(pausedState.threadId, pausedState.workspaceId, token),
    ).rejects.toThrow('Approved action executor is not configured');

    const latest = await graph.getCheckpointer().getLatest(pausedState.workspaceId, pausedState.threadId);
    expect(latest?.isInterrupted).toBe(true);
  });

  it('fails closed when no durable approval consumer is configured', async () => {
    const memoryService = new MemoryService(new DegradedMemoryProvider());
    let executed = false;
    const graph = createDeboAgentGraph(memoryService, {
      approvalSecret: TEST_APPROVAL_SECRET,
      executeApprovedAction: async () => {
        executed = true;
        return 'should not execute';
      },
    });
    const pausedState = await graph.invoke(createInitialAgentState({
      workspaceId: 'ws_agent_test',
      userId: 'usr_alice',
      query: 'Please delete repo SH20RAJ/debo right now',
    }));
    const pending = pausedState.pendingApproval!;

    const token = signApprovalToken(
      createApprovalPayload({
        approvalId: pending.approvalId,
        workspaceId: pausedState.workspaceId,
        userId: pausedState.userId,
        toolName: pending.toolName,
        riskTier: 'destructive',
        parameters: pending.parameters,
      }),
      TEST_APPROVAL_SECRET,
    );

    await expect(
      graph.resumeWithApproval(pausedState.threadId, pausedState.workspaceId, token),
    ).rejects.toThrow('Atomic durable approval consumer is not configured');

    expect(executed).toBe(false);
    const latest = await graph.getCheckpointer().getLatest(pausedState.workspaceId, pausedState.threadId);
    expect(latest?.isInterrupted).toBe(true);
  });

  it('executes at most once when concurrent resumes race to consume the same approval', async () => {
    const memoryService = new MemoryService(new DegradedMemoryProvider());
    let consumed = false;
    let consumeCalls = 0;
    let executions = 0;
    let releaseConsumers!: () => void;
    const bothConsumers = new Promise<void>(resolve => {
      releaseConsumers = resolve;
    });

    const graph = createDeboAgentGraph(memoryService, {
      approvalSecret: TEST_APPROVAL_SECRET,
      consumeApproval: async request => {
        expect(request.workspaceId).toBe('ws_agent_test');
        expect(request.userId).toBe('usr_alice');
        consumeCalls += 1;
        if (consumeCalls === 2) releaseConsumers();
        await bothConsumers;

        // Models a durable compare-and-set: only one concurrent claimant wins.
        if (consumed) return false;
        consumed = true;
        return true;
      },
      executeApprovedAction: async ({ approvalId }) => {
        executions += 1;
        return `Executed once (${approvalId})`;
      },
    });

    const pausedState = await graph.invoke(createInitialAgentState({
      workspaceId: 'ws_agent_test',
      userId: 'usr_alice',
      query: 'Please delete repo SH20RAJ/debo right now',
    }));
    const pending = pausedState.pendingApproval!;
    const token = signApprovalToken(
      createApprovalPayload({
        approvalId: pending.approvalId,
        workspaceId: pausedState.workspaceId,
        userId: pausedState.userId,
        toolName: pending.toolName,
        riskTier: 'destructive',
        parameters: pending.parameters,
      }),
      TEST_APPROVAL_SECRET,
    );

    const outcomes = await Promise.allSettled([
      graph.resumeWithApproval(pausedState.threadId, pausedState.workspaceId, token),
      graph.resumeWithApproval(pausedState.threadId, pausedState.workspaceId, token),
    ]);

    expect(consumeCalls).toBe(2);
    expect(outcomes.filter(outcome => outcome.status === 'fulfilled')).toHaveLength(1);
    expect(outcomes.filter(outcome => outcome.status === 'rejected')).toHaveLength(1);
    expect(executions).toBe(1);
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

    // Access from legitimate workspace succeeds
    const latest = await checkpointer.getLatest('ws_company_a', completedState.threadId);
    expect(latest?.threadId).toBe(completedState.threadId);

    // Cross-tenant access attempt from adversary workspace is rejected
    await expect(checkpointer.getLatest('ws_company_b', completedState.threadId)).rejects.toThrow(
      TenantMismatchError,
    );
  });
});
