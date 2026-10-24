import { task, type Task } from '@trigger.dev/sdk';
import { UnauthorizedError } from '@debo/types';
import type { CompensationFunction, TaskContext, WorkflowTask } from './task';

export interface DeboTriggerPayload<TInput> {
  workspaceId: string;
  userId?: string;
  idempotencyKey: string;
  input: TInput;
}

export type DeboTriggerTask<TInput, TOutput> = Task<string, DeboTriggerPayload<TInput>, TOutput> & {
  run: (payload: DeboTriggerPayload<TInput>, options?: { ctx?: any }) => Promise<TOutput>;
};

/**
 * Creates a native Trigger.dev 4.x Task from a Debo WorkflowTask definition,
 * strictly enforcing tenant workspace isolation, idempotency, retries, and compensations.
 */
export function createTriggerDevTask<TInput, TOutput>(
  workflowTask: WorkflowTask<TInput, TOutput>,
): DeboTriggerTask<TInput, TOutput> {
  const runner = async (
    payload: DeboTriggerPayload<TInput>,
    options?: { ctx?: any },
  ): Promise<TOutput> => {
    if (!payload.workspaceId) {
      throw new UnauthorizedError('workspaceId is required for Trigger.dev workflow execution');
    }

    const ctx = options?.ctx;
    const compensations: CompensationFunction[] = [];
    const stepCache = new Map<string, unknown>();

    const taskCtx: TaskContext = {
      workspaceId: payload.workspaceId,
      userId: payload.userId,
      runId: ctx?.run?.id || `trig_${Date.now()}`,
      attempt: ctx?.attempt?.number || 1,
      idempotencyKey: payload.idempotencyKey,
      runStep: async <R>(stepName: string, fn: () => Promise<R>): Promise<R> => {
        if (stepCache.has(stepName)) {
          return stepCache.get(stepName) as R;
        }
        const res = await fn();
        stepCache.set(stepName, res);
        return res;
      },
      registerCompensation: (fn: CompensationFunction) => {
        compensations.push(fn);
      },
      log: (message: string, meta?: Record<string, unknown>) => {
        console.log(`[trigger.dev][${workflowTask.id}] ${message}`, meta ?? '');
      },
    };

    try {
      return await workflowTask.run(taskCtx, payload.input);
    } catch (err) {
      for (const comp of compensations.reverse()) {
        try {
          await comp();
        } catch (compErr) {
          console.error(`[trigger.dev] Compensation failed in task ${workflowTask.id}:`, compErr);
        }
      }
      throw err;
    }
  };

  const triggerTask = task({
    id: workflowTask.id,
    retry: workflowTask.retryPolicy
      ? {
          maxAttempts: workflowTask.retryPolicy.maxAttempts,
          factor: workflowTask.retryPolicy.backoffFactor,
          minTimeoutInMs: workflowTask.retryPolicy.initialIntervalMs,
          maxTimeoutInMs: workflowTask.retryPolicy.maxIntervalMs,
        }
      : undefined,
    run: (payload: DeboTriggerPayload<TInput>, { ctx }) => runner(payload, { ctx }),
  });

  return Object.assign(triggerTask, { run: runner });
}
