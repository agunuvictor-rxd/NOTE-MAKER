import type { CacheBackend, CacheEntry } from "../types";

export interface MemoryCacheOptions {
  maxEntries: number;
  now?: () => number;
}

/**
 * In-process, insertion-ordered Map cache with TTL expiry and max-entries LRU
 * eviction. Per-process by design: the declared hosting target is a single
 * persistent Node host. Multi-instance deployments should use the Redis
 * backend through the same interface.
 */
export class MemoryCacheBackend implements CacheBackend {
  private readonly store = new Map<string, CacheEntry>();
  private readonly maxEntries: number;
  private readonly now: () => number;
  private lastPrune = 0;

  constructor(options: MemoryCacheOptions) {
    this.maxEntries = options.maxEntries;
    this.now = options.now ?? Date.now;
  }

  async get(key: string): Promise<CacheEntry | null> {
    this.maybePrune();
    const entry = this.store.get(key);
    if (!entry) return null;
    if (entry.expiresAt <= this.now()) {
      this.store.delete(key);
      return null;
    }
    // Re-insert to mark as most-recently-used (LRU eviction order).
    this.store.delete(key);
    this.store.set(key, entry);
    return entry;
  }

  async set(key: string, value: string, ttlMs: number): Promise<void> {
    const expiresAt = this.now() + ttlMs;
    this.store.delete(key);
    this.store.set(key, { value, expiresAt });
    while (this.store.size > this.maxEntries) {
      const oldest = this.store.keys().next().value;
      if (oldest === undefined) break;
      this.store.delete(oldest);
    }
  }

  async del(key: string): Promise<void> {
    this.store.delete(key);
  }

  async delByPrefix(prefix: string): Promise<void> {
    for (const key of this.store.keys()) {
      if (key.startsWith(prefix)) this.store.delete(key);
    }
  }

  async flush(): Promise<void> {
    this.store.clear();
  }

  async quit(): Promise<void> {
    this.store.clear();
  }

  private maybePrune(): void {
    const now = this.now();
    if (now - this.lastPrune < 5_000) return;
    this.lastPrune = now;
    for (const [key, entry] of this.store) {
      if (entry.expiresAt <= now) this.store.delete(key);
    }
  }
}