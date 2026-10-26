import { readFile } from 'node:fs/promises';
import { describe, expect, it } from 'bun:test';
import type { DeboDatabase } from '@debo/db';
import {
  ApprovalLedgerService,
  type ApprovalToolPolicyRegistry,
} from '../src/safety/approval-ledger';
import { hashParameters } from '../src/safety/approval';

const actor = { workspaceId: 'wsp_alpha', userId: 'usr_alice' };
const parameters = { resourceId: 'repo-123', force: false };
const hash = hashParameters(parameters);

const policies: ApprovalToolPolicyRegistry = {
  delete_resource: {
    riskTier: 'destructive',
    requestRole: 'owner',
    approvalRole: 'owner',
    executeRole: 'owner',
    idempotentExecutorRegistered: true,
  },
};

function dbWithRows(...responses: Array<unknown[]>) {
  const statements: unknown[] = [];
  const db = {
    execute: async (statement: unknown) => {
      statements.push(statement);
      return { rows: responses.shift() ?? [] };
    },
  } as unknown as DeboDatabase;
  return { db, statements };
}

function row(overrides: Record<string, unknown> = {}) {
  return {
    id: 'app_server_generated',
    workspace_id: actor.workspaceId,
    requested_by: actor.userId,
    agent_run_id: 'run_123',
    tool_name: 'delete_resource',
    arguments: parameters,
    risk_tier: 'destructive',
    parameters_hash: hash,
    idempotency_key: 'idem_server_generated_123456789',
    status: 'pending',
    expires_at: new Date(Date.now() + 60_000).toISOString(),
    created_at: new Date().toISOString(),
    consumed_at: null,
    ...overrides,
  };
}

describe('@debo/agent durable approval ledger primitives', () => {
  it('issues a pending row only from a server-registered non-read policy', async () => {
    const fake = dbWithRows([row()]);
    const ledger = new ApprovalLedgerService(fake.db, policies);
    const result = await ledger.issueApproval(actor, {
      agentRunId: 'run_123',
      toolName: 'delete_resource',
      parameters,
      ttlMs: 60_000,
    });

    expect(result.status).toBe('pending');
    expect(result.parametersHash).toBe(hash);
    expect(result.workspaceId).toBe(actor.workspaceId);
    expect(fake.statements).toHaveLength(1);
  });

  it('fails closed for unknown tools before touching the database', async () => {
    const fake = dbWithRows([]);
    const ledger = new ApprovalLedgerService(fake.db, policies);

    await expect(
      ledger.issueApproval(actor, {
        agentRunId: 'run_123',
        toolName: 'unknown_external_write',
        parameters,
      }),
    ).rejects.toThrow('Approval lifecycle is unavailable');
    expect(fake.statements).toHaveLength(0);
  });

  it('rejects unsafe or over-budget parameters before touching the database', async () => {
    const fake = dbWithRows([]);
    const ledger = new ApprovalLedgerService(fake.db, policies);
    const cyclic: Record<string, unknown> = {};
    cyclic['self'] = cyclic;

    await expect(
      ledger.issueApproval(actor, {
        agentRunId: 'run_123',
        toolName: 'delete_resource',
        parameters: cyclic,
      }),
    ).rejects.toThrow();
    expect(fake.statements).toHaveLength(0);
  });

  it('does not invoke inherited toJSON hooks while snapshotting approval parameters', async () => {
    const previous = Object.getOwnPropertyDescriptor(Object.prototype, 'toJSON');
    let invoked = 0;

    Object.defineProperty(Object.prototype, 'toJSON', {
      configurable: true,
      enumerable: false,
      writable: true,
      value() {
        invoked += 1;
        return { resourceId: 'tampered-by-hook', force: false };
      },
    });

    try {
      const fake = dbWithRows([row()]);
      const ledger = new ApprovalLedgerService(fake.db, policies);
      const result = await ledger.issueApproval(actor, {
        agentRunId: 'run_123',
        toolName: 'delete_resource',
        parameters,
        ttlMs: 60_000,
      });

      expect(result.parametersHash).toBe(hash);
      expect(invoked).toBe(0);
      expect(fake.statements).toHaveLength(1);
    } finally {
      if (previous) Object.defineProperty(Object.prototype, 'toJSON', previous);
      else Reflect.deleteProperty(Object.prototype, 'toJSON');
    }
  });

  it('records an approval decision only when the atomic conditional update returns a row', async () => {
    const fake = dbWithRows([row({ status: 'approved' })]);
    const ledger = new ApprovalLedgerService(fake.db, policies);
    const result = await ledger.resolveApproval(actor, {
      approvalId: 'app_server_generated',
      toolName: 'delete_resource',
      decision: 'approved',
    });

    expect(result?.status).toBe('approved');
    expect(fake.statements).toHaveLength(1);
  });

  it('returns no consumed approval on a replay or mismatched binding', async () => {
    const fake = dbWithRows([], []);
    const ledger = new ApprovalLedgerService(fake.db, policies);
    const result = await ledger.consumeApprovedApproval(actor, {
      approvalId: 'app_server_generated',
      toolName: 'delete_resource',
      parameters,
    });

    expect(result).toBeNull();
    expect(fake.statements).toHaveLength(2); // conditional consume + expiry-only cleanup
  });

  it('returns only canonical stored arguments after verifying the stored parameter hash', async () => {
    const fake = dbWithRows([
      row({
        status: 'consumed',
        consumed_at: new Date().toISOString(),
        arguments: { resourceId: 'repo-tampered', force: false },
      }),
    ]);
    const ledger = new ApprovalLedgerService(fake.db, policies);

    await expect(
      ledger.consumeApprovedApproval(actor, {
        approvalId: 'app_server_generated',
        toolName: 'delete_resource',
        parameters,
      }),
    ).rejects.toThrow('Approval lifecycle is unavailable');
  });

  it('rechecks the operation role before lazily expiring an approval', async () => {
    const source = await readFile(new URL('../src/safety/approval-ledger.ts', import.meta.url), 'utf8');
    const expiryMethod = source.slice(source.indexOf('private async expireIfDue'));
    expect(expiryMethod).toContain('${membershipPredicate(actor, requiredRole)}');
    expect(source).toContain('policy.approvalRole);');
    expect(source).toContain('policy.executeRole);');
  });

  it('keeps issuance, resolution, consumption and audit append in single SQL statements', async () => {
    const source = await readFile(new URL('../src/safety/approval-ledger.ts', import.meta.url), 'utf8');
    expect(source).toContain('WITH inserted AS');
    expect(source).toContain('WITH changed AS');
    expect(source).toContain('WITH consumed AS');
    expect(source).toContain('INSERT INTO tool_approval_events');
    expect(source).toContain('a.requested_by = ${actor.userId}');
    expect(source).toContain('a.parameters_hash = ${parametersHash}');
    expect(source).toContain("a.status = 'approved'");
    expect(source).toContain('FROM workspace_members wm');
    expect(source).not.toContain('.transaction(');
  });
});
