import { afterEach, describe, expect, it } from 'bun:test';
import { MemoryRateLimiter } from '@debo/mcp';

describe('MemoryRateLimiter bounded state', () => {
  const realNow = Date.now;

  afterEach(() => {
    Date.now = realNow;
  });

  it('fails closed at capacity without evicting active counters, then reclaims expired buckets', () => {
    let now = 10_000;
    Date.now = () => now;

    const limiter = new MemoryRateLimiter({ limit: 1, windowMs: 1_000, maxEntries: 2 });

    expect(limiter.check('workspace-a:user-a').allowed).toBe(true);
    expect(limiter.check('workspace-b:user-b').allowed).toBe(true);
    expect(limiter.check('workspace-c:user-c')).toEqual({
      allowed: false,
      remaining: 0,
      resetMs: 1_000,
    });

    // Capacity pressure must not evict an active bucket and reset its quota.
    expect(limiter.check('workspace-a:user-a').allowed).toBe(false);

    now += 1_000;
    expect(limiter.check('workspace-c:user-c').allowed).toBe(true);
    expect(limiter.check('workspace-a:user-a').allowed).toBe(true);
  });

  it('rejects invalid limits, windows, and bucket capacities', () => {
    expect(() => new MemoryRateLimiter({ limit: 0 })).toThrow(/limit must be a positive safe integer/);
    expect(() => new MemoryRateLimiter({ limit: 1.5 })).toThrow(/limit must be a positive safe integer/);
    expect(() => new MemoryRateLimiter({ windowMs: 0 })).toThrow(/windowMs must be a positive safe integer/);
    expect(() => new MemoryRateLimiter({ maxEntries: 0 })).toThrow(/maxEntries must be a positive safe integer/);
  });
});
