import {
  ConflictError,
  DeboError,
  TenantMismatchError,
  UnauthorizedError,
  ValidationError,
} from '@debo/types';
import { createHash } from 'node:crypto';
import { types as utilTypes } from 'node:util';
import {
  CompensationFunction,
  DEFAULT_RETRY_POLICY,
  RetryPolicy,
  TaskContext,
  TaskExecutionError,
  WorkflowTask,
} from './task';

const MAX_IDEMPOTENCY_KEY_LENGTH = 256;
const MAX_CANONICAL_INPUT_BYTES = 1024 * 1024;
const MAX_INPUT_DEPTH = 64;
const MAX_INPUT_NODES = 20_000;

function isBoundedIdentity(value: unknown, maxLength = 256): value is string {
  return typeof value === 'string' && value.trim().length > 0 && value.length <= maxLength;
}

function isSafeWorkflowStepName(value: unknown): value is string {
  if (!isBoundedIdentity(value, 128) || value.trim() !== value) return false;
  if (Array.from(value).some(character => character.trim() === '')) return false;
  return value !== '__proto__' && value !== 'prototype' && value !== 'constructor';
}

interface InputCanonicalizationBudget {
  nodes: number;
  bytes: number;
}

function accountCanonicalFragment(
  fragment: string,
  budget: InputCanonicalizationBudget,
): string {
  budget.bytes += Buffer.byteLength(fragment, 'utf8');
  if (budget.bytes > MAX_CANONICAL_INPUT_BYTES) {
    throw new ValidationError(
      'Workflow input exceeds the 1 MiB idempotency fingerprint limit.',
    );
  }
  return fragment;
}

function canonicalizeWorkflowInput(
  value: unknown,
  ancestors: Set<object>,
  budget: InputCanonicalizationBudget,
  depth = 0,
): string {
  // Non-trapping Proxy detection must precede every reflective operation.
  if (utilTypes.isProxy(value)) {
    throw new ValidationError('Workflow input must not contain Proxy values.');
  }

  budget.nodes += 1;
  if (budget.nodes > MAX_INPUT_NODES || depth > MAX_INPUT_DEPTH) {
    throw new ValidationError('Workflow input exceeds the canonicalization complexity limit.');
  }

  if (value === undefined) return accountCanonicalFragment('undefined', budget);
  if (value === null) return accountCanonicalFragment('null', budget);
  if (typeof value === 'string') {
    if (Buffer.byteLength(value, 'utf8') > MAX_CANONICAL_INPUT_BYTES) {
      throw new ValidationError(
        'Workflow input exceeds the 1 MiB idempotency fingerprint limit.',
      );
    }
    return accountCanonicalFragment(JSON.stringify(value) as string, budget);
  }
  if (typeof value === 'boolean') {
    return accountCanonicalFragment(value ? 'true' : 'false', budget);
  }
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) {
      throw new ValidationError('Workflow input must contain finite JSON numbers.');
    }
    return accountCanonicalFragment(JSON.stringify(value) as string, budget);
  }
  if (typeof value !== 'object') {
    throw new ValidationError('Workflow input must contain only bounded JSON-compatible values.');
  }
  if (ancestors.has(value)) throw new ValidationError('Cyclic workflow inputs are not supported.');

  if (Array.isArray(value)) {
    if (
      Object.keys(value).length !== value.length ||
      Object.getOwnPropertyNames(value).length !== value.length + 1 ||
      Object.getOwnPropertySymbols(value).length > 0
    ) {
      throw new ValidationError(
        'Workflow input arrays must be dense and contain no custom properties.',
      );
    }
    ancestors.add(value);
    const items: string[] = [accountCanonicalFragment('[', budget)];
    for (let index = 0; index < value.length; index += 1) {
      if (!Object.prototype.hasOwnProperty.call(value, index)) {
        throw new ValidationError('Sparse workflow input arrays are not supported.');
      }
      const descriptor = Object.getOwnPropertyDescriptor(value, String(index));
      if (!descriptor || !Object.prototype.hasOwnProperty.call(descriptor, 'value')) {
        throw new ValidationError('Workflow input array accessors are not supported.');
      }
      if (index > 0) items.push(accountCanonicalFragment(',', budget));
      items.push(canonicalizeWorkflowInput(descriptor.value, ancestors, budget, depth + 1));
    }
    items.push(accountCanonicalFragment(']', budget));
    ancestors.delete(value);
    return items.join('');
  }

  const prototype = Object.getPrototypeOf(value);
  if (prototype !== Object.prototype && prototype !== null) {
    throw new ValidationError('Workflow input must contain only plain JSON objects.');
  }
  const keys = Object.keys(value).sort();
  if (
    Object.getOwnPropertyNames(value).length !== keys.length ||
    Object.getOwnPropertySymbols(value).length > 0
  ) {
    throw new ValidationError(
      'Workflow input objects must not contain hidden or symbol properties.',
    );
  }

  ancestors.add(value);
  const entries: string[] = [accountCanonicalFragment('{', budget)];
  for (let index = 0; index < keys.length; index += 1) {
    const key = keys[index]!;
    if (
      Buffer.byteLength(key, 'utf8') > MAX_CANONICAL_INPUT_BYTES ||
      key === '__proto__' ||
      key === 'prototype' ||
      key === 'constructor'
    ) {
      throw new ValidationError('Workflow input contains an unsafe or oversized object key.');
    }
    const descriptor = Object.getOwnPropertyDescriptor(value, key);
    if (!descriptor || !Object.prototype.hasOwnProperty.call(descriptor, 'value')) {
      throw new ValidationError('Workflow input accessor properties are not supported.');
    }
    if (index > 0) entries.push(accountCanonicalFragment(',', budget));
    entries.push(accountCanonicalFragment(JSON.stringify(key) as string, budget));
    entries.push(accountCanonicalFragment(':', budget));
    entries.push(canonicalizeWorkflowInput(descriptor.value, ancestors, budget, depth + 1));
  }
  entries.push(accountCanonicalFragment('}', budget));
  ancestors.delete(value);
  return entries.join('');
}

function hashWorkflowInput(input: unknown): string {
  const canonical = canonicalizeWorkflowInput(input, new Set<object>(), { nodes: 0, bytes: 0 });
  return createHash('sha256').update(canonical, 'utf8').digest('hex');
}

/**
 * Make a defensive clone of a plain JSON record without invoking accessors or
 * toJSON hooks. The same canonicalization bounds used for idempotency fingerprints
 * apply here so long-lived scheduler state cannot retain caller-owned references.
 */
export function cloneBoundedJsonRecord(value: unknown): Record<string, unknown> {
  // Reject a proxied top-level record before the plain-object prototype check below.
  if (utilTypes.isProxy(value)) {
    throw new ValidationError('Workflow payload must not contain Proxy values.');
  }

  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    throw new ValidationError('Workflow payload must be a plain JSON object.');
  }

  const prototype = Object.getPrototypeOf(value);
  if (prototype !== Object.prototype && prototype !== null) {
    throw new ValidationError('Workflow payload must be a plain JSON object.');
  }

  const canonical = canonicalizeWorkflowInput(value, new Set<object>(), { nodes: 0, bytes: 0 });
  let cloned: unknown;
  try {
    cloned = JSON.parse(canonical) as unknown;
  } catch {
    throw new ValidationError('Workflow payload must contain only strict JSON-compatible values.');
  }

  if (cloned === null || typeof cloned !== 'object' || Array.isArray(cloned)) {
    throw new ValidationError('Workflow payload must be a plain JSON object.');
  }
  return cloned as Record<string, unknown>;
}

/**
 * Clone any strict JSON-compatible workflow value without invoking getters or
 * toJSON hooks. A top-level undefined is allowed for void tasks; undefined
 * nested inside arrays/objects is rejected because it cannot be persisted as JSON.
 */
export function cloneBoundedJsonValue<T>(value: T): T {
  if (value === undefined) return value;
  const canonical = canonicalizeWorkflowInput(value, new Set<object>(), { nodes: 0, bytes: 0 });
  let cloned: unknown;
  try {
    cloned = JSON.parse(canonical) as unknown;
  } catch {
    throw new ValidationError('Workflow value must contain only strict JSON-compatible values.');
  }
  return cloned as T;
}

function cloneStepResults(value: Record<string, unknown>): Record<string, unknown> {
  const result: Record<string, unknown> = {};
  for (const [key, entry] of Object.entries(value)) {
    result[key] = cloneBoundedJsonValue(entry);
  }
  return result;
}

export interface TaskRunRecord<TOutput = unknown> {
  runId: string;
  taskId: string;
  workspaceId: string;
  userId?: string;
  idempotencyKey: string;
  inputHash: string;
  status: 'PENDING' | 'RUNNING' | 'COMPLETED' | 'FAILED' | 'COMPENSATED';
  output?: TOutput;
  error?: string;
  attempts: number;
  stepResults: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
}

/** Process-local development/test executor; it is not a durable workflow ledger. */
export class TaskExecutor {
  readonly durability = 'ephemeral' as const;
  private runs = new Map<string, TaskRunRecord>(); // keyed by idempotencyKey
  private tasks = new Map<string, WorkflowTask<unknown, unknown>>();

  constructor(runtimeEnvironment = process.env.NODE_ENV) {
    if (runtimeEnvironment === 'production') {
      throw new DeboError({
        code: 'DEGRADED_MODE',
        message:
          'The in-memory TaskExecutor is not supported in production; ' +
          'use durable Trigger.dev tasks.',
        statusCode: 503,
        meta: { capability: 'durable-workflows' },
      });
    }
  }

  registerTask<TInput, TOutput>(task: WorkflowTask<TInput, TOutput>): void {
    this.tasks.set(task.id, task as WorkflowTask<unknown, unknown>);
  }

  getTask(id: string): WorkflowTask<unknown, unknown> | undefined {
    return this.tasks.get(id);
  }

  async execute<TInput, TOutput>(params: {
    taskId: string;
    workspaceId: string;
    userId?: string;
    idempotencyKey: string;
    input: TInput;
  }): Promise<TOutput> {
    if (!isBoundedIdentity(params.workspaceId)) {
      throw new UnauthorizedError('workspaceId is required for workflow execution');
    }
    if (!isBoundedIdentity(params.taskId)) {
      throw new ValidationError('taskId must be a non-empty bounded string.');
    }
    if (!isBoundedIdentity(params.idempotencyKey, MAX_IDEMPOTENCY_KEY_LENGTH)) {
      throw new ValidationError(
        'idempotencyKey must be a non-empty string of at most 256 characters.',
      );
    }
    if (params.userId !== undefined && !isBoundedIdentity(params.userId)) {
      throw new UnauthorizedError('userId must be a non-empty bounded string when provided.');
    }

    const task = this.tasks.get(params.taskId);
    if (!task) {
      throw new TaskExecutionError(
        `Task with id '${params.taskId}' is not registered`,
        params.taskId,
        'unassigned',
        0,
      );
    }

    // Hash and execute the same detached snapshot so caller mutation cannot
    // change the effective task input after the idempotency key is bound.
    const inputSnapshot = cloneBoundedJsonValue(params.input) as TInput;
    const inputHash = hashWorkflowInput(inputSnapshot);
    const existing = this.runs.get(params.idempotencyKey);
    if (existing) {
      if (existing.workspaceId !== params.workspaceId) {
        throw new TenantMismatchError(existing.workspaceId, params.workspaceId);
      }
      if (
        existing.taskId !== params.taskId ||
        existing.userId !== params.userId ||
        existing.inputHash !== inputHash
      ) {
        throw new ConflictError(
          'Idempotency key is already bound to a different workflow execution context or input.',
        );
      }
      if (existing.status === 'COMPLETED') {
        return cloneBoundedJsonValue(existing.output) as TOutput;
      }
      if (existing.status === 'RUNNING') {
        throw new TaskExecutionError(
          `Task '${params.taskId}' is currently executing for this idempotency key`,
          params.taskId,
          existing.runId,
          existing.attempts,
        );
      }
      throw new ConflictError(
        'Idempotency key belongs to a terminal unsuccessful run; ' +
          'use a new key for a new execution.',
      );
    }

    const runId = `run_${crypto.randomUUID().replace(/-/g, '')}`;
    const policy: RetryPolicy = {
      ...DEFAULT_RETRY_POLICY,
      ...task.retryPolicy,
    };

    const runRecord: TaskRunRecord<TOutput> = {
      runId,
      taskId: params.taskId,
      workspaceId: params.workspaceId,
      userId: params.userId,
      idempotencyKey: params.idempotencyKey,
      inputHash,
      status: 'RUNNING',
      attempts: 0,
      stepResults: {},
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    this.runs.set(params.idempotencyKey, runRecord as TaskRunRecord<unknown>);

    const compensations: CompensationFunction[] = [];

    const ctx: TaskContext = {
      workspaceId: params.workspaceId,
      userId: params.userId,
      runId,
      attempt: runRecord.attempts + 1,
      idempotencyKey: params.idempotencyKey,
      runStep: async <R>(stepName: string, fn: () => Promise<R>): Promise<R> => {
        if (!isSafeWorkflowStepName(stepName)) {
          throw new ValidationError('Workflow step names must be bounded, non-empty keys without whitespace or prototype-sensitive names.');
        }
        if (Object.prototype.hasOwnProperty.call(runRecord.stepResults, stepName)) {
          return cloneBoundedJsonValue(runRecord.stepResults[stepName]) as R;
        }
        const res = await fn();
        const snapshot = cloneBoundedJsonValue(res);
        runRecord.stepResults[stepName] = snapshot;
        return cloneBoundedJsonValue(snapshot) as R;
      },
      registerCompensation: (fn: CompensationFunction) => {
        compensations.push(fn);
      },
      log: (_message: string, _meta?: Record<string, unknown>) => {
        // Structured workflow telemetry hook
      },
    };

    let lastError: unknown;

    for (let attempt = 1; attempt <= policy.maxAttempts; attempt++) {
      runRecord.attempts = attempt;
      ctx.attempt = attempt;
      compensations.length = 0; // Clear per-attempt compensations before retry

      try {
        const result = (await task.run(ctx, inputSnapshot)) as TOutput;
        const snapshot = cloneBoundedJsonValue(result);
        runRecord.status = 'COMPLETED';
        runRecord.output = snapshot;
        runRecord.updatedAt = new Date().toISOString();
        return cloneBoundedJsonValue(snapshot) as TOutput;
      } catch (err) {
        lastError = err;
        // Serialization/validation failures are deterministic, not transient.
        // Retrying after a step side effect failed to snapshot could duplicate it.
        if (err instanceof ValidationError) break;
        if (attempt < policy.maxAttempts) {
          const delay = Math.min(
            policy.initialIntervalMs * Math.pow(policy.backoffFactor, attempt - 1),
            policy.maxIntervalMs,
          );
          await new Promise(resolve => setTimeout(resolve, delay));
        }
      }
    }

    // Workflow failed after max attempts: execute compensations in reverse order
    runRecord.status = 'FAILED';
    runRecord.error = lastError instanceof Error ? lastError.message : String(lastError);
    runRecord.updatedAt = new Date().toISOString();

    if (compensations.length > 0) {
      try {
        for (let i = compensations.length - 1; i >= 0; i--) {
          await compensations[i]!();
        }
        runRecord.status = 'COMPENSATED';
      } catch (compErr) {
        runRecord.error = `Failure with compensation failure: ${compErr}`;
      }
    }

    throw new TaskExecutionError(
      `Task '${params.taskId}' failed after ${policy.maxAttempts} attempts: ${runRecord.error}`,
      params.taskId,
      runId,
      runRecord.attempts,
      lastError,
    );
  }

  getRunRecord(idempotencyKey: string): TaskRunRecord | undefined {
    const record = this.runs.get(idempotencyKey);
    if (!record) return undefined;
    return {
      ...record,
      output: cloneBoundedJsonValue(record.output),
      stepResults: cloneStepResults(record.stepResults),
    };
  }
}
