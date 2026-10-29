import { types as utilTypes } from 'node:util';
import {
  DeboError,
  ForbiddenError,
  TenantMismatchError,
  ValidationError,
} from '@debo/types';
import type { AgentState } from './state';

export type CheckpointDurability = 'durable' | 'ephemeral';

export interface CheckpointRecord {
  checkpointId: string;
  threadId: string;
  workspaceId: string;
  userId: string;
  step: number;
  state: AgentState;
  createdAt: string;
}

export interface AgentCheckpointer {
  /** A wiring declaration, not proof of persistence. */
  readonly durability: CheckpointDurability;
  save(state: AgentState): Promise<CheckpointRecord>;
  getLatest(workspaceId: string, userId: string, threadId: string): Promise<AgentState | undefined>;
  getHistory(workspaceId: string, userId: string, threadId: string): Promise<CheckpointRecord[]>;
}

export class DurableCheckpointRequiredError extends DeboError {
  constructor() {
    super({
      code: 'DEGRADED_MODE',
      message: 'A verified Neon-backed LangGraph checkpointer is not implemented for production',
      statusCode: 503,
      meta: { capability: 'durable-agent-checkpointing' },
    });
    this.name = 'DurableCheckpointRequiredError';
  }
}

/**
 * Production remains unavailable until a native Neon-backed LangGraph saver is
 * implemented and verified. Debo's current per-node snapshot adapter is not a
 * LangGraph saver; neither a durable marker nor a database URL satisfies this gate.
 * The process-local adapter is allowed only in explicit development/test runtimes.
 */
export function resolveAgentCheckpointer(
  checkpointer?: AgentCheckpointer,
  runtimeEnvironment = process.env.NODE_ENV,
): AgentCheckpointer {
  if (runtimeEnvironment !== 'development' && runtimeEnvironment !== 'test') {
    throw new DurableCheckpointRequiredError();
  }
  return checkpointer ?? new MemoryCheckpointer();
}

const MAX_CHECKPOINT_STATE_BYTES = 1024 * 1024;
const MAX_CHECKPOINT_STATE_NODES = 20_000;
const MAX_CHECKPOINT_STATE_DEPTH = 64;

interface CheckpointSerializationBudget {
  bytes: number;
  nodes: number;
}

function accountCheckpointFragment(
  fragment: string,
  budget: CheckpointSerializationBudget,
): string {
  budget.bytes += Buffer.byteLength(fragment, 'utf8');
  if (budget.bytes > MAX_CHECKPOINT_STATE_BYTES) {
    throw new ValidationError('Agent checkpoint state exceeds the 1 MiB snapshot limit.');
  }
  return fragment;
}

/**
 * Serialize strict JSON without invoking getters/toJSON hooks. Undefined object
 * fields are omitted like JSON object fields; undefined array elements and all
 * other non-JSON values fail closed. The emitted snapshot is bounded by bytes,
 * nodes, and nesting depth before it is parsed into a detached object.
 */
function canonicalizeCheckpointValue(
  value: unknown,
  ancestors: Set<object>,
  budget: CheckpointSerializationBudget,
  depth = 0,
): string {
  // util.types.isProxy does not invoke user-defined traps. Reject proxies before
  // Array.isArray or any reflective operation can execute attacker-controlled code.
  if (utilTypes.isProxy(value)) {
    throw new ValidationError('Agent checkpoint state must not contain Proxy values.');
  }

  budget.nodes += 1;
  if (budget.nodes > MAX_CHECKPOINT_STATE_NODES || depth > MAX_CHECKPOINT_STATE_DEPTH) {
    throw new ValidationError('Agent checkpoint state exceeds the complexity limit.');
  }

  if (value === null) return accountCheckpointFragment('null', budget);
  if (typeof value === 'string') return accountCheckpointFragment(JSON.stringify(value) as string, budget);
  if (typeof value === 'boolean') return accountCheckpointFragment(value ? 'true' : 'false', budget);
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) {
      throw new ValidationError('Agent checkpoint state must use finite JSON numbers.');
    }
    return accountCheckpointFragment(JSON.stringify(value) as string, budget);
  }
  if (typeof value !== 'object' || value === undefined) {
    throw new ValidationError('Agent checkpoint state must contain only strict JSON values.');
  }
  if (ancestors.has(value)) throw new ValidationError('Cyclic agent checkpoint state is not supported.');

  if (Array.isArray(value)) {
    if (
      Object.keys(value).length !== value.length ||
      Object.getOwnPropertyNames(value).length !== value.length + 1 ||
      Object.getOwnPropertySymbols(value).length > 0
    ) {
      throw new ValidationError('Agent checkpoint arrays must be dense and have no custom properties.');
    }
    ancestors.add(value);
    const fragments = [accountCheckpointFragment('[', budget)];
    for (let index = 0; index < value.length; index += 1) {
      if (!Object.prototype.hasOwnProperty.call(value, index)) {
        throw new ValidationError('Sparse agent checkpoint arrays are not supported.');
      }
      const descriptor = Object.getOwnPropertyDescriptor(value, String(index));
      if (!descriptor || !Object.prototype.hasOwnProperty.call(descriptor, 'value')) {
        throw new ValidationError('Agent checkpoint array accessors are not supported.');
      }
      if (index > 0) fragments.push(accountCheckpointFragment(',', budget));
      fragments.push(canonicalizeCheckpointValue(descriptor.value, ancestors, budget, depth + 1));
    }
    fragments.push(accountCheckpointFragment(']', budget));
    ancestors.delete(value);
    return fragments.join('');
  }

  const prototype = Object.getPrototypeOf(value);
  if (prototype !== Object.prototype && prototype !== null) {
    throw new ValidationError('Agent checkpoint objects must be plain JSON objects.');
  }
  const keys = Object.keys(value).sort();
  if (
    Object.getOwnPropertyNames(value).length !== keys.length ||
    Object.getOwnPropertySymbols(value).length > 0
  ) {
    throw new ValidationError('Agent checkpoint objects cannot contain hidden or symbol properties.');
  }

  ancestors.add(value);
  const fragments = [accountCheckpointFragment('{', budget)];
  let emitted = 0;
  for (const key of keys) {
    if (
      Buffer.byteLength(key, 'utf8') > MAX_CHECKPOINT_STATE_BYTES ||
      key === '__proto__' ||
      key === 'prototype' ||
      key === 'constructor'
    ) {
      throw new ValidationError('Agent checkpoint contains an unsafe or oversized object key.');
    }
    const descriptor = Object.getOwnPropertyDescriptor(value, key);
    if (!descriptor || !Object.prototype.hasOwnProperty.call(descriptor, 'value')) {
      throw new ValidationError('Agent checkpoint accessor properties are not supported.');
    }
    // Optional object properties may be undefined; omit them without touching
    // any accessor or coercion hook.
    if (descriptor.value === undefined) continue;
    if (emitted > 0) fragments.push(accountCheckpointFragment(',', budget));
    fragments.push(accountCheckpointFragment(JSON.stringify(key) as string, budget));
    fragments.push(accountCheckpointFragment(':', budget));
    fragments.push(canonicalizeCheckpointValue(descriptor.value, ancestors, budget, depth + 1));
    emitted += 1;
  }
  fragments.push(accountCheckpointFragment('}', budget));
  ancestors.delete(value);
  return fragments.join('');
}

export function cloneAgentState(state: AgentState): AgentState {
  const serialized = canonicalizeCheckpointValue(state, new Set<object>(), { bytes: 0, nodes: 0 });
  let clone: unknown;
  try {
    clone = JSON.parse(serialized) as unknown;
  } catch {
    throw new ValidationError('Agent checkpoint state could not be parsed from its canonical snapshot.');
  }
  if (clone === null || typeof clone !== 'object' || Array.isArray(clone)) {
    throw new ValidationError('Agent checkpoint state must be a JSON object.');
  }

  // Validate required fields by own data descriptors. A missing field must not
  // fall through to a polluted Object.prototype getter after JSON.parse.
  const readOwn = (key: string): unknown => {
    const descriptor = Object.getOwnPropertyDescriptor(clone, key);
    if (!descriptor || !Object.prototype.hasOwnProperty.call(descriptor, 'value')) {
      throw new ValidationError(`Agent checkpoint state is missing required own field: ${key}.`);
    }
    return descriptor.value;
  };
  const threadId = readOwn('threadId');
  const workspaceId = readOwn('workspaceId');
  const userId = readOwn('userId');
  const messages = readOwn('messages');
  const query = readOwn('query');
  const plan = readOwn('plan');
  const retrievedChunks = readOwn('retrievedChunks');
  const citations = readOwn('citations');
  const pendingApproval = readOwn('pendingApproval');
  const finalResponse = readOwn('finalResponse');
  const stepCount = readOwn('stepCount');
  const isInterrupted = readOwn('isInterrupted');
  const disclaimerAppended = readOwn('disclaimerAppended');

  if (
    !isBoundedIdentity(threadId as string) ||
    typeof threadId !== 'string' ||
    !isBoundedIdentity(workspaceId as string) ||
    typeof workspaceId !== 'string' ||
    !isBoundedIdentity(userId as string) ||
    typeof userId !== 'string' ||
    !Array.isArray(messages) ||
    !messages.every(message =>
      message !== null &&
      typeof message === 'object' &&
      !Array.isArray(message) &&
      Object.prototype.hasOwnProperty.call(message, 'role') &&
      Object.prototype.hasOwnProperty.call(message, 'content') &&
      typeof (message as Record<string, unknown>)['role'] === 'string' &&
      ['user', 'assistant', 'system', 'tool'].includes((message as Record<string, string>)['role']!) &&
      typeof (message as Record<string, unknown>)['content'] === 'string'
    ) ||
    typeof query !== 'string' ||
    !Array.isArray(plan) ||
    !plan.every(item => typeof item === 'string') ||
    !Array.isArray(retrievedChunks) ||
    !retrievedChunks.every(chunk =>
      chunk !== null &&
      typeof chunk === 'object' &&
      !Array.isArray(chunk) &&
      Object.prototype.hasOwnProperty.call(chunk, 'id') &&
      Object.prototype.hasOwnProperty.call(chunk, 'content') &&
      typeof (chunk as Record<string, unknown>)['id'] === 'string' &&
      typeof (chunk as Record<string, unknown>)['content'] === 'string'
    ) ||
    !Array.isArray(citations) ||
    !citations.every(citation =>
      citation !== null &&
      typeof citation === 'object' &&
      !Array.isArray(citation) &&
      Object.prototype.hasOwnProperty.call(citation, 'chunkId') &&
      Object.prototype.hasOwnProperty.call(citation, 'claim') &&
      Object.prototype.hasOwnProperty.call(citation, 'quote') &&
      typeof (citation as Record<string, unknown>)['chunkId'] === 'string' &&
      typeof (citation as Record<string, unknown>)['claim'] === 'string' &&
      typeof (citation as Record<string, unknown>)['quote'] === 'string'
    ) ||
    (pendingApproval !== null &&
      (typeof pendingApproval !== 'object' || Array.isArray(pendingApproval))) ||
    (finalResponse !== null && typeof finalResponse !== 'string') ||
    !Number.isSafeInteger(stepCount) ||
    (stepCount as number) < 0 ||
    typeof isInterrupted !== 'boolean' ||
    typeof disclaimerAppended !== 'boolean'
  ) {
    throw new ValidationError('Agent checkpoint state does not match the required state shape.');
  }

  return clone as AgentState;
}

export function cloneCheckpointRecord(record: CheckpointRecord): CheckpointRecord {
  return { ...record, state: cloneAgentState(record.state) };
}

function isBoundedIdentity(value: string): boolean {
  return typeof value === 'string' && value.trim().length > 0 && value.length <= 256;
}

/** Process-local adapter for tests/development only. */
export class MemoryCheckpointer implements AgentCheckpointer {
  readonly durability = 'ephemeral' as const;
  private checkpoints = new Map<string, CheckpointRecord[]>(); // keyed by threadId

  async save(state: AgentState): Promise<CheckpointRecord> {
    // Clone and validate before reading caller-owned fields: a getter must never
    // execute ahead of the descriptor-safe serialization boundary.
    const safeState = cloneAgentState(state);
    if (
      !isBoundedIdentity(safeState.workspaceId) ||
      !isBoundedIdentity(safeState.userId) ||
      !isBoundedIdentity(safeState.threadId)
    ) {
      throw new ValidationError('Checkpoint workspaceId, userId, and threadId must be non-empty and bounded.');
    }

    const history = this.getWorkspaceHistory(safeState.workspaceId, safeState.userId, safeState.threadId);
    const record: CheckpointRecord = {
      checkpointId: `chk_${crypto.randomUUID().replace(/-/g, '')}`,
      threadId: safeState.threadId,
      workspaceId: safeState.workspaceId,
      userId: safeState.userId,
      step: safeState.stepCount,
      state: safeState,
      createdAt: new Date().toISOString(),
    };
    history.push(record);
    this.checkpoints.set(safeState.threadId, history);
    return cloneCheckpointRecord(record);
  }

  async getLatest(
    workspaceId: string,
    userId: string,
    threadId: string,
  ): Promise<AgentState | undefined> {
    const history = this.getWorkspaceHistory(workspaceId, userId, threadId);
    if (history.length === 0) return undefined;
    return cloneAgentState(history[history.length - 1]!.state);
  }

  async getHistory(
    workspaceId: string,
    userId: string,
    threadId: string,
  ): Promise<CheckpointRecord[]> {
    return this.getWorkspaceHistory(workspaceId, userId, threadId).map(cloneCheckpointRecord);
  }

  private getWorkspaceHistory(
    workspaceId: string,
    userId: string,
    threadId: string,
  ): CheckpointRecord[] {
    const history = this.checkpoints.get(threadId);
    if (!history || history.length === 0) return [];

    for (const record of history) {
      if (record.workspaceId !== workspaceId) {
        throw new TenantMismatchError(record.workspaceId, workspaceId);
      }
      if (record.state.workspaceId !== record.workspaceId) {
        throw new TenantMismatchError(record.workspaceId, record.state.workspaceId);
      }
      if (record.userId !== userId || record.state.userId !== record.userId) {
        throw new ForbiddenError('Agent checkpoint is not accessible to this user');
      }
      if (record.threadId !== threadId || record.state.threadId !== record.threadId) {
        throw new ForbiddenError('Agent checkpoint identity is inconsistent');
      }
    }
    return history;
  }
}
