import { readFile } from 'node:fs/promises';
import { describe, expect, it } from 'bun:test';
import { toolApprovalEvents, toolApprovals } from '../src/index';

const migrationUrl = new URL('../drizzle/0002_tool_approval_ledger.sql', import.meta.url);
const appendOnlyMigrationUrl = new URL('../drizzle/0003_tool_approval_events_append_only.sql', import.meta.url);
const journalUrl = new URL('../drizzle/meta/_journal.json', import.meta.url);
const snapshotUrl = new URL('../drizzle/meta/0003_snapshot.json', import.meta.url);
const previousSnapshotUrl = new URL('../drizzle/meta/0002_snapshot.json', import.meta.url);

describe('@debo/db approval ledger schema', () => {
  it('exposes canonical user, risk, parameter, expiry, consume and idempotency bindings', () => {
    expect(toolApprovals.workspaceId).toBeDefined();
    expect(toolApprovals.requestedBy).toBeDefined();
    expect(toolApprovals.agentRunId).toBeDefined();
    expect(toolApprovals.toolName).toBeDefined();
    expect(toolApprovals.riskTier).toBeDefined();
    expect(toolApprovals.parametersHash).toBeDefined();
    expect(toolApprovals.idempotencyKey).toBeDefined();
    expect(toolApprovals.expiresAt).toBeDefined();
    expect(toolApprovals.consumedAt).toBeDefined();
    expect(toolApprovals.updatedAt).toBeDefined();
  });

  it('defines tenant-bound lifecycle events with bounded metadata', () => {
    expect(toolApprovalEvents.approvalId).toBeDefined();
    expect(toolApprovalEvents.workspaceId).toBeDefined();
    expect(toolApprovalEvents.actorId).toBeDefined();
    expect(toolApprovalEvents.eventType).toBeDefined();
    expect(toolApprovalEvents.parametersHash).toBeDefined();
    expect(toolApprovalEvents.metadata).toBeDefined();
  });

  it('expires legacy unbound approvals before enforcing active-record constraints', async () => {
    const migration = await readFile(migrationUrl, 'utf8');
    const invalidation = migration.indexOf('WITH invalidated AS');
    const activeBinding = migration.indexOf('tool_approvals_active_binding_check');
    expect(invalidation).toBeGreaterThanOrEqual(0);
    expect(activeBinding).toBeGreaterThan(invalidation);
    expect(migration).toContain("SET status = 'expired'");
    expect(migration).toContain('ON CONFLICT (id) DO NOTHING');
    expect(migration).toContain('tool_approvals_idempotency_key_unique');
    expect(migration).toContain('tool_approval_events_approval_workspace_fk');
    expect(migration).toContain('consumed_at >= approved_at');
  });

  it('rejects direct update, delete and truncate of approval audit events', async () => {
    const migration = await readFile(appendOnlyMigrationUrl, 'utf8');
    expect(migration).toContain('BEFORE UPDATE OR DELETE ON tool_approval_events');
    expect(migration).toContain('BEFORE TRUNCATE ON tool_approval_events');
    expect(migration).toContain("TG_OP = 'DELETE' AND pg_trigger_depth() > 1");
    expect(migration).toContain("USING ERRCODE = '55000'");
    expect(migration).toContain('Nested FK-cascade deletes remain available');
  });

  it('keeps the migration journal and Drizzle snapshot chain aligned', async () => {
    const journal = JSON.parse(await readFile(journalUrl, 'utf8')) as {
      entries: Array<{ idx: number; version: string; tag: string; breakpoints: boolean }>;
    };
    const current = JSON.parse(await readFile(snapshotUrl, 'utf8')) as {
      prevId: string;
      tables: Record<
        string,
        { columns: Record<string, { primaryKey?: boolean; notNull?: boolean }> }
      >;
    };
    const previous = JSON.parse(await readFile(previousSnapshotUrl, 'utf8')) as { id: string };
    const latest = journal.entries.at(-1);
    expect(latest?.idx).toBe(3);
    expect(latest?.version).toBe('7');
    expect(latest?.tag).toBe('0003_tool_approval_events_append_only');
    expect(latest?.breakpoints).toBe(true);
    expect(current.prevId).toBe(previous.id);
    expect(current.tables['public.tool_approvals']?.columns['requested_by']).toBeDefined();
    expect(current.tables['public.tool_approvals']?.columns['consumed_at']).toBeDefined();
    expect(current.tables['public.tool_approval_events']).toBeDefined();
    expect(
      current.tables['public.tool_approval_events']?.columns['id'],
    ).toMatchObject({
      primaryKey: true,
      notNull: true,
    });
  });
});
