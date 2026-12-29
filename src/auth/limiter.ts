/**
 * In-memory fixed-window rate limiter (spec 1.0.0-web-mode). Protects the
 * login, setup and token endpoints against guessing. Keys combine the
 * endpoint and the client address; state lives in the process.
 */

/** Addresses kept in memory by one limiter. */
const MAX_KEYS = 10_000;

/** Limiter with `limit` attempts per `windowMs`. */
export class RateLimiter {
  private readonly hits = new Map<string, { count: number; resetAt: number }>();

  constructor(
    private readonly limit: number,
    private readonly windowMs: number,
  ) {}

  /** Counts one attempt; returns the seconds to wait when over the limit, else 0. */
  hit(key: string, now = Date.now()): number {
    const entry = this.hits.get(key);
    if (!entry || entry.resetAt <= now) {
      if (this.hits.size >= MAX_KEYS) this.prune(now);
      this.hits.set(key, { count: 1, resetAt: now + this.windowMs });
      return 0;
    }
    entry.count += 1;
    return entry.count > this.limit ? Math.ceil((entry.resetAt - now) / 1000) : 0;
  }

  /** Forgets the attempts of a key (after a successful login). */
  reset(key: string): void {
    this.hits.delete(key);
  }

  /** Addresses held in memory. */
  get size(): number {
    return this.hits.size;
  }

  /** Forgets every key (tests). */
  clear(): void {
    this.hits.clear();
  }

  private prune(now: number): void {
    for (const [key, entry] of this.hits) if (entry.resetAt <= now) this.hits.delete(key);
    // Still full of live entries: the oldest one leaves, so memory stays bounded.
    if (this.hits.size >= MAX_KEYS) this.hits.delete(this.hits.keys().next().value as string);
  }
}
