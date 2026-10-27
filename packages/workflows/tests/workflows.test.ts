import { describe, expect, it } from 'bun:test';
import {
  ConflictError,
  TenantMismatchError,
  UnauthorizedError,
  ValidationError,
} from '@debo/types';
import { createDeboEvent, DeboEventSchema, SourceCreatedPayload } from '../src/events';
import { cloneBoundedJsonRecord, TaskExecutor } from '../src/executor';
import { TaskContext, WorkflowTask } from '../src/task';
import { createTriggerDevTask } from '../src/trigger';

describe('@debo/workflows engine', () => {
  it('creates and validates standard DeboEvent envelope', () => {
    const event = createDeboEvent<SourceCreatedPayload>({
      name: 'source.created',
      workspaceId: 'ws_123',
      userId: 'usr_456',
      payload: {
        sourceId: 'src_789',
        storageKey: 'ws_123/src_789/doc.pdf',
        mimeType: 'application/pdf',
        byteSize: 1024,
      },
    });

    expect(event.eventId.startsWith('evt_')).toBe(true);
    expect(event.name).toBe('source.created');
    expect(event.workspaceId).toBe('ws_123');
    expect(event.userId).toBe('usr_456');
    expect(event.payload.byteSize).toBe(1024);

    const parsed = DeboEventSchema.safeParse(event);
    expect(parsed.success).toBe(true);
  });

  it('executes workflow tasks idempotently', async () => {
    const executor = new TaskExecutor();
    let executions = 0;

    const task: WorkflowTask<{ value: number }, { doubled: number }> = {
      id: 'math.double',
      run: async (_ctx: TaskContext, input: { value: number }) => {
        executions++;
        return { doubled: input.value * 2 };
      },
    };

    executor.registerTask(task);

    const res1 = await executor.execute({
      taskId: 'math.double',
      workspaceId: 'ws_123',
      idempotencyKey: 'math_key_1',
      input: { value: 10 },
    });

    expect(res1.doubled).toBe(20);
    expect(executions).toBe(1);

    // Replay with identical idempotencyKey
    const res2 = await executor.execute({
      taskId: 'math.double',
      workspaceId: 'ws_123',
      idempotencyKey: 'math_key_1',
      input: { value: 10 },
    });

    expect(res2.doubled).toBe(20);
    expect(executions).toBe(1); // Cached, no second execution
  });

  it('memoizes intermediate steps during workflow runs', async () => {
    const executor = new TaskExecutor();
    let stepCount = 0;

    const task: WorkflowTask<void, string> = {
      id: 'step.test',
      run: async (ctx: TaskContext) => {
        const step1 = await ctx.runStep('step_1', async () => {
          stepCount++;
          return 'value_1';
        });
        return step1;
      },
    };

    executor.registerTask(task);

    await executor.execute({
      taskId: 'step.test',
      workspaceId: 'ws_123',
      idempotencyKey: 'step_key_1',
      input: undefined,
    });

    expect(stepCount).toBe(1);
  });

  it('retries transient failures according to retry policy', async () => {
    const executor = new TaskExecutor();
    let attempts = 0;

    const task: WorkflowTask<void, string> = {
      id: 'retry.test',
      retryPolicy: {
        maxAttempts: 3,
        initialIntervalMs: 10,
        backoffFactor: 1.5,
        maxIntervalMs: 50,
      },
      run: async (_ctx: TaskContext) => {
        attempts++;
        if (attempts < 3) {
          throw new Error('Temporary network glitch');
        }
        return 'success_after_retries';
      },
    };

    executor.registerTask(task);

    const result = await executor.execute({
      taskId: 'retry.test',
      workspaceId: 'ws_123',
      idempotencyKey: 'retry_key_1',
      input: undefined,
    });

    expect(result).toBe('success_after_retries');
    expect(attempts).toBe(3);
  });

  it('does not mistake inherited object members for cached workflow steps', async () => {
    const executor = new TaskExecutor();
    let executions = 0;
    executor.registerTask({
      id: 'step.inherited',
      run: async (ctx: TaskContext) => {
        return ctx.runStep('toString', async () => {
          executions += 1;
          return { result: 'actual-step-result' };
        });
      },
    });

    const result = await executor.execute({
      taskId: 'step.inherited',
      workspaceId: 'ws_123',
      idempotencyKey: 'step_inherited_key',
      input: undefined,
    });
    expect(result).toEqual({ result: 'actual-step-result' });
    expect(executions).toBe(1);
  });

  it('rejects prototype-sensitive and malformed workflow step names before running the callback', async () => {
    const executor = new TaskExecutor();
    let executions = 0;
    executor.registerTask({
      id: 'step.name-validation',
      run: async (ctx: TaskContext) => {
        for (const stepName of ['__proto__', 'constructor', 'prototype', '', 'has space']) {
          await expect(ctx.runStep(stepName, async () => {
            executions += 1;
            return 'must-not-run';
          })).rejects.toThrow(ValidationError);
        }
        return 'done';
      },
    });

    await executor.execute({
      taskId: 'step.name-validation',
      workspaceId: 'ws_123',
      idempotencyKey: 'step_name_validation_key',
      input: undefined,
    });
    expect(executions).toBe(0);
  });

  it('executes compensations in reverse order on failure', async () => {
    const executor = new TaskExecutor();
    const compensatedSteps: string[] = [];

    const task: WorkflowTask<void, void> = {
      id: 'compensation.test',
      retryPolicy: {
        maxAttempts: 2,
        initialIntervalMs: 5,
        backoffFactor: 1,
        maxIntervalMs: 10,
      },
      run: async (ctx: TaskContext) => {
        ctx.registerCompensation(() => {
          compensatedSteps.push('cleanup_first_step');
        });

        ctx.registerCompensation(() => {
          compensatedSteps.push('cleanup_second_step');
        });

        throw new Error('Unrecoverable downstream crash');
      },
    };

    executor.registerTask(task);

    await expect(
      executor.execute({
        taskId: 'compensation.test',
        workspaceId: 'ws_123',
        idempotencyKey: 'comp_key_1',
        input: undefined,
      }),
    ).rejects.toThrow('failed after 2 attempts');

    // Compensations executed in reverse order
    expect(compensatedSteps).toEqual(['cleanup_second_step', 'cleanup_first_step']);

    const record = executor.getRunRecord('comp_key_1');
    expect(record?.status).toBe('COMPENSATED');
  });

  it('enforces tenant boundaries on workflow execution and prevents cross-tenant replay', async () => {
    const executor = new TaskExecutor();

    const task: WorkflowTask<void, string> = {
      id: 'tenant.test',
      run: async () => 'ok',
    };

    executor.registerTask(task);

    await expect(
      executor.execute({
        taskId: 'tenant.test',
        workspaceId: '',
        idempotencyKey: 'k1',
        input: undefined,
      }),
    ).rejects.toThrow(UnauthorizedError);

    // Initial execution under ws_A
    await executor.execute({
      taskId: 'tenant.test',
      workspaceId: 'ws_A',
      idempotencyKey: 'shared_key',
      input: undefined,
    });

    // Attempting replay under ws_B with same idempotency key must be rejected
    await expect(
      executor.execute({
        taskId: 'tenant.test',
        workspaceId: 'ws_B',
        idempotencyKey: 'shared_key',
        input: undefined,
      }),
    ).rejects.toThrow(TenantMismatchError);
  });

  it('createTriggerDevTask wraps workflow tasks into Trigger.dev 4.x task definitions', async () => {
    let executed = false;
    const taskDef: WorkflowTask<{ message: string }, { echo: string }> = {
      id: 'trigger.echo',
      retryPolicy: {
        maxAttempts: 3,
        initialIntervalMs: 200,
        backoffFactor: 2,
        maxIntervalMs: 2000,
      },
      run: async (ctx, input) => {
        executed = true;
        const step = await ctx.runStep('echo_step', async () => `Echo: ${input.message}`);
        return { echo: `${step} (ws: ${ctx.workspaceId})` };
      },
    };

    const triggerTask = createTriggerDevTask(taskDef);
    expect(triggerTask.id).toBe('trigger.echo');

    // Reject missing workspaceId
    await expect(
      (triggerTask as any).run(
        { workspaceId: '', idempotencyKey: 'k1', input: { message: 'hello' } },
        { ctx: { run: { id: 'run_1' }, attempt: { number: 1 } } },
      ),
    ).rejects.toThrow(UnauthorizedError);

    // Successful execution under valid workspace
    const result = await (triggerTask as any).run(
      { workspaceId: 'ws_prod', idempotencyKey: 'k2', input: { message: 'hello' } },
      { ctx: { run: { id: 'run_2' }, attempt: { number: 1 } } },
    );

    expect(executed).toBe(true);
    expect(result.echo).toBe('Echo: hello (ws: ws_prod)');
  });

  it('binds idempotency keys to workspace, user, task, and canonical input', async () => {
    const executor = new TaskExecutor();
    let primaryExecutions = 0;
    let alternateExecutions = 0;

    executor.registerTask({
      id: 'binding.primary',
      run: async (_ctx: TaskContext, input: { alpha: number; beta: number }) => {
        primaryExecutions += 1;
        return { total: input.alpha + input.beta };
      },
    });
    executor.registerTask({
      id: 'binding.alternate',
      run: async () => {
        alternateExecutions += 1;
        return { total: -1 };
      },
    });

    const first = await executor.execute({
      taskId: 'binding.primary',
      workspaceId: 'ws_123',
      userId: 'usr_alice',
      idempotencyKey: 'binding_key_1',
      input: { alpha: 1, beta: 2 },
    });
    const reordered = await executor.execute({
      taskId: 'binding.primary',
      workspaceId: 'ws_123',
      userId: 'usr_alice',
      idempotencyKey: 'binding_key_1',
      input: { beta: 2, alpha: 1 },
    });
    expect(reordered).toEqual(first);
    expect(primaryExecutions).toBe(1);

    await expect(
      executor.execute({
        taskId: 'binding.primary',
        workspaceId: 'ws_123',
        userId: 'usr_alice',
        idempotencyKey: 'binding_key_1',
        input: { alpha: 90, beta: 2 },
      }),
    ).rejects.toThrow(ConflictError);

    await expect(
      executor.execute({
        taskId: 'binding.primary',
        workspaceId: 'ws_123',
        userId: 'usr_bob',
        idempotencyKey: 'binding_key_1',
        input: { alpha: 1, beta: 2 },
      }),
    ).rejects.toThrow(ConflictError);

    await expect(
      executor.execute({
        taskId: 'binding.alternate',
        workspaceId: 'ws_123',
        userId: 'usr_alice',
        idempotencyKey: 'binding_key_1',
        input: { alpha: 1, beta: 2 },
      }),
    ).rejects.toThrow(ConflictError);

    expect(primaryExecutions).toBe(1);
    expect(alternateExecutions).toBe(0);
  });

  it('rejects invalid idempotency keys and non-JSON workflow input before execution', async () => {
    const executor = new TaskExecutor();
    let executions = 0;
    executor.registerTask({
      id: 'input.validation',
      run: async () => {
        executions += 1;
        return 'must not run';
      },
    });

    await expect(
      executor.execute({
        taskId: 'input.validation',
        workspaceId: 'ws_123',
        idempotencyKey: '',
        input: undefined,
      }),
    ).rejects.toThrow(ValidationError);

    const cyclic: Record<string, unknown> = {};
    cyclic['self'] = cyclic;
    await expect(
      executor.execute({
        taskId: 'input.validation',
        workspaceId: 'ws_123',
        idempotencyKey: 'input_validation_key',
        input: cyclic,
      }),
    ).rejects.toThrow(ValidationError);

    const oversizedAggregate = {
      first: 'a'.repeat(600_000),
      second: 'b'.repeat(600_000),
    };
    await expect(
      executor.execute({
        taskId: 'input.validation',
        workspaceId: 'ws_123',
        idempotencyKey: 'input_aggregate_key',
        input: oversizedAggregate,
      }),
    ).rejects.toThrow(ValidationError);

    expect(executions).toBe(0);
  });

  it('rejects array getters in workflow inputs without invoking them', async () => {
    const executor = new TaskExecutor();
    let executions = 0;
    let getterCalls = 0;
    executor.registerTask({
      id: 'input.array-accessor',
      run: async () => {
        executions += 1;
        return 'must not run';
      },
    });

    const hostile: unknown[] = [];
    Object.defineProperty(hostile, '0', {
      enumerable: true,
      configurable: true,
      get() {
        getterCalls += 1;
        return 'unexpected';
      },
    });
    hostile.length = 1;

    await expect(executor.execute({
      taskId: 'input.array-accessor',
      workspaceId: 'ws_123',
      idempotencyKey: 'array_accessor_key',
      input: hostile,
    })).rejects.toThrow(ValidationError);
    expect(getterCalls).toBe(0);
    expect(executions).toBe(0);
  });

  it('detaches task inputs and cached outputs from caller-owned object references', async () => {
    const executor = new TaskExecutor();
    let executions = 0;
    executor.registerTask({
      id: 'snapshot.detachment',
      run: async (_ctx: TaskContext, input: { nested: { value: number } }) => {
        executions += 1;
        input.nested.value += 1;
        return { nested: { value: input.nested.value } };
      },
    });

    const callerInput = { nested: { value: 1 } };
    const first = await executor.execute({
      taskId: 'snapshot.detachment',
      workspaceId: 'ws_123',
      idempotencyKey: 'snapshot_detachment_key',
      input: callerInput,
    });
    expect(callerInput.nested.value).toBe(1);
    expect(first.nested.value).toBe(2);

    first.nested.value = 99;
    const record = executor.getRunRecord('snapshot_detachment_key');
    expect((record?.output as { nested: { value: number } }).nested.value).toBe(2);
    (record?.output as { nested: { value: number } }).nested.value = 88;

    const replay = await executor.execute({
      taskId: 'snapshot.detachment',
      workspaceId: 'ws_123',
      idempotencyKey: 'snapshot_detachment_key',
      input: { nested: { value: 1 } },
    });
    expect(replay.nested.value).toBe(2);
    expect(executions).toBe(1);
  });

  it('does not replay a terminal failed run with stale process-local step results', async () => {
    const executor = new TaskExecutor();
    let executions = 0;
    let stepExecutions = 0;
    executor.registerTask({
      id: 'terminal.failure',
      retryPolicy: {
        maxAttempts: 1,
        initialIntervalMs: 0,
        backoffFactor: 1,
        maxIntervalMs: 0,
      },
      run: async (ctx: TaskContext) => {
        executions += 1;
        await ctx.runStep('side_effect', async () => {
          stepExecutions += 1;
          return 'completed-once';
        });
        throw new Error('failure after step');
      },
    });

    const params = {
      taskId: 'terminal.failure',
      workspaceId: 'ws_123',
      userId: 'usr_alice',
      idempotencyKey: 'terminal_failure_key',
      input: undefined,
    };
    await expect(executor.execute(params)).rejects.toThrow('failed after 1 attempts');
    await expect(executor.execute(params)).rejects.toThrow(ConflictError);
    expect(executions).toBe(1);
    expect(stepExecutions).toBe(1);
  });

  it('fails closed when the in-memory executor is selected for production', () => {
    expect(() => new TaskExecutor('production')).toThrow(/not supported in production/);
  });


  it('rejects proxied workflow inputs before any reflection or callback', async () => {
    let trapCalls = 0;
    const makeProxy = <T extends object>(target: T): T =>
      new Proxy(target, {
        getPrototypeOf() {
          trapCalls += 1;
          throw new Error('proxy trap executed');
        },
        ownKeys() {
          trapCalls += 1;
          throw new Error('proxy trap executed');
        },
        getOwnPropertyDescriptor() {
          trapCalls += 1;
          throw new Error('proxy trap executed');
        },
        get() {
          trapCalls += 1;
          throw new Error('proxy trap executed');
        },
      });

    const proxiedRecord = makeProxy({ value: 1 });
    const proxiedArray = makeProxy([{ value: 1 }]);

    expect(() => cloneBoundedJsonRecord(proxiedRecord)).toThrow(ValidationError);

    const executor = new TaskExecutor();
    let executions = 0;
    executor.registerTask({
      id: 'proxy.input',
      run: async () => {
        executions += 1;
        return 'must not execute';
      },
    });

    await expect(executor.execute({
      taskId: 'proxy.input',
      workspaceId: 'ws_123',
      idempotencyKey: 'proxy_top_level_record',
      input: proxiedRecord,
    })).rejects.toThrow(ValidationError);

    await expect(executor.execute({
      taskId: 'proxy.input',
      workspaceId: 'ws_123',
      idempotencyKey: 'proxy_nested_record',
      input: { nested: proxiedRecord },
    })).rejects.toThrow(ValidationError);

    await expect(executor.execute({
      taskId: 'proxy.input',
      workspaceId: 'ws_123',
      idempotencyKey: 'proxy_top_level_array',
      input: proxiedArray,
    })).rejects.toThrow(ValidationError);

    await expect(executor.execute({
      taskId: 'proxy.input',
      workspaceId: 'ws_123',
      idempotencyKey: 'proxy_nested_array',
      input: { nested: proxiedArray },
    })).rejects.toThrow(ValidationError);

    expect(trapCalls).toBe(0);
    expect(executions).toBe(0);
  });

});
