import { describe, expect, it } from 'bun:test';
import { ValidationError } from '@debo/types';
import type { TenantContext } from '@debo/types';
import { WorkflowScheduler } from '../src/scheduler';

const tenantContext: TenantContext = {
  workspaceId: 'ws_scheduler_test',
  userId: 'usr_scheduler_test',
  role: 'owner',
};
const cron = '0 * * * *';

describe('WorkflowScheduler production boundary and payload isolation', () => {
  it('fails closed outside explicit development/test environments', async () => {
    const scheduler = new WorkflowScheduler('production');

    await expect(
      scheduler.createSchedule(tenantContext, { taskId: 'demo.task', cron }),
    ).rejects.toThrow(/not supported outside development\/test/);
    await expect(scheduler.listSchedules(tenantContext)).rejects.toThrow(
      /not supported outside development\/test/,
    );
    await expect(
      scheduler.executeScheduledRun('missing', async () => null),
    ).rejects.toThrow(/not supported outside development\/test/);

    const stagingScheduler = new WorkflowScheduler('staging');
    await expect(stagingScheduler.listSchedules(tenantContext)).rejects.toThrow(
      /not supported outside development\/test/,
    );
  });

  it('clones nested payloads on input, returned records, lists, and execution dispatch', async () => {
    const scheduler = new WorkflowScheduler('test');
    const inputPayload = {
      nested: { label: 'canonical' },
      items: [{ value: 1 }],
    };
    const created = await scheduler.createSchedule(tenantContext, {
      taskId: 'demo.task',
      cron,
      payload: inputPayload,
    });

    inputPayload.nested.label = 'mutated input';
    (created.payload['nested'] as Record<string, unknown>)['label'] = 'mutated response';

    const listed = await scheduler.listSchedules(tenantContext);
    (listed[0]!.payload['nested'] as Record<string, unknown>)['label'] = 'mutated list';

    let executionLabel = '';
    await scheduler.executeScheduledRun(created.id, async (_context, payload) => {
      const nested = payload['nested'] as Record<string, unknown>;
      executionLabel = nested['label'] as string;
      nested['label'] = 'mutated executor payload';
      (payload['items'] as Array<Record<string, unknown>>)[0]!['value'] = 99;
      return { accepted: true };
    });

    expect(executionLabel).toBe('canonical');
    const finalList = await scheduler.listSchedules(tenantContext);
    expect((finalList[0]!.payload['nested'] as Record<string, unknown>)['label']).toBe(
      'canonical',
    );
    expect((finalList[0]!.payload['items'] as Array<Record<string, unknown>>)[0]!['value']).toBe(
      1,
    );
  });

  it('rejects accessors without invoking them and rejects non-JSON or unsafe payloads', async () => {
    const scheduler = new WorkflowScheduler('test');
    let getterCalls = 0;
    const accessorPayload = Object.defineProperty({}, '__recursionDepth', {
      enumerable: true,
      get() {
        getterCalls += 1;
        return 0;
      },
    }) as Record<string, unknown>;

    await expect(
      scheduler.createSchedule(tenantContext, {
        taskId: 'demo.task',
        cron,
        payload: accessorPayload,
      }),
    ).rejects.toThrow(ValidationError);
    expect(getterCalls).toBe(0);

    const cyclicPayload: Record<string, unknown> = {};
    cyclicPayload['self'] = cyclicPayload;
    await expect(
      scheduler.createSchedule(tenantContext, {
        taskId: 'demo.task',
        cron,
        payload: cyclicPayload,
      }),
    ).rejects.toThrow(ValidationError);

    const unsafePayload = JSON.parse('{"constructor":"unsafe"}') as Record<string, unknown>;
    await expect(
      scheduler.createSchedule(tenantContext, {
        taskId: 'demo.task',
        cron,
        payload: unsafePayload,
      }),
    ).rejects.toThrow(ValidationError);
  });

  it('requires numeric recursion depth and a positive maximum depth', async () => {
    const scheduler = new WorkflowScheduler('test');

    await expect(
      scheduler.createSchedule(tenantContext, {
        taskId: 'demo.task',
        cron,
        payload: { __recursionDepth: '1' },
      }),
    ).rejects.toThrow(ValidationError);

    await expect(
      scheduler.createSchedule(tenantContext, {
        taskId: 'demo.task',
        cron,
        maxRecursionDepth: 0,
      }),
    ).rejects.toThrow(ValidationError);
  });
});
