import { describe, expect, it } from 'bun:test';
import { DegradedMemoryProvider, MemoryService } from '@debo/memory';
import { ActionExecutor, type ActionAuthorizationRequest } from '../src/specialists/action-executor';
import { createSupervisorGraph } from '../src/specialists/supervisor';
import type { HandoffRequest } from '../src/specialists/types';
import type { RiskTier } from '../src/safety/approval';

const secretKey = 'test-only-secret-key-long-enough';
const context = { workspaceId: 'ws_action_test', userId: 'usr_action_test' };

function request(input: Record<string, unknown>): HandoffRequest {
  return {
    targetSpecialist: 'action_executor',
    reason: 'Action executor regression test',
    input,
    context,
  };
}

function executor(options: {
  toolHandlers?: Record<
    string,
    (params: Record<string, unknown>, context: { workspaceId: string; userId: string }) => Promise<unknown>
  >;
  toolRiskTiers?: Record<string, RiskTier>;
  authorizeAction?: (request: ActionAuthorizationRequest) => boolean | Promise<boolean>;
} = {}): ActionExecutor {
  return new ActionExecutor({ secretKey, ...options });
}

describe('ActionExecutor production safety', () => {
  it('never manufactures success for an unregistered handler or inherited object property', async () => {
    const result = await executor().execute(
      request({ toolName: 'toString', parameters: {}, riskTier: 'read' }),
    );

    expect(result.success).toBe(false);
    expect(result.output).toBeNull();
    expect(result.error).toContain('No registered server-side handler');
  });

  it('ignores caller-supplied risk and fails closed without trusted server risk metadata', async () => {
    let handlerCalls = 0;
    const result = await executor({
      toolHandlers: { lookup: async () => { handlerCalls += 1; return ['private']; } },
      authorizeAction: async () => true,
    }).execute(request({ toolName: 'lookup', parameters: {}, riskTier: 'read' }));

    expect(result.success).toBe(false);
    expect(result.error).toContain('No trusted server-side risk tier');
    expect(handlerCalls).toBe(0);
  });

  it('does not allow a caller risk downgrade or token-shaped string to authorize a destructive action', async () => {
    let handlerCalls = 0;
    const result = await executor({
      toolHandlers: { delete_resource: async () => { handlerCalls += 1; return { deleted: true }; } },
      toolRiskTiers: { delete_resource: 'destructive' },
      authorizeAction: async () => true,
    }).execute(request({
      toolName: 'delete_resource',
      parameters: { id: 'resource-1' },
      riskTier: 'read',
      approvalToken: 'appr_v1.forged.payload',
    }));

    expect(result.success).toBe(false);
    expect(result.requiresApproval).toBe(true);
    expect(result.pendingApproval).toBeUndefined();
    expect(result.error).toContain('durable server-owned approval issuance');
    expect(handlerCalls).toBe(0);
  });

  it('blocks write-capable tools until idempotent execution and audit are implemented', async () => {
    let handlerCalls = 0;
    const result = await executor({
      toolHandlers: { update_memory: async () => { handlerCalls += 1; return { updated: true }; } },
      toolRiskTiers: { update_memory: 'low' },
      authorizeAction: async () => true,
    }).execute(request({ toolName: 'update_memory', parameters: { id: 'memory-1' }, riskTier: 'read' }));

    expect(result.success).toBe(false);
    expect(result.error).toContain('idempotent executor');
    expect(handlerCalls).toBe(0);
  });

  it('runs a registered read handler only after the server-side authorizer allows it', async () => {
    const authorizationRequests: ActionAuthorizationRequest[] = [];
    let handlerCalls = 0;
    const result = await executor({
      toolHandlers: {
        lookup: async (params, handlerContext) => {
          handlerCalls += 1;
          return { query: params['query'], workspaceId: handlerContext.workspaceId };
        },
      },
      toolRiskTiers: { lookup: 'read' },
      authorizeAction: async input => {
        authorizationRequests.push(input);
        return true;
      },
    }).execute(request({ toolName: 'lookup', parameters: { query: 'hello' }, riskTier: 'destructive' }));

    expect(result.success).toBe(true);
    expect(handlerCalls).toBe(1);
    expect(authorizationRequests[0]?.riskTier).toBe('read');
    expect(authorizationRequests[0]?.workspaceId).toBe(context.workspaceId);
    expect((result.output as { toolName: string }).toolName).toBe('lookup');
  });

  it('does not execute even a read handler when no canonical authorizer is configured', async () => {
    let handlerCalls = 0;
    const result = await executor({
      toolHandlers: { lookup: async () => { handlerCalls += 1; return []; } },
      toolRiskTiers: { lookup: 'read' },
    }).execute(request({ toolName: 'lookup', parameters: {} }));

    expect(result.success).toBe(false);
    expect(result.error).toContain('No server-side authorization policy');
    expect(handlerCalls).toBe(0);
  });

  it('rejects unsafe parameter shapes and does not expose raw handler exceptions as success', async () => {
    let handlerCalls = 0;
    const safeExecutor = executor({
      toolHandlers: {
        lookup: async () => { handlerCalls += 1; throw new Error('provider token=must-not-leak'); },
      },
      toolRiskTiers: { lookup: 'read' },
      authorizeAction: async () => true,
    });

    const malformed = await safeExecutor.execute(request({ toolName: 'lookup', parameters: [] }));
    expect(malformed.success).toBe(false);
    expect(malformed.error).toContain('plain JSON object');
    expect(handlerCalls).toBe(0);

    const unsafeKeys = await safeExecutor.execute(
      request({ toolName: 'lookup', parameters: JSON.parse('{"constructor":{"prototype":{"polluted":true}}}') as Record<string, unknown> }),
    );
    expect(unsafeKeys.success).toBe(false);
    expect(unsafeKeys.error).toContain('safe-keyed');
    expect(handlerCalls).toBe(0);

    const failedHandler = await safeExecutor.execute(request({ toolName: 'lookup', parameters: {} }));
    expect(failedHandler.success).toBe(false);
    expect(failedHandler.error).toContain('no successful completion');
    expect(failedHandler.error).not.toContain('provider token');
    expect(handlerCalls).toBe(1);
  });

  it('rejects accessors, toJSON hooks, and over-budget values before authorization or execution', async () => {
    let getterCalls = 0;
    let toJSONCalls = 0;
    let handlerCalls = 0;
    let authorizationCalls = 0;
    const safeExecutor = executor({
      toolHandlers: { lookup: async () => { handlerCalls += 1; return ['private']; } },
      toolRiskTiers: { lookup: 'read' },
      authorizeAction: async () => { authorizationCalls += 1; return true; },
    });

    const accessorParameters: Record<string, unknown> = {};
    Object.defineProperty(accessorParameters, 'query', {
      enumerable: true,
      get() {
        getterCalls += 1;
        return 'must-not-be-read';
      },
    });
    const accessorResult = await safeExecutor.execute(
      request({ toolName: 'lookup', parameters: accessorParameters }),
    );

    const hookParameters = {
      query: 'hello',
      toJSON() {
        toJSONCalls += 1;
        return { query: 'must-not-run' };
      },
    };
    const hookResult = await safeExecutor.execute(
      request({ toolName: 'lookup', parameters: hookParameters }),
    );
    const oversizedResult = await safeExecutor.execute(
      request({ toolName: 'lookup', parameters: { query: 'x'.repeat(256 * 1024 + 1) } }),
    );
    const cyclic: Record<string, unknown> = {};
    cyclic['self'] = cyclic;
    const cyclicResult = await safeExecutor.execute(
      request({ toolName: 'lookup', parameters: cyclic }),
    );
    const accessorArray = new Array(1);
    Object.defineProperty(accessorArray, 0, {
      enumerable: true,
      configurable: true,
      get() {
        getterCalls += 1;
        return 'must-not-be-read';
      },
    });
    const accessorArrayResult = await safeExecutor.execute(
      request({ toolName: 'lookup', parameters: { values: accessorArray } }),
    );

    for (const result of [accessorResult, hookResult, oversizedResult, cyclicResult, accessorArrayResult]) {
      expect(result.success).toBe(false);
      expect(result.output).toBeNull();
    }
    expect(getterCalls).toBe(0);
    expect(toJSONCalls).toBe(0);
    expect(authorizationCalls).toBe(0);
    expect(handlerCalls).toBe(0);
  });

  it('rejects Proxy traps and request-envelope accessors before authorization or execution', async () => {
    let getterCalls = 0;
    let proxyTrapCalls = 0;
    let authorizationCalls = 0;
    let handlerCalls = 0;
    const safeExecutor = executor({
      toolHandlers: { lookup: async () => { handlerCalls += 1; return { ok: true }; } },
      toolRiskTiers: { lookup: 'read' },
      authorizeAction: async () => { authorizationCalls += 1; return true; },
    });

    const accessorRequest = Object.defineProperty({}, 'input', {
      enumerable: true,
      get() {
        getterCalls += 1;
        return { toolName: 'lookup', parameters: {} };
      },
    });
    const accessorInput = Object.defineProperty({ parameters: {} }, 'toolName', {
      enumerable: true,
      get() {
        getterCalls += 1;
        return 'lookup';
      },
    });
    const accessorContext = Object.defineProperty({ userId: context.userId }, 'workspaceId', {
      enumerable: true,
      get() {
        getterCalls += 1;
        return context.workspaceId;
      },
    });
    const proxyTrap = () => {
      proxyTrapCalls += 1;
      throw new Error('proxy trap must not execute');
    };
    const proxyInput = new Proxy({ toolName: 'lookup', parameters: {} }, {
      get: proxyTrap,
      getPrototypeOf: proxyTrap,
      ownKeys: proxyTrap,
      getOwnPropertyDescriptor: proxyTrap,
    });
    const proxyParameters = new Proxy({}, {
      get: proxyTrap,
      getPrototypeOf: proxyTrap,
      ownKeys: proxyTrap,
      getOwnPropertyDescriptor: proxyTrap,
    });

    const results = [
      await safeExecutor.execute(accessorRequest as unknown as HandoffRequest),
      await safeExecutor.execute({ ...request({}), input: accessorInput as Record<string, unknown> }),
      await safeExecutor.execute({ ...request({}), context: accessorContext as HandoffRequest['context'] }),
      await safeExecutor.execute({ ...request({}), input: proxyInput as Record<string, unknown> }),
      await safeExecutor.execute(request({ toolName: 'lookup', parameters: proxyParameters })),
    ];

    for (const result of results) {
      expect(result.success).toBe(false);
      expect(result.output).toBeNull();
    }
    expect(getterCalls).toBe(0);
    expect(proxyTrapCalls).toBe(0);
    expect(authorizationCalls).toBe(0);
    expect(handlerCalls).toBe(0);
  });

  it('keeps supervisor copy truthful when an action cannot execute', async () => {
    const graph = createSupervisorGraph({
      memoryService: new MemoryService(new DegradedMemoryProvider()),
      secretKey,
    });

    const state = await graph.invoke({
      goal: 'Please delete repo SH20RAJ/debo',
      workspaceId: context.workspaceId,
      userId: context.userId,
    });

    expect(state.finalResponse).toContain('Action was not executed.');
    expect(state.finalResponse).toContain('No registered server-side handler');
    expect(state.finalResponse).not.toContain('Action Executed:');
    expect(state.pendingApproval).toBeNull();
    expect(state.isInterrupted).toBe(false);
    expect(state.haltReason).toBe('action_failed');
  });

  it('does not resume a pending action from a token alone', async () => {
    const graph = createSupervisorGraph({
      memoryService: new MemoryService(new DegradedMemoryProvider()),
      secretKey,
    });

    await expect(graph.resumeWithApproval('missing-thread', context.workspaceId, 'appr_v1.fake.fake'))
      .rejects.toThrow(/Approval resumption is disabled/);
  });
});
