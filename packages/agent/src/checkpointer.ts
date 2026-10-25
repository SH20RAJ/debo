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

function cloneState(state: AgentState): AgentState {
  return JSON.parse(JSON.stringify(state)) as AgentState;
}

function cloneCheckpointRecord(record: CheckpointRecord): CheckpointRecord {
  return { ...record, state: cloneState(record.state) };
}

export class MemoryCheckpointer implements AgentCheckpointer {
  private checkpoints = new Map<string, CheckpointRecord[]>(); // keyed by threadId

  async save(state: AgentState): Promise<CheckpointRecord> {
    // A thread ID is not an authorization boundary. Never append another
    // workspace's state to an existing thread history.
    const history = this.getWorkspaceHistory(state.workspaceId, state.threadId);
    const record: CheckpointRecord = {
      checkpointId: `chk_${crypto.randomUUID().replace(/-/g, '')}`,
      threadId: state.threadId,
      workspaceId: state.workspaceId,
      step: state.stepCount,
      state: cloneState(state),
      createdAt: new Date().toISOString(),
    };

    history.push(record);
    this.checkpoints.set(state.threadId, history);

    // Callers receive a copy and cannot mutate the stored checkpoint by reference.
    return cloneCheckpointRecord(record);
  }

  async getLatest(workspaceId: string, threadId: string): Promise<AgentState | undefined> {
    const history = this.getWorkspaceHistory(workspaceId, threadId);
    if (history.length === 0) {
      return undefined;
    }

    return cloneState(history[history.length - 1]!.state);
  }

  async getHistory(workspaceId: string, threadId: string): Promise<CheckpointRecord[]> {
    return this.getWorkspaceHistory(workspaceId, threadId).map(cloneCheckpointRecord);
  }

  private getWorkspaceHistory(workspaceId: string, threadId: string): CheckpointRecord[] {
    const history = this.checkpoints.get(threadId);
    if (!history || history.length === 0) {
      return [];
    }

    // Validate every record, not just the first or latest record. Mixed history
    // is treated as a hard tenant-isolation failure.
    for (const record of history) {
      if (record.workspaceId !== workspaceId) {
        throw new TenantMismatchError(record.workspaceId, workspaceId);
      }
    }

    return history;
  }
}
