import {
  foreignKey,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';
import { users } from './users';
import { workspaces } from './workspaces';

/** Immutable ownership binding for a globally unique agent thread ID. */
export const agentThreads = pgTable(
  'agent_threads',
  {
    threadId: text('thread_id').primaryKey(),
    workspaceId: text('workspace_id').notNull().references(() => workspaces.id, { onDelete: 'cascade' }),
    userId: text('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  table => [
    index('agent_threads_scope_idx').on(table.workspaceId, table.userId),
    uniqueIndex('agent_threads_thread_scope_unique').on(table.threadId, table.workspaceId, table.userId),
  ],
);

/**
 * Append-only agent state snapshots. Indexed tenant columns are constrained
 * to the immutable thread owner by a composite foreign key.
 */
export const agentCheckpoints = pgTable(
  'agent_checkpoints',
  {
    checkpointId: text('checkpoint_id').primaryKey(),
    threadId: text('thread_id').notNull(),
    workspaceId: text('workspace_id').notNull().references(() => workspaces.id, { onDelete: 'cascade' }),
    userId: text('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
    step: integer('step').notNull(),
    state: jsonb('state').$type<Record<string, unknown>>().notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  table => [
    index('agent_checkpoints_scope_thread_step_created_idx').on(
      table.workspaceId, table.userId, table.threadId, table.step, table.createdAt,
    ),
    index('agent_checkpoints_scope_thread_created_idx').on(
      table.workspaceId, table.userId, table.threadId, table.createdAt,
    ),
    foreignKey({
      name: 'agent_checkpoints_thread_scope_fk',
      columns: [table.threadId, table.workspaceId, table.userId],
      foreignColumns: [agentThreads.threadId, agentThreads.workspaceId, agentThreads.userId],
    }).onDelete('cascade'),
  ],
);
