import { readFile } from 'node:fs/promises';
import { describe, expect, it } from 'bun:test';
import { PgDialect, type DeboDatabase } from '@debo/db';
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

  it('requires exactly one current workspace membership in the same approval statement', async () => {
    const fake = dbWithRows([row()]);
    const ledger = new ApprovalLedgerService(fake.db, policies);
    await ledger.issueApproval(actor, {
      agentRunId: 'run_123',
      toolName: 'delete_resource',
      parameters,
      ttlMs: 60_000,
    });

    const query = new PgDialect().sqlToQuery(fake.statements[0] as never).sql;
    expect(query).toMatch(/SELECT count\\(\\*\\)\\s+FROM workspace_members wm_count/);
    expect(query).toMatch(/\\)\\s*=\\s*1/);
    expect(query).toMatch(/FROM workspace_members wm_role/);
    expect(query).not.toContain('owner_id');
    expect(query).not.toMatch(/\\bOR\\s+EXISTS\\b/);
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

  it(
    'rejects proxied actors, request envelopes, and top-level parameter records before traps or SQL',
    async () => {
      let trapCalls = 0;
      const trap = () => {
        trapCalls += 1;
        throw new Error('approval request proxy trap must not execute');
      };
      const proxied = <T extends object>(value: T): T =>
        new Proxy(value, {
          get: trap,
          getPrototypeOf: trap,
          ownKeys: trap,
          getOwnPropertyDescriptor: trap,
        });
      const fake = dbWithRows([row()]);
      const ledger = new ApprovalLedgerService(fake.db, policies);

      await expect(
        ledger.issueApproval(proxied({ ...actor }) as never, {
          agentRunId: 'run_123',
          toolName: 'delete_resource',
          parameters,
        }),
      ).rejects.toThrow();
      await expect(
        ledger.issueApproval(
          actor,
          proxied({ agentRunId: 'run_123', toolName: 'delete_resource', parameters }) as never,
        ),
      ).rejects.toThrow();
      await expect(
        ledger.issueApproval(actor, {
          agentRunId: 'run_123',
          toolName: 'delete_resource',
          parameters: proxied({ resourceId: 'repo-123' }),
        }),
      ).rejects.toThrow();
      await expect(
        ledger.issueApproval(actor, {
          agentRunId: 'run_123',
          toolName: 'delete_resource',
          parameters: { nested: proxied({ value: 'secret' }) },
        }),
      ).rejects.toThrow();
      await expect(
        ledger.resolveApproval(
          actor,
          proxied({
            approvalId: 'app_server_generated',
            toolName: 'delete_resource',
            decision: 'approved',
          }) as never,
        ),
      ).rejects.toThrow();
      await expect(
        ledger.consumeApprovedApproval(
          actor,
          proxied({ approvalId: 'app_server_generated', toolName: 'delete_resource', parameters }) as never,
        ),
      ).rejects.toThrow();
      await expect(
        ledger.consumeApprovedApproval(actor, {
          approvalId: 'app_server_generated',
          toolName: 'delete_resource',
          parameters: proxied({ resourceId: 'repo-123' }),
        }),
      ).rejects.toThrow();

      expect(trapCalls).toBe(0);
      expect(fake.statements).toHaveLength(0);
    },
  );

  it(
    'rejects accessor-backed actor and request fields without invoking getters or SQL',
    async () => {
      let getterCalls = 0;
      const getter = () => {
        getterCalls += 1;
        return 'must-not-be-read';
      };
      const accessorActor = Object.defineProperty({ userId: actor.userId }, 'workspaceId', {
        enumerable: true,
        configurable: true,
        get: getter,
      });
      const issueInput = Object.defineProperty({ toolName: 'delete_resource', parameters }, 'agentRunId', {
        enumerable: true,
        configurable: true,
        get: getter,
      });
      const resolveInput = Object.defineProperty(
        { approvalId: 'app_server_generated', toolName: 'delete_resource' },
        'decision',
        {
          enumerable: true,
          configurable: true,
          get: getter,
        },
      );
      const consumeInput = Object.defineProperty(
        { approvalId: 'app_server_generated', toolName: 'delete_resource' },
        'parameters',
        {
          enumerable: true,
          configurable: true,
          get: getter,
        },
      );
      const nestedAccessor = Object.defineProperty({}, 'secret', {
        enumerable: true,
        configurable: true,
        get: getter,
      });
      const accessorArray = new Array(1);
      Object.defineProperty(accessorArray, 0, {
        enumerable: true,
        configurable: true,
        get: getter,
      });
      const fake = dbWithRows([row()]);
      const ledger = new ApprovalLedgerService(fake.db, policies);

      await expect(
        ledger.issueApproval(accessorActor as never, {
          agentRunId: 'run_123',
          toolName: 'delete_resource',
          parameters,
        }),
      ).rejects.toThrow();
      await expect(ledger.issueApproval(actor, issueInput as never)).rejects.toThrow();
      await expect(ledger.resolveApproval(actor, resolveInput as never)).rejects.toThrow();
      await expect(ledger.consumeApprovedApproval(actor, consumeInput as never)).rejects.toThrow();
      await expect(
        ledger.issueApproval(actor, {
          agentRunId: 'run_123',
          toolName: 'delete_resource',
          parameters: { nested: nestedAccessor },
        }),
      ).rejects.toThrow();
      await expect(
        ledger.issueApproval(actor, {
          agentRunId: 'run_123',
          toolName: 'delete_resource',
          parameters: { values: accessorArray },
        }),
      ).rejects.toThrow();

      expect(getterCalls).toBe(0);
      expect(fake.statements).toHaveLength(0);
    },
  );

  it('rejects unknown and symbol-bearing approval envelopes before database access', async () => {
    const fake = dbWithRows([row()]);
    const ledger = new ApprovalLedgerService(fake.db, policies);
    const unknownField = {
      agentRunId: 'run_123',
      toolName: 'delete_resource',
      parameters,
      riskTier: 'read',
    };
    const symbolField = {
      approvalId: 'app_server_generated',
      toolName: 'delete_resource',
      decision: 'approved',
    };
    Object.defineProperty(symbolField, Symbol('untrusted-policy'), { value: 'read' });

    await expect(ledger.issueApproval(actor, unknownField as never)).rejects.toThrow();
    await expect(ledger.resolveApproval(actor, symbolField as never)).rejects.toThrow();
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
    expect(source).toContain('a.requested_by = ${safeActor.userId}');
    expect(source).toContain('a.parameters_hash = ${parametersHash}');
    expect(source).toContain("a.status = 'approved'");
    expect(source).toContain('FROM workspace_members wm');
    const publicMethods = source.slice(
      source.indexOf('async issueApproval'),
      source.indexOf('private async expireIfDue'),
    );
    expect(publicMethods).toContain('membershipPredicate(safeActor, policy.requestRole)');
    expect(publicMethods).toContain('membershipPredicate(safeActor, policy.approvalRole)');
    expect(publicMethods).toContain('membershipPredicate(safeActor, policy.executeRole)');
    expect(publicMethods).not.toContain('membershipPredicate(actor,');
    expect(publicMethods).not.toContain('actor.workspaceId');
    expect(publicMethods).not.toContain('actor.userId');
    expect(source).not.toContain('.transaction(');
  });
});
