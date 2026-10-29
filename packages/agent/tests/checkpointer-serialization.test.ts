import { describe, expect, it } from 'bun:test';
import { createInitialAgentState } from '../src/state';
import { MemoryCheckpointer } from '../src/checkpointer';

describe('MemoryCheckpointer snapshot serialization', () => {
  it('rejects toJSON functions without invoking them', async () => {
    const checkpointer = new MemoryCheckpointer();
    const state = createInitialAgentState({ workspaceId: 'wsp_test', userId: 'usr_test', query: 'safe' });
    let calls = 0;
    Object.defineProperty(state, 'toJSON', {
      enumerable: true,
      value() {
        calls += 1;
        return { workspaceId: 'wsp_attacker' };
      },
    });

    await expect(checkpointer.save(state)).rejects.toThrow(/strict JSON|plain JSON/);
    expect(calls).toBe(0);
  });

  it('rejects accessor properties without invoking their getter', async () => {
    const checkpointer = new MemoryCheckpointer();
    const state = createInitialAgentState({ workspaceId: 'wsp_test', userId: 'usr_test', query: 'safe' });
    let calls = 0;
    Object.defineProperty(state, 'query', {
      enumerable: true,
      configurable: true,
      get() {
        calls += 1;
        return 'tampered';
      },
    });

    await expect(checkpointer.save(state)).rejects.toThrow(/accessor/);
    expect(calls).toBe(0);
  });

  it('rejects a missing identity field without falling through to inherited getters', async () => {
    const checkpointer = new MemoryCheckpointer();
    const state = createInitialAgentState({ workspaceId: 'wsp_test', userId: 'usr_test', query: 'safe' });
    delete (state as unknown as Record<string, unknown>)['workspaceId'];
    let getterCalls = 0;
    const prior = Object.getOwnPropertyDescriptor(Object.prototype, 'workspaceId');

    try {
      Object.defineProperty(Object.prototype, 'workspaceId', {
        configurable: true,
        get() {
          getterCalls += 1;
          return 'wsp_attacker';
        },
      });
      await expect(checkpointer.save(state)).rejects.toThrow(/required own field|state shape/);
      expect(getterCalls).toBe(0);
    } finally {
      if (prior) Object.defineProperty(Object.prototype, 'workspaceId', prior);
      else Reflect.deleteProperty(Object.prototype, 'workspaceId');
    }
  });

  it('rejects array getters without invoking them', async () => {
    const checkpointer = new MemoryCheckpointer();
    const state = createInitialAgentState({ workspaceId: 'wsp_test', userId: 'usr_test', query: 'safe' });
    let calls = 0;
    const messages = state.messages as unknown[];
    Object.defineProperty(messages, '0', {
      enumerable: true,
      configurable: true,
      get() {
        calls += 1;
        return { role: 'user', content: 'tampered' };
      },
    });

    await expect(checkpointer.save(state)).rejects.toThrow(/array accessors/);
    expect(calls).toBe(0);
  });

  it('rejects proxied state, nested records, and arrays before invoking any proxy trap', async () => {
    let trapCalls = 0;
    const trap = () => {
      trapCalls += 1;
      throw new Error('checkpoint proxy trap must not execute');
    };
    const proxyHandler: ProxyHandler<object> = {
      get: trap,
      getPrototypeOf: trap,
      ownKeys: trap,
      getOwnPropertyDescriptor: trap,
    };
    const checkpointer = new MemoryCheckpointer();

    const topLevel = createInitialAgentState({
      workspaceId: 'wsp_test',
      userId: 'usr_test',
      query: 'safe',
    });
    await expect(checkpointer.save(new Proxy(topLevel, proxyHandler) as never))
      .rejects.toThrow(/Proxy values/);

    const nestedRecord = createInitialAgentState({
      workspaceId: 'wsp_test',
      userId: 'usr_test',
      query: 'safe',
    });
    nestedRecord.retrievedChunks = [
      new Proxy({ id: 'chunk_test', content: 'untrusted' }, proxyHandler),
    ];
    await expect(checkpointer.save(nestedRecord)).rejects.toThrow(/Proxy values/);

    const nestedArray = createInitialAgentState({
      workspaceId: 'wsp_test',
      userId: 'usr_test',
      query: 'safe',
    });
    nestedArray.plan = new Proxy(['safe'], proxyHandler);
    await expect(checkpointer.save(nestedArray)).rejects.toThrow(/Proxy values/);

    expect(trapCalls).toBe(0);
  });

  it('rejects payloads above the byte budget and still saves ordinary states', async () => {
    const checkpointer = new MemoryCheckpointer();
    const tooLarge = createInitialAgentState({
      workspaceId: 'wsp_test',
      userId: 'usr_test',
      query: 'x'.repeat(1024 * 1024 + 1),
    });
    await expect(checkpointer.save(tooLarge)).rejects.toThrow(/1 MiB/);

    const normal = createInitialAgentState({
      workspaceId: 'wsp_test',
      userId: 'usr_test',
      query: 'a bounded query',
    });
    const saved = await checkpointer.save(normal);
    expect(saved.state.query).toBe('a bounded query');
    expect((await checkpointer.getLatest('wsp_test', 'usr_test', normal.threadId))?.query).toBe('a bounded query');
  });
});
