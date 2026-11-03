import { createHash, randomUUID } from 'node:crypto';
import { types as utilTypes } from 'node:util';
import type { DeboDatabase } from '@debo/db';
import { sql } from '@debo/db';
import { canonicalizeApprovalParameters, hashParameters, type RiskTier } from './approval';

export type ApprovalRole = 'member' | 'admin' | 'owner';
export type ApprovalStatus = 'pending' | 'approved' | 'rejected' | 'consumed' | 'expired';
export type ApprovalDecision = 'approved' | 'rejected';

export interface ApprovalActorContext {
  workspaceId: string;
  userId: string;
}

export interface ApprovalToolPolicy {
  /** Server-owned risk classification; never accepted from a request payload. */
  riskTier: Exclude<RiskTier, 'read'>;
  requestRole: ApprovalRole;
  approvalRole: ApprovalRole;
  executeRole: ApprovalRole;
  /** True only when the server has registered a real idempotent executor for this tool. */
  idempotentExecutorRegistered: true;
}

export type ApprovalToolPolicyRegistry = Readonly<Record<string, ApprovalToolPolicy>>;

export interface IssueApprovalInput {
  agentRunId: string;
  toolName: string;
  parameters: Record<string, unknown>;
  ttlMs?: number;
}

export interface ResolveApprovalInput {
  approvalId: string;
  toolName: string;
  decision: ApprovalDecision;
}

export interface ConsumeApprovalInput {
  approvalId: string;
  toolName: string;
  parameters: Record<string, unknown>;
}

export interface ApprovalLifecycleRecord {
  id: string;
  workspaceId: string;
  requestedBy: string;
  agentRunId: string;
  toolName: string;
  riskTier: Exclude<RiskTier, 'read'>;
  parametersHash: string;
  status: ApprovalStatus;
  expiresAt: string;
  createdAt: string;
}

export interface ConsumedApproval extends ApprovalLifecycleRecord {
  status: 'consumed';
  idempotencyKey: string;
  consumedAt: string;
  parameters: Record<string, unknown>;
}

interface ApprovalSqlRow {
  id: string;
  workspace_id: string;
  requested_by: string;
  agent_run_id: string;
  tool_name: string;
  risk_tier: string;
  parameters_hash: string;
  status: string;
  expires_at: Date | string;
  created_at: Date | string;
  arguments?: unknown;
  idempotency_key?: string;
  consumed_at?: Date | string | null;
}

const MAX_APPROVAL_TTL_MS = 15 * 60 * 1000;
const MAX_PARAMETERS_BYTES = 256 * 1024;
const TOOL_NAME_PATTERN = /^[A-Za-z][A-Za-z0-9_.:-]{0,127}$/;
const APPROVAL_ID_PATTERN = /^app_[A-Za-z0-9_-]{1,120}$/;

export class ApprovalLedgerUnavailableError extends Error {
  constructor() {
    super('Approval lifecycle is unavailable; no action was authorized.');
    this.name = 'ApprovalLedgerUnavailableError';
  }
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  if (
    value === null ||
    typeof value !== 'object' ||
    utilTypes.isProxy(value) ||
    Array.isArray(value)
  ) {
    return false;
  }
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function assertIdentifier(value: unknown, field: string): asserts value is string {
  if (
    typeof value !== 'string' ||
    value.length < 1 ||
    value.length > 256 ||
    value.trim() !== value ||
    /[\s\u0000-\u001f\u007f]/.test(value)
  ) {
    throw new Error(`Invalid ${field}.`);
  }
}

function snapshotOwnDataRecord(
  value: unknown,
  allowedKeys: readonly string[],
  requiredKeys: readonly string[],
): Record<string, unknown> {
  // Reject proxies before any reflection: even getPrototypeOf/ownKeys/descriptor
  // operations can execute attacker-controlled traps on a Proxy.
  if (!isPlainRecord(value)) throw new Error('Expected a safe plain data object.');

  const names = Object.getOwnPropertyNames(value);
  if (
    Object.getOwnPropertySymbols(value).length > 0 ||
    names.some(name => !allowedKeys.includes(name))
  ) {
    throw new Error('Unexpected properties in approval request.');
  }

  const snapshot: Record<string, unknown> = Object.create(null) as Record<string, unknown>;
  for (const name of names) {
    const descriptor = Object.getOwnPropertyDescriptor(value, name);
    if (!descriptor || !Object.prototype.hasOwnProperty.call(descriptor, 'value')) {
      throw new Error('Approval request fields must be own data properties.');
    }
    snapshot[name] = descriptor.value;
  }

  for (const key of requiredKeys) {
    if (!Object.prototype.hasOwnProperty.call(snapshot, key)) {
      throw new Error('Missing required approval request field.');
    }
  }
  return snapshot;
}

function normalizeActor(value: unknown): ApprovalActorContext {
  const snapshot = snapshotOwnDataRecord(
    value,
    ['workspaceId', 'userId'],
    ['workspaceId', 'userId'],
  );
  const workspaceId = snapshot.workspaceId;
  const userId = snapshot.userId;
  assertIdentifier(workspaceId, 'workspace ID');
  assertIdentifier(userId, 'user ID');
  return { workspaceId, userId };
}

function normalizeIssueInput(value: unknown): IssueApprovalInput {
  const snapshot = snapshotOwnDataRecord(
    value,
    ['agentRunId', 'toolName', 'parameters', 'ttlMs'],
    ['agentRunId', 'toolName', 'parameters'],
  );
  const agentRunId = snapshot.agentRunId;
  const toolName = snapshot.toolName;
  const parameters = snapshot.parameters;
  assertIdentifier(agentRunId, 'agent run ID');
  assertIdentifier(toolName, 'tool name');
  assertToolName(toolName);
  if (!isPlainRecord(parameters)) throw new Error('Approval parameters must be a plain JSON object.');
  return {
    agentRunId,
    toolName,
    parameters,
    ...(Object.prototype.hasOwnProperty.call(snapshot, 'ttlMs') ? { ttlMs: snapshot.ttlMs as number } : {}),
  };
}

function normalizeResolveInput(value: unknown): ResolveApprovalInput {
  const snapshot = snapshotOwnDataRecord(
    value,
    ['approvalId', 'toolName', 'decision'],
    ['approvalId', 'toolName', 'decision'],
  );
  const approvalId = snapshot.approvalId;
  const toolName = snapshot.toolName;
  const decision = snapshot.decision;
  assertIdentifier(approvalId, 'approval ID');
  assertApprovalId(approvalId);
  assertIdentifier(toolName, 'tool name');
  assertToolName(toolName);
  if (decision !== 'approved' && decision !== 'rejected') throw new Error('Invalid approval decision.');
  return { approvalId, toolName, decision };
}

function normalizeConsumeInput(value: unknown): ConsumeApprovalInput {
  const snapshot = snapshotOwnDataRecord(
    value,
    ['approvalId', 'toolName', 'parameters'],
    ['approvalId', 'toolName', 'parameters'],
  );
  const approvalId = snapshot.approvalId;
  const toolName = snapshot.toolName;
  const parameters = snapshot.parameters;
  assertIdentifier(approvalId, 'approval ID');
  assertApprovalId(approvalId);
  assertIdentifier(toolName, 'tool name');
  assertToolName(toolName);
  if (!isPlainRecord(parameters)) throw new Error('Approval parameters must be a plain JSON object.');
  return { approvalId, toolName, parameters };
}

function assertApprovalId(value: string): void {
  if (!APPROVAL_ID_PATTERN.test(value)) throw new Error('Invalid approval ID.');
}

function assertToolName(value: string): void {
  if (!TOOL_NAME_PATTERN.test(value)) throw new Error('Invalid tool name.');
}

function hashParametersFromCanonical(serialized: string): string {
  return createHash('sha256').update(serialized, 'utf8').digest('hex');
}

function cloneParameters(value: Record<string, unknown>): {
  parameters: Record<string, unknown>;
  parametersHash: string;
  serialized: string;
} {
  // Persist the exact descriptor-aware canonical snapshot. Do not serialize the
  // caller-owned object again: JSON.stringify can invoke inherited toJSON hooks.
  const serialized = canonicalizeApprovalParameters(value);
  if (Buffer.byteLength(serialized, 'utf8') > MAX_PARAMETERS_BYTES) {
    throw new Error('Approval parameters exceed the bounded JSON budget.');
  }

  const clone: unknown = JSON.parse(serialized);
  if (!isPlainRecord(clone)) throw new Error('Approval parameters must be a plain JSON object.');
  const parametersHash = hashParameters(clone);
  if (parametersHash !== hashParametersFromCanonical(serialized)) {
    throw new Error('Approval parameters changed during canonicalization.');
  }

  return { parameters: clone, parametersHash, serialized };
}

function asRows(result: unknown): ApprovalSqlRow[] {
  if (result === null || typeof result !== 'object' || !Array.isArray((result as { rows?: unknown }).rows)) {
    throw new Error('Unexpected database response.');
  }
  return (result as { rows: ApprovalSqlRow[] }).rows;
}

function isoTimestamp(value: Date | string | null | undefined): string {
  const date = value instanceof Date ? value : new Date(value ?? '');
  if (!Number.isFinite(date.getTime())) throw new Error('Invalid timestamp in approval ledger response.');
  return date.toISOString();
}

function lifecycleRecord(row: ApprovalSqlRow): ApprovalLifecycleRecord {
  if (
    typeof row.id !== 'string' ||
    typeof row.workspace_id !== 'string' ||
    typeof row.requested_by !== 'string' ||
    typeof row.agent_run_id !== 'string' ||
    typeof row.tool_name !== 'string' ||
    (row.risk_tier !== 'low' && row.risk_tier !== 'high' && row.risk_tier !== 'destructive') ||
    typeof row.parameters_hash !== 'string' ||
    !/^[a-f0-9]{64}$/.test(row.parameters_hash) ||
    !['pending', 'approved', 'rejected', 'consumed', 'expired'].includes(row.status)
  ) {
    throw new Error('Malformed approval ledger response.');
  }

  return {
    id: row.id,
    workspaceId: row.workspace_id,
    requestedBy: row.requested_by,
    agentRunId: row.agent_run_id,
    toolName: row.tool_name,
    riskTier: row.risk_tier,
    parametersHash: row.parameters_hash,
    status: row.status as ApprovalStatus,
    expiresAt: isoTimestamp(row.expires_at),
    createdAt: isoTimestamp(row.created_at),
  };
}

function membershipPredicate(actor: ApprovalActorContext, requiredRole: ApprovalRole) {
  // Authorization must use exactly one canonical membership row in the same
  // statement as the approval transition. workspace.owner_id alone is not a
  // membership and must not bypass missing or ambiguous membership records.
  return sql`(
    (
      SELECT count(*)
      FROM workspace_members wm_count
      WHERE wm_count.workspace_id = ${actor.workspaceId}
        AND wm_count.user_id = ${actor.userId}
    ) = 1
    AND EXISTS (
      SELECT 1 FROM workspace_members wm_role
      WHERE wm_role.workspace_id = ${actor.workspaceId}
        AND wm_role.user_id = ${actor.userId}
        AND CASE ${requiredRole}
          WHEN 'member' THEN wm_role.role IN ('member', 'admin', 'owner')
          WHEN 'admin' THEN wm_role.role IN ('admin', 'owner')
          WHEN 'owner' THEN wm_role.role = 'owner'
          ELSE false
        END
    )
  )`;
}

/**
 * Durable approval primitives. Every state transition and its event append are a
 * single SQL statement, because the configured Neon HTTP driver does not support
 * interactive transactions. This class does not execute tools or mint bearer tokens.
 */
export class ApprovalLedgerService {
  private readonly toolPolicies: ApprovalToolPolicyRegistry;

  constructor(
    private readonly db: DeboDatabase,
    policies: ApprovalToolPolicyRegistry,
  ) {
    const copy: Record<string, ApprovalToolPolicy> = Object.create(null) as Record<
      string,
      ApprovalToolPolicy
    >;
    for (const [name, policy] of Object.entries(policies)) {
      assertToolName(name);
      if (
        !policy ||
        (policy.riskTier !== 'low' && policy.riskTier !== 'high' && policy.riskTier !== 'destructive') ||
        !['member', 'admin', 'owner'].includes(policy.requestRole) ||
        !['member', 'admin', 'owner'].includes(policy.approvalRole) ||
        !['member', 'admin', 'owner'].includes(policy.executeRole) ||
        policy.idempotentExecutorRegistered !== true
      ) {
        throw new Error(`Invalid or non-executable approval policy for tool '${name}'.`);
      }
      copy[name] = Object.freeze({ ...policy });
    }
    this.toolPolicies = Object.freeze(copy);
  }

  private policyFor(toolName: string): ApprovalToolPolicy {
    assertToolName(toolName);
    if (!Object.prototype.hasOwnProperty.call(this.toolPolicies, toolName)) {
      throw new ApprovalLedgerUnavailableError();
    }
    const policy = this.toolPolicies[toolName];
    if (!policy || policy.idempotentExecutorRegistered !== true) {
      throw new ApprovalLedgerUnavailableError();
    }
    return policy;
  }

  private async executeRows(
    query: Parameters<DeboDatabase['execute']>[0],
  ): Promise<ApprovalSqlRow[]> {
    try {
      return asRows(await this.db.execute(query));
    } catch {
      throw new ApprovalLedgerUnavailableError();
    }
  }

  /**
   * Issues only for an explicitly registered non-read tool policy and a currently
   * authorized workspace member. IDs, idempotency keys, expiry and risk are server-owned.
   * No signed token is returned, and this method does not dispatch an action.
   */
  async issueApproval(
    actor: ApprovalActorContext,
    input: IssueApprovalInput,
  ): Promise<ApprovalLifecycleRecord> {
    const safeActor = normalizeActor(actor);
    const safeInput = normalizeIssueInput(input);
    const policy = this.policyFor(safeInput.toolName);
    const ttlMs = safeInput.ttlMs ?? MAX_APPROVAL_TTL_MS;
    if (!Number.isSafeInteger(ttlMs) || ttlMs < 1 || ttlMs > MAX_APPROVAL_TTL_MS) {
      throw new Error('Approval expiry must be between 1 ms and 15 minutes.');
    }

    const { parameters, parametersHash, serialized } = cloneParameters(safeInput.parameters);
    // Keep a local reference to the validated clone; never re-read caller-owned objects.
    void parameters;
    const approvalId = `app_${randomUUID().replace(/-/g, '')}`;
    const idempotencyKey = `idem_${randomUUID()}`;
    const eventId = `taev_${randomUUID().replace(/-/g, '')}`;

    const rows = await this.executeRows(sql`
      WITH inserted AS (
        INSERT INTO tool_approvals (
          id, workspace_id, agent_run_id, requested_by, tool_name, arguments,
          risk_tier, parameters_hash, idempotency_key, status, expires_at, created_at, updated_at
        )
        SELECT
          ${approvalId}, ${safeActor.workspaceId}, ${safeInput.agentRunId}, ${safeActor.userId},
          ${safeInput.toolName}, ${serialized}::jsonb, ${policy.riskTier}, ${parametersHash},
          ${idempotencyKey}, 'pending', now() + (${ttlMs} * interval '1 millisecond'), now(), now()
        WHERE ${membershipPredicate(safeActor, policy.requestRole)}
        RETURNING id, workspace_id, requested_by, agent_run_id, tool_name, risk_tier,
                  parameters_hash, status, expires_at, created_at
      ), logged AS (
        INSERT INTO tool_approval_events (
          id, approval_id, workspace_id, actor_id, event_type, parameters_hash, metadata, created_at
        )
        SELECT ${eventId}, i.id, i.workspace_id, ${safeActor.userId}, 'issued',
               i.parameters_hash, '{}'::jsonb, now()
        FROM inserted i
        RETURNING approval_id
      )
      SELECT i.id, i.workspace_id, i.requested_by, i.agent_run_id, i.tool_name,
             i.risk_tier, i.parameters_hash, i.status, i.expires_at, i.created_at
      FROM inserted i
      INNER JOIN logged l ON l.approval_id = i.id
    `);

    if (rows.length !== 1) throw new ApprovalLedgerUnavailableError();
    return lifecycleRecord(rows[0]!);
  }

  /**
   * Resolves a pending approval with current workspace-role verification. The decision
   * and immutable-by-contract event append commit together. Expired records are lazily
   * marked expired; no action is executed by this method.
   */
  async resolveApproval(
    actor: ApprovalActorContext,
    input: ResolveApprovalInput,
  ): Promise<ApprovalLifecycleRecord | null> {
    const safeActor = normalizeActor(actor);
    const safeInput = normalizeResolveInput(input);
    const policy = this.policyFor(safeInput.toolName);
    const eventId = `taev_${randomUUID().replace(/-/g, '')}`;

    const rows = await this.executeRows(sql`
      WITH changed AS (
        UPDATE tool_approvals a
        SET status = ${safeInput.decision},
            approved_by = CASE WHEN ${safeInput.decision} = 'approved' THEN ${safeActor.userId} ELSE NULL END,
            approved_at = CASE WHEN ${safeInput.decision} = 'approved' THEN now() ELSE NULL END,
            updated_at = now()
        WHERE a.id = ${safeInput.approvalId}
          AND a.workspace_id = ${safeActor.workspaceId}
          AND a.tool_name = ${safeInput.toolName}
          AND a.risk_tier = ${policy.riskTier}
          AND a.status = 'pending'
          AND a.expires_at > now()
          AND ${membershipPredicate(safeActor, policy.approvalRole)}
        RETURNING a.id, a.workspace_id, a.requested_by, a.agent_run_id, a.tool_name,
                  a.risk_tier, a.parameters_hash, a.status, a.expires_at, a.created_at
      ), logged AS (
        INSERT INTO tool_approval_events (
          id, approval_id, workspace_id, actor_id, event_type, parameters_hash, metadata, created_at
        )
        SELECT ${eventId}, c.id, c.workspace_id, ${safeActor.userId}, ${safeInput.decision},
               c.parameters_hash, jsonb_build_object('decision', ${safeInput.decision}), now()
        FROM changed c
        RETURNING approval_id
      )
      SELECT c.id, c.workspace_id, c.requested_by, c.agent_run_id, c.tool_name,
             c.risk_tier, c.parameters_hash, c.status, c.expires_at, c.created_at
      FROM changed c
      INNER JOIN logged l ON l.approval_id = c.id
    `);

    if (rows.length === 1) return lifecycleRecord(rows[0]!);
    return this.expireIfDue(safeActor, safeInput.approvalId, safeInput.toolName, policy, policy.approvalRole);
  }

  /**
   * Atomically consumes a matching approved row and appends the consumed event in the
   * same SQL statement. A replay, cross-user/workspace request, changed tool/risk/args,
   * expired row, or revoked membership returns null. The returned arguments come from
   * the canonical row, not the request. Callers must still use a real idempotent executor.
   */
  async consumeApprovedApproval(
    actor: ApprovalActorContext,
    input: ConsumeApprovalInput,
  ): Promise<ConsumedApproval | null> {
    const safeActor = normalizeActor(actor);
    const safeInput = normalizeConsumeInput(input);
    const policy = this.policyFor(safeInput.toolName);
    const { parametersHash } = cloneParameters(safeInput.parameters);
    const eventId = `taev_${randomUUID().replace(/-/g, '')}`;

    const rows = await this.executeRows(sql`
      WITH consumed AS (
        UPDATE tool_approvals a
        SET status = 'consumed', consumed_at = now(), updated_at = now()
        WHERE a.id = ${safeInput.approvalId}
          AND a.workspace_id = ${safeActor.workspaceId}
          AND a.requested_by = ${safeActor.userId}
          AND a.tool_name = ${safeInput.toolName}
          AND a.risk_tier = ${policy.riskTier}
          AND a.parameters_hash = ${parametersHash}
          AND a.status = 'approved'
          AND a.approved_by IS NOT NULL
          AND a.approved_at IS NOT NULL
          AND a.consumed_at IS NULL
          AND a.approved_at < a.expires_at
          AND a.expires_at > now()
          AND ${membershipPredicate(safeActor, policy.executeRole)}
        RETURNING a.id, a.workspace_id, a.requested_by, a.agent_run_id, a.tool_name,
                  a.arguments, a.risk_tier, a.parameters_hash, a.idempotency_key,
                  a.status, a.expires_at, a.created_at, a.consumed_at
      ), logged AS (
        INSERT INTO tool_approval_events (
          id, approval_id, workspace_id, actor_id, event_type, parameters_hash, metadata, created_at
        )
        SELECT ${eventId}, c.id, c.workspace_id, ${safeActor.userId}, 'consumed',
               c.parameters_hash, '{}'::jsonb, now()
        FROM consumed c
        RETURNING approval_id
      )
      SELECT c.id, c.workspace_id, c.requested_by, c.agent_run_id, c.tool_name,
             c.arguments, c.risk_tier, c.parameters_hash, c.idempotency_key,
             c.status, c.expires_at, c.created_at, c.consumed_at
      FROM consumed c
      INNER JOIN logged l ON l.approval_id = c.id
    `);

    if (rows.length !== 1) {
      await this.expireIfDue(safeActor, safeInput.approvalId, safeInput.toolName, policy, policy.executeRole);
      return null;
    }

    const row = rows[0]!;
    const base = lifecycleRecord(row);
    const storedValue = typeof row.arguments === 'string' ? JSON.parse(row.arguments) as unknown : row.arguments;
    if (!isPlainRecord(storedValue)) throw new ApprovalLedgerUnavailableError();
    const stored = cloneParameters(storedValue);
    if (
      stored.parametersHash !== parametersHash ||
      row.parameters_hash !== parametersHash ||
      typeof row.idempotency_key !== 'string' ||
      row.idempotency_key.length < 16 ||
      !row.consumed_at
    ) {
      // Consumption remains committed but no executor should run on inconsistent data.
      throw new ApprovalLedgerUnavailableError();
    }

    return {
      ...base,
      status: 'consumed',
      idempotencyKey: row.idempotency_key,
      consumedAt: isoTimestamp(row.consumed_at),
      parameters: stored.parameters,
    };
  }

  private async expireIfDue(
    actor: ApprovalActorContext,
    approvalId: string,
    toolName: string,
    policy: ApprovalToolPolicy,
    requiredRole: ApprovalRole,
  ): Promise<ApprovalLifecycleRecord | null> {
    const eventId = `taev_${randomUUID().replace(/-/g, '')}`;
    const rows = await this.executeRows(sql`
      WITH expired AS (
        UPDATE tool_approvals a
        SET status = 'expired', updated_at = now()
        WHERE a.id = ${approvalId}
          AND a.workspace_id = ${actor.workspaceId}
          AND a.tool_name = ${toolName}
          AND a.risk_tier = ${policy.riskTier}
          AND a.status IN ('pending', 'approved')
          AND a.expires_at <= now()
          AND ${membershipPredicate(actor, requiredRole)}
        RETURNING a.id, a.workspace_id, a.requested_by, a.agent_run_id, a.tool_name,
                  a.risk_tier, a.parameters_hash, a.status, a.expires_at, a.created_at
      ), logged AS (
        INSERT INTO tool_approval_events (
          id, approval_id, workspace_id, actor_id, event_type, parameters_hash, metadata, created_at
        )
        SELECT ${eventId}, e.id, e.workspace_id, 'system:expiry', 'expired',
               e.parameters_hash, jsonb_build_object('reason', 'expired before use'), now()
        FROM expired e
        RETURNING approval_id
      )
      SELECT e.id, e.workspace_id, e.requested_by, e.agent_run_id, e.tool_name,
             e.risk_tier, e.parameters_hash, e.status, e.expires_at, e.created_at
      FROM expired e
      INNER JOIN logged l ON l.approval_id = e.id
    `);

    return rows.length === 1 ? lifecycleRecord(rows[0]!) : null;
  }
}
