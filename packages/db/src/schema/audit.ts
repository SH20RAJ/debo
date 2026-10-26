import { sql } from 'drizzle-orm';
import {
  check,
  foreignKey,
  index,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';
import { users } from './users';
import { workspaces } from './workspaces';

export const auditLogs = pgTable(
  'audit_logs',
  {
    id: text('id').primaryKey(), // aud_*
    workspaceId: text('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    actorId: text('actor_id').notNull(),
    action: text('action').notNull(),
    targetType: text('target_type').notNull(),
    targetId: text('target_id').notNull(),
    ipAddress: text('ip_address'),
    userAgent: text('user_agent'),
    metadata: jsonb('metadata').default({}).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  table => [
    index('audit_logs_workspace_idx').on(table.workspaceId),
    index('audit_logs_actor_idx').on(table.actorId),
  ],
);

export const toolApprovals = pgTable(
  'tool_approvals',
  {
    id: text('id').primaryKey(), // app_*
    workspaceId: text('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    agentRunId: text('agent_run_id').notNull(),
    requestedBy: text('requested_by').references(() => users.id, { onDelete: 'cascade' }),
    toolName: text('tool_name').notNull(),
    arguments: jsonb('arguments').notNull(),
    riskTier: text('risk_tier', { enum: ['low', 'high', 'destructive'] }),
    parametersHash: text('parameters_hash'),
    idempotencyKey: text('idempotency_key'),
    status: text('status', { enum: ['pending', 'approved', 'rejected', 'consumed', 'expired'] })
      .default('pending')
      .notNull(),
    approvedBy: text('approved_by'),
    approvedAt: timestamp('approved_at', { withTimezone: true }),
    expiresAt: timestamp('expires_at', { withTimezone: true }),
    consumedAt: timestamp('consumed_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  table => [
    index('tool_approvals_workspace_idx').on(table.workspaceId),
    index('tool_approvals_run_idx').on(table.agentRunId),
    index('tool_approvals_workspace_status_expiry_idx').on(
      table.workspaceId,
      table.status,
      table.expiresAt,
    ),
    uniqueIndex('tool_approvals_id_workspace_unique').on(table.id, table.workspaceId),
    uniqueIndex('tool_approvals_idempotency_key_unique').on(table.idempotencyKey),
    check(
      'tool_approvals_status_check',
      sql`${table.status} in ('pending', 'approved', 'rejected', 'consumed', 'expired')`,
    ),
    check(
      'tool_approvals_active_binding_check',
      sql`${table.status} not in ('pending', 'approved', 'consumed') or (${table.requestedBy} is not null and ${table.riskTier} is not null and ${table.parametersHash} is not null and ${table.expiresAt} is not null and ${table.idempotencyKey} is not null)`,
    ),
    check(
      'tool_approvals_approved_state_check',
      sql`${table.status} <> 'approved' or (${table.approvedBy} is not null and ${table.approvedAt} is not null and ${table.consumedAt} is null and ${table.approvedAt} < ${table.expiresAt})`,
    ),
    check(
      'tool_approvals_consumed_state_check',
      sql`${table.status} <> 'consumed' or (${table.approvedBy} is not null and ${table.approvedAt} is not null and ${table.consumedAt} is not null and ${table.consumedAt} >= ${table.approvedAt} and ${table.consumedAt} < ${table.expiresAt})`,
    ),
    check(
      'tool_approvals_pending_state_check',
      sql`${table.status} <> 'pending' or (${table.approvedBy} is null and ${table.approvedAt} is null and ${table.consumedAt} is null)`,
    ),
    check(
      'tool_approvals_parameters_hash_check',
      sql`${table.parametersHash} is null or ${table.parametersHash} ~ '^[a-f0-9]{64}$'`,
    ),
    check(
      'tool_approvals_risk_tier_check',
      sql`${table.riskTier} is null or ${table.riskTier} in ('low', 'high', 'destructive')`,
    ),
    check(
      'tool_approvals_idempotency_key_check',
      sql`${table.idempotencyKey} is null or length(${table.idempotencyKey}) between 16 and 128`,
    ),
    check(
      'tool_approvals_expiry_check',
      sql`${table.expiresAt} is null or (${table.expiresAt} > ${table.createdAt} and ${table.expiresAt} <= ${table.createdAt} + interval '15 minutes')`,
    ),
  ],
);

// Migration 0003 installs direct-DML append-only guards. Nested FK cascades remain allowed for tenant erasure;
// privileged database owners can still alter triggers, so least-privilege database roles remain required.
export const toolApprovalEvents = pgTable(
  'tool_approval_events',
  {
    id: text('id').primaryKey(), // taev_*
    approvalId: text('approval_id').notNull(),
    workspaceId: text('workspace_id').notNull(),
    actorId: text('actor_id').notNull(),
    eventType: text('event_type', {
      enum: [
        'issued',
        'approved',
        'rejected',
        'expired',
        'consumed',
        'execution_started',
        'execution_succeeded',
        'execution_failed',
        'reconciled',
      ],
    }).notNull(),
    parametersHash: text('parameters_hash'),
    metadata: jsonb('metadata').default({}).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  table => [
    foreignKey({
      columns: [table.approvalId, table.workspaceId],
      foreignColumns: [toolApprovals.id, toolApprovals.workspaceId],
      name: 'tool_approval_events_approval_workspace_fk',
    }).onDelete('cascade'),
    index('tool_approval_events_approval_idx').on(table.approvalId),
    index('tool_approval_events_workspace_created_idx').on(table.workspaceId, table.createdAt),
    check(
      'tool_approval_events_event_type_check',
      sql`${table.eventType} in ('issued', 'approved', 'rejected', 'expired', 'consumed', 'execution_started', 'execution_succeeded', 'execution_failed', 'reconciled')`,
    ),
    check(
      'tool_approval_events_parameters_hash_check',
      sql`${table.parametersHash} is null or ${table.parametersHash} ~ '^[a-f0-9]{64}$'`,
    ),
    check(
      'tool_approval_events_metadata_size_check',
      sql`octet_length(${table.metadata}::text) <= 16384`,
    ),
  ],
);
