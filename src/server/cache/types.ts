/**
 * Cache backend contract used by the cache core in `src/server/cache/index.ts`.
 *
 * Backends store opaque serialized strings (the core handles JSON
 * serialization). `expiresAt` is an epoch-millis deadline the backend persists
 * so both memory and Redis behave identically; Redis adds its own key TTL as a
 * secondary safety net.
 */

export interface CacheEntry {
  value: string;
  expiresAt: number;
}

export interface CacheBackend {
  get(key: string): Promise<CacheEntry | null>;
  set(key: string, value: string, ttlMs: number): Promise<void>;
  del(key: string): Promise<void>;
  delByPrefix(prefix: string): Promise<void>;
  flush(): Promise<void>;
  quit(): Promise<void>;
}