import { and, asc, createDbClient, desc, eq, sql } from '@debo/db';
import { agentCheckpoints, agentThreads, workspaces } from '@debo/db';
import type { DeboDatabase } from '@debo/db';
import { ForbiddenError, UnauthorizedError, ValidationError } from '@debo/types';
import {
  cloneAgentState,
  cloneCheckpointRecord,
  type AgentCheckpointer,
  type CheckpointRecord,
} from './checkpointer';
import type { AgentState } from './state';

const MAX_DURABLE_CHECKPOINT_HISTORY = 1_000;

function isBoundedIdentity(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0 && value.length <= 256;
}

/** Accept only PostgreSQL URLs targeting Neon-managed hosts. */
export function isNeonConnectionString(value: unknown): value is string {
  if (typeof value !== 'string' || value.length === 0 || value.length > 4_096) return false;
  try {
    const parsed = new URL(value);
    return (
      (parsed.protocol === 'postgres:' || parsed.protocol === 'postgresql:') &&
      parsed.hostname.toLowerCase().endsWith('.neon.tech') &&
      parsed.username.length > 0 &&
      parsed.pathname.length > 1
    );
  } catch {
    return false;
  }
}

function currentMembershipPredicate(workspaceId: string, userId: string) {
  return sql`EXISTS (
    SELECT 1 FROM workspaces w
    WHERE w.id = ${workspaceId}
      AND (
        w.owner_id = ${userId}
        OR EXISTS (
          SELECT 1 FROM workspace_members wm
          WHERE wm.workspace_id = ${workspaceId}
            AND wm.user_id = ${userId}
        )
      )
  )`;
}

/**
 * Neon-backed append-only state snapshots. Each globally unique thread is
 * bound to a single workspace/user pair in a canonical registry.
 */
export class NeonAgentCheckpointer implements AgentCheckpointer {
  readonly durability = 'durable' as const;
  private readonly db: DeboDatabase;

  constructor(connectionString: string) {
    if (!isNeonConnectionString(connectionString)) {
      throw new ValidationError('A valid Neon PostgreSQL connection string is required for durable agent checkpointing.');
    }
    this.db = createDbClient(connectionString);
  }

  private async assertCurrentWorkspaceMembership(workspaceId: string, userId: string): Promise<void> {
    if (!isBoundedIdentity(workspaceId) || !isBoundedIdentity(userId)) {
      throw new UnauthorizedError('Checkpoint workspaceId and userId must be non-empty and bounded.');
    }

    const [workspace] = await this.db
      .select({ id: workspaces.id })
      .from(workspaces)
      .where(and(eq(workspaces.id, workspaceId), currentMembershipPredicate(workspaceId, userId)))
      .limit(1);

    if (!workspace) throw new ForbiddenError('Agent checkpoint access requires current workspace membership.');
  }

  private toCheckpointRecord(row: typeof agentCheckpoints.$inferSelect): CheckpointRecord {
    const state = cloneAgentState(row.state as unknown as AgentState);
    if (
      state.threadId !== row.threadId ||
      state.workspaceId !== row.workspaceId ||
      state.userId !== row.userId ||
      state.stepCount !== row.step
    ) {
      throw new ValidationError('Persisted agent checkpoint identity does not match its indexed row.');
    }
    return {
      checkpointId: row.checkpointId,
      threadId: row.threadId,
      workspaceId: row.workspaceId,
      userId: row.userId,
      step: row.step,
      state,
      createdAt: row.createdAt.toISOString(),
    };
  }

  async save(state: AgentState): Promise<CheckpointRecord> {
    const safeState = cloneAgentState(state);
    const { threadId, workspaceId, userId } = safeState;
    if (
      !isBoundedIdentity(threadId) ||
      !isBoundedIdentity(workspaceId) ||
      !isBoundedIdentity(userId) ||
      !Number.isSafeInteger(safeState.stepCount) ||
      safeState.stepCount < 0
    ) {
      throw new ValidationError('Checkpoint identity and step count must be valid before persistence.');
    }
    await this.assertCurrentWorkspaceMembership(workspaceId, userId);

    await this.db
      .insert(agentThreads)
      .values({ threadId, workspaceId, userId })
      .onConflictDoNothing({ target: agentThreads.threadId });

    const [thread] = await this.db
      .select()
      .from(agentThreads)
      .where(and(
        eq(agentThreads.threadId, threadId),
        currentMembershipPredicate(workspaceId, userId),
      ))
      .limit(1);

    if (!thread) throw new ValidationError('Agent thread could not be registered.');
    if (thread.workspaceId !== workspaceId || thread.userId !== userId) {
      throw new ForbiddenError('Thread ID is already bound to a different workspace or user.');
    }

    await this.db
      .update(agentThreads)
      .set({ updatedAt: new Date() })
      .where(
        and(
          eq(agentThreads.threadId, threadId),
          eq(agentThreads.workspaceId, workspaceId),
          eq(agentThreads.userId, userId),
        ),
      );

    const [row] = await this.db
      .insert(agentCheckpoints)
      .values({
        checkpointId: `chk_${crypto.randomUUID().replace(/-/g, '')}`,
        threadId,
        workspaceId,
        userId,
        step: safeState.stepCount,
        state: safeState as unknown as Record<string, unknown>,
      })
      .returning();

    if (!row) throw new ValidationError('Agent checkpoint snapshot was not persisted.');
    return this.toCheckpointRecord(row);
  }

  async getLatest(workspaceId: string, userId: string, threadId: string): Promise<AgentState | undefined> {
    await this.assertCurrentWorkspaceMembership(workspaceId, userId);
    if (!isBoundedIdentity(threadId)) throw new ValidationError('threadId must be non-empty and bounded.');

    const [row] = await this.db
      .select()
      .from(agentCheckpoints)
      .where(and(
        eq(agentCheckpoints.workspaceId, workspaceId),
        eq(agentCheckpoints.userId, userId),
        eq(agentCheckpoints.threadId, threadId),
        currentMembershipPredicate(workspaceId, userId),
      ))
      // stepCount restarts at zero on each chat request; persisted creation time
      // defines the latest snapshot across reused conversation threads.
      .orderBy(desc(agentCheckpoints.createdAt), desc(agentCheckpoints.checkpointId))
      .limit(1);

    return row ? this.toCheckpointRecord(row).state : undefined;
  }

  async getHistory(workspaceId: string, userId: string, threadId: string): Promise<CheckpointRecord[]> {
    await this.assertCurrentWorkspaceMembership(workspaceId, userId);
    if (!isBoundedIdentity(threadId)) throw new ValidationError('threadId must be non-empty and bounded.');

    const rows = await this.db
      .select()
      .from(agentCheckpoints)
      .where(and(
        eq(agentCheckpoints.workspaceId, workspaceId),
        eq(agentCheckpoints.userId, userId),
        eq(agentCheckpoints.threadId, threadId),
        currentMembershipPredicate(workspaceId, userId),
      ))
      // Return snapshots in write order; step is local to one graph invocation.
      .orderBy(asc(agentCheckpoints.createdAt), asc(agentCheckpoints.checkpointId))
      .limit(MAX_DURABLE_CHECKPOINT_HISTORY + 1);

    if (rows.length > MAX_DURABLE_CHECKPOINT_HISTORY) {
      throw new ValidationError(
        `Agent checkpoint history exceeds the safe limit of ${MAX_DURABLE_CHECKPOINT_HISTORY}; no partial history was returned.`,
      );
    }
    return rows.map(row => cloneCheckpointRecord(this.toCheckpointRecord(row)));
  }
}
