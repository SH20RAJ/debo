import { TenantMismatchError } from '@debo/types';
import { AgentState } from './state';

export interface CheckpointRecord {
  checkpointId: string;
  threadId: string;
  workspaceId: string;
  step: number;
  state: AgentState;
  createdAt: string;
}

export interface AgentCheckpointer {
  save(state: AgentState): Promise<CheckpointRecord>;
  getLatest(workspaceId: string, threadId: string): Promise<AgentState | undefined>;
  getHistory(workspaceId: string, threadId: string): Promise<CheckpointRecord[]>;
}

export class MemoryCheckpointer implements AgentCheckpointer {
  private checkpoints = new Map<string, CheckpointRecord[]>(); // keyed by threadId

  async save(state: AgentState): Promise<CheckpointRecord> {
    const record: CheckpointRecord = {
      checkpointId: `chk_${crypto.randomUUID().replace(/-/g, '')}`,
      threadId: state.threadId,
      workspaceId: state.workspaceId,
      step: state.stepCount,
      state: JSON.parse(JSON.stringify(state)),
      createdAt: new Date().toISOString(),
    };

    const history = this.checkpoints.get(state.threadId) ?? [];
    const existing = history[0];
    if (existing && existing.workspaceId !== state.workspaceId) {
      // A thread ID is not an authorization boundary. Never let another workspace
      // append state to an existing thread, even if the caller knows its ID.
      throw new TenantMismatchError(existing.workspaceId, state.workspaceId);
    }

    history.push(record);
    this.checkpoints.set(state.threadId, history);

    // Return a defensive copy so callers cannot mutate stored checkpoint state.
    return { ...record, state: JSON.parse(JSON.stringify(record.state)) as AgentState };
  }

  async getLatest(workspaceId: string, threadId: string): Promise<AgentState | undefined> {
    const history = this.checkpoints.get(threadId);
    if (!history || history.length === 0) {
      return undefined;
    }

    const latest = history[history.length - 1]!;
    if (latest.workspaceId !== workspaceId) {
      throw new TenantMismatchError(latest.workspaceId, workspaceId);
    }

    return JSON.parse(JSON.stringify(latest.state)) as AgentState;
  }

  async getHistory(workspaceId: string, threadId: string): Promise<CheckpointRecord[]> {
    const history = this.checkpoints.get(threadId);
    if (!history || history.length === 0) {
      return [];
    }

    // Check every record, not just the first one: legacy/corrupt mixed histories
    // must fail closed rather than leaking another workspace's state.
    const mismatched = history.find(record => record.workspaceId !== workspaceId);
    if (mismatched) {
      throw new TenantMismatchError(mismatched.workspaceId, workspaceId);
    }

    return history.map(record => ({
      ...record,
      state: JSON.parse(JSON.stringify(record.state)) as AgentState,
    }));
  }
}
