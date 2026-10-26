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
 * Production remains unavailable until a real Neon-backed LangGraph saver is
 * implemented and verified. The public durability marker is only a wiring hint:
 * arbitrary adapters must not be able to opt production into ephemeral snapshots.
 */
export function resolveAgentCheckpointer(
  checkpointer?: AgentCheckpointer,
  runtimeEnvironment = process.env.NODE_ENV,
): AgentCheckpointer {
  if (runtimeEnvironment === 'production') {
    throw new DurableCheckpointRequiredError();
  }
  return checkpointer ?? new MemoryCheckpointer();
}

function cloneState(state: AgentState): AgentState {
  return JSON.parse(JSON.stringify(state)) as AgentState;
}

function cloneCheckpointRecord(record: CheckpointRecord): CheckpointRecord {
  return { ...record, state: cloneState(record.state) };
}

function isBoundedIdentity(value: string): boolean {
  return typeof value === 'string' && value.trim().length > 0 && value.length <= 256;
}

/** Process-local adapter for tests/development only. */
export class MemoryCheckpointer implements AgentCheckpointer {
  readonly durability = 'ephemeral' as const;
  private checkpoints = new Map<string, CheckpointRecord[]>(); // keyed by threadId

  async save(state: AgentState): Promise<CheckpointRecord> {
    if (
      !isBoundedIdentity(state.workspaceId) ||
      !isBoundedIdentity(state.userId) ||
      !isBoundedIdentity(state.threadId)
    ) {
      throw new ValidationError('Checkpoint workspaceId, userId, and threadId must be non-empty and bounded.');
    }

    const history = this.getWorkspaceHistory(state.workspaceId, state.userId, state.threadId);
    const record: CheckpointRecord = {
      checkpointId: `chk_${crypto.randomUUID().replace(/-/g, '')}`,
      threadId: state.threadId,
      workspaceId: state.workspaceId,
      userId: state.userId,
      step: state.stepCount,
      state: cloneState(state),
      createdAt: new Date().toISOString(),
    };
    history.push(record);
    this.checkpoints.set(state.threadId, history);
    return cloneCheckpointRecord(record);
  }

  async getLatest(
    workspaceId: string,
    userId: string,
    threadId: string,
  ): Promise<AgentState | undefined> {
    const history = this.getWorkspaceHistory(workspaceId, userId, threadId);
    if (history.length === 0) return undefined;
    return cloneState(history[history.length - 1]!.state);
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
