import IORedis from "ioredis";
import type { CacheBackend, CacheEntry } from "../types";

/**
 * Minimal Redis surface used by this backend. `ioredis`'s client satisfies it
 * structurally; tests can inject a fake to exercise the backend without a live
 * server.
 */
export interface RedisLike {
  get(key: string): Promise<string | null>;
  set(key: string, value: string, mode: "PX", ttlMs: number): Promise<unknown>;
  del(key: string): Promise<unknown>;
  scan(
    cursor: string | number,
    options: { match: string; count: number }
  ): Promise<[string, string[]]>;
  on?(event: string, listener: (...args: unknown[]) => void): unknown;
  quit?(): Promise<void> | void;
}

export interface RedisCacheOptions {
  url?: string;
  client?: RedisLike;
  namespace?: string;
}

const SCAN_COUNT = 100;

/**
 * Redis-backed cache. Every key is namespaced (`notescan:*`) so delByPrefix
 * and flush never touch unrelated keys. Values are stored as a small JSON
 * envelope `{ value, expiresAt }` alongside a native Redis key TTL.
 *
 * FAIL-OPEN CONTRACT: any Redis error (connection refused, timeout, command
 * failure) is swallowed below — get() returns null and set() is a no-op — so a
 * dead cache degrades to a DB read and never breaks a request or an
 * enforcement check. An error listener is attached so ioredis reconnect
 * errors cannot crash the process.
 */
export class RedisCacheBackend implements CacheBackend {
  private readonly client: RedisLike | null;
  private readonly namespace: string;
  private lastWarnAt = 0;

  constructor(options: RedisCacheOptions) {
    this.namespace = options.namespace ?? "notescan:";
    this.client = options.client ?? createClient(options.url);
    if (this.client && typeof this.client.on === "function") {
      this.client.on("error", () => {
        /* swallowed: see fail-open contract above */
      });
    }
  }

  async get(key: string): Promise<CacheEntry | null> {
    if (!this.client) return null;
    try {
      const raw = await this.client.get(this.keyWithNamespace(key));
      if (!raw) return null;
      const parsed = safeParse<{ value?: unknown; expiresAt?: unknown }>(raw);
      if (!parsed || typeof parsed !== "object") return null;
      const { value, expiresAt } = parsed;
      if (typeof value !== "string" || typeof expiresAt !== "number") return null;
      if (expiresAt <= Date.now()) {
        await this.client.del(this.keyWithNamespace(key)).catch(() => undefined);
        return null;
      }
      return { value, expiresAt };
    } catch (err) {
      this.logUnavailable(err);
      return null;
    }
  }

  async set(key: string, value: string, ttlMs: number): Promise<void> {
    if (!this.client || ttlMs <= 0) return;
    try {
      const envelope = JSON.stringify({ value, expiresAt: Date.now() + ttlMs });
      await this.client.set(this.keyWithNamespace(key), envelope, "PX", ttlMs);
    } catch (err) {
      this.logUnavailable(err);
    }
  }

  async del(key: string): Promise<void> {
    if (!this.client) return;
    try {
      await this.client.del(this.keyWithNamespace(key));
    } catch (err) {
      this.logUnavailable(err);
    }
  }

  async delByPrefix(prefix: string): Promise<void> {
    if (!this.client) return;
    const pattern = `${this.keyWithNamespace(prefix)}*`;
    let cursor = "0";
    try {
      do {
        const [next, keys] = await this.client.scan(cursor, {
          match: pattern,
          count: SCAN_COUNT,
        });
        for (const key of keys) {
          await this.client.del(key);
        }
        cursor = next;
      } while (cursor !== "0");
    } catch (err) {
      this.logUnavailable(err);
    }
  }

  async flush(): Promise<void> {
    // Only our namespace, never the whole Redis instance.
    await this.delByPrefix("");
  }

  async quit(): Promise<void> {
    if (this.client && typeof this.client.quit === "function") {
      await this.client.quit();
    }
  }

  private keyWithNamespace(key: string): string {
    return `${this.namespace}${key}`;
  }

  private logUnavailable(err: unknown): void {
    const now = Date.now();
    if (now - this.lastWarnAt > 15_000) {
      this.lastWarnAt = now;
      console.warn(
        "[cache] Redis backend unavailable; operating fail-open:",
        err instanceof Error ? err.message : err
      );
    }
  }
}

function createClient(url?: string): RedisLike | null {
  if (!url) {
    console.warn(
      "[cache] CACHE_MODE=redis but CACHE_REDIS_URL is not set; caching is disabled (read-through)."
    );
    return null;
  }
  return new IORedis(url, {
    lazyConnect: false,
    maxRetriesPerRequest: 1,
    enableOfflineQueue: false,
    connectTimeout: 2_000,
  }) as unknown as RedisLike;
}

function safeParse<T>(raw: string): T | null {
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}