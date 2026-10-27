export interface RateLimiterOptions {
  limit?: number; // max requests per key and window
  windowMs?: number; // window duration
  maxEntries?: number; // hard cap on distinct in-memory identity buckets
}

export interface RateLimitStatus {
  allowed: boolean;
  remaining: number;
  resetMs: number;
}

const DEFAULT_MAX_ENTRIES = 10_000;

function positiveSafeInteger(name: string, value: number): number {
  if (!Number.isSafeInteger(value) || value < 1) {
    throw new RangeError(name + ' must be a positive safe integer.');
  }
  return value;
}

/**
 * Process-local best-effort rate limiter.
 *
 * The map is hard-bounded. Expired buckets are reclaimed when capacity is
 * needed; live buckets are never evicted to make room, because doing so would
 * silently reset an active identity's limit. At saturation, new identities
 * fail closed until the earliest active window expires.
 *
 * This is not a distributed rate limiter. Production ingress must also enforce
 * shared/edge limits so multiple instances cannot multiply the effective quota.
 */
export class MemoryRateLimiter {
  private readonly limit: number;
  private readonly windowMs: number;
  private readonly maxEntries: number;
  private counters = new Map<string, { count: number; resetAt: number }>();
  private nextPruneAt = Number.POSITIVE_INFINITY;

  constructor(options: RateLimiterOptions = {}) {
    this.limit = positiveSafeInteger('limit', options.limit ?? 60);
    this.windowMs = positiveSafeInteger('windowMs', options.windowMs ?? 60 * 1000);
    this.maxEntries = positiveSafeInteger('maxEntries', options.maxEntries ?? DEFAULT_MAX_ENTRIES);
  }

  private pruneExpired(now: number): void {
    let nextResetAt = Number.POSITIVE_INFINITY;
    for (const [key, record] of this.counters) {
      if (now >= record.resetAt) {
        this.counters.delete(key);
      } else {
        nextResetAt = Math.min(nextResetAt, record.resetAt);
      }
    }
    this.nextPruneAt = nextResetAt;
  }

  check(key: string): RateLimitStatus {
    const now = Date.now();
    const record = this.counters.get(key);

    if (record && now < record.resetAt) {
      if (record.count >= this.limit) {
        return {
          allowed: false,
          remaining: 0,
          resetMs: Math.max(1, record.resetAt - now),
        };
      }

      record.count++;
      return {
        allowed: true,
        remaining: this.limit - record.count,
        resetMs: Math.max(1, record.resetAt - now),
      };
    }

    if (record) {
      this.counters.delete(key);
      if (record.resetAt <= this.nextPruneAt) this.nextPruneAt = now;
    }

    if (this.counters.size >= this.maxEntries) {
      if (now >= this.nextPruneAt) this.pruneExpired(now);

      if (this.counters.size >= this.maxEntries) {
        const resetAt = Number.isFinite(this.nextPruneAt)
          ? this.nextPruneAt
          : now + this.windowMs;
        return {
          allowed: false,
          remaining: 0,
          resetMs: Math.max(1, resetAt - now),
        };
      }
    }

    const resetAt = now + this.windowMs;
    this.counters.set(key, { count: 1, resetAt });
    this.nextPruneAt = Math.min(this.nextPruneAt, resetAt);
    return {
      allowed: true,
      remaining: this.limit - 1,
      resetMs: this.windowMs,
    };
  }

  reset(): void {
    this.counters.clear();
    this.nextPruneAt = Number.POSITIVE_INFINITY;
  }
}
