import { describe, expect, it } from 'bun:test';
import { DegradedMemoryProvider, MemoryService } from '@debo/memory';
import { DurableCheckpointRequiredError, type AgentCheckpointer } from '../src/checkpointer';
import { createSupervisorGraph } from '../src/specialists/supervisor';

const testSecret = 'test-only-secret-key-long-enough';

function withProductionNodeEnv(run: () => void): void {
  const previous = process.env.NODE_ENV;
  process.env.NODE_ENV = 'production';
  try {
    run();
  } finally {
    if (previous === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = previous;
  }
}

describe('SupervisorGraph production checkpoint gate', () => {
  it('rejects default process-local checkpointing in production', () => {
    const memoryService = new MemoryService(new DegradedMemoryProvider());
    withProductionNodeEnv(() => {
      expect(() => createSupervisorGraph({ memoryService, secretKey: testSecret }))
        .toThrow(DurableCheckpointRequiredError);
    });
  });

  it('does not trust an adapter that only self-declares durability', () => {
    const memoryService = new MemoryService(new DegradedMemoryProvider());
    const unverifiedAdapter = { durability: 'durable' } as unknown as AgentCheckpointer;
    withProductionNodeEnv(() => {
      expect(() => createSupervisorGraph({
        memoryService,
        secretKey: testSecret,
        checkpointer: unverifiedAdapter,
      })).toThrow(DurableCheckpointRequiredError);
    });
  });
});
