import {
  CACHE_ENABLED,
  CACHE_MODE,
  CACHE_REDIS_URL,
  CACHE_MAX_ENTRIES,
  CACHE_STATS_LOG_EVERY,
} from "@/lib/config";
import type { CacheBackend, CacheEntry } from "./types";
import { MemoryCacheBackend } from "./backends/memory";
import { RedisCacheBackend } from "./backends/redis";

export type { CacheBackend, CacheEntry } from "./types";
export { MemoryCacheBackend } from "./backends/memory";
export { RedisCacheBackend } from "./backends/redis";

/**
 * Server-only TTL cache over swappable backends (memory | redis), selected by
 * CACHE_MODE. Read-through helpers (getOrSet) dedupe concurrent loads so a
 * burst of simultaneous misses runs a single DB query.
 *
 * CACHED VALUES MUST BE JSON-SERIALIZABLE. Date objects become ISO strings on
 * round-trip; cached DTOs therefore use string dates by convention.
 *
 * Nothing here caches AI output, rate-limit counters, or sessions, and the
 * cache never drives enforcement-side-effect logic — see DOCS/caching-plan.md.
 */

export const cacheKeys = {
  entitlement: (userId: string) => `entitlement:${userId}`,
  doclist: (userId: string) => `doclist:${userId}`,
  document: (userId: string, documentId: string) =>
    `document:${userId}:${documentId}`,
  signedUrl: (bucket: string, key: string) => `signedurl:${bucket}:${key}`,
} as const;

let selectedBackend: CacheBackend | null | undefined;
const inflight = new Map<string, Promise<unknown>>();
let counters = { hits: 0, misses: 0, ops: 0 };

export function getCacheBackend(): CacheBackend | null {
  if (selectedBackend !== undefined) return selectedBackend;
  if (!CACHE_ENABLED) {
    selectedBackend = null;
    return null;
  }
  selectedBackend =
    CACHE_MODE === "redis"
      ? new RedisCacheBackend({ url: CACHE_REDIS_URL })
      : new MemoryCacheBackend({ maxEntries: CACHE_MAX_ENTRIES });
  return selectedBackend;
}

export async function get<T>(
  key: string,
  backend: CacheBackend | null = getCacheBackend()
): Promise<T | null> {
  if (!backend) return null;
  const entry = await backend.get(key);
  if (!entry) {
    recordMiss();
    return null;
  }
  const value = safeParse<T>(entry.value);
  if (value === null) {
    recordMiss();
    return null;
  }
  recordHit();
  return value;
}

export async function set(
  key: string,
  value: unknown,
  ttlMs: number,
  backend: CacheBackend | null = getCacheBackend()
): Promise<void> {
  if (!backend || value === null || value === undefined) return;
  try {
    await backend.set(key, JSON.stringify(value), ttlMs);
  } catch (err) {
    console.warn("[cache] set failed:", err);
  }
}

export async function getOrSet<T>(
  key: string,
  ttlMs: number,
  loader: () => Promise<T>,
  backend: CacheBackend | null = getCacheBackend()
): Promise<T> {
  if (!backend) return loader();

  const cached = await get<T>(key, backend);
  if (cached !== null) return cached;

  const existing = inflight.get(key) as Promise<T> | undefined;
  if (existing) return existing;

  const promise = loader()
    .then((value) => {
      void set(key, value, ttlMs, backend);
      return value;
    })
    .finally(() => {
      inflight.delete(key);
    });

  inflight.set(key, promise);
  return promise;
}

export async function invalidate(
  key: string,
  backend: CacheBackend | null = getCacheBackend()
): Promise<void> {
  if (!backend) return;
  try {
    await backend.del(key);
  } catch (err) {
    console.warn("[cache] invalidate failed:", err);
  }
  inflight.delete(key);
}

export async function invalidateMany(
  keys: string[],
  backend: CacheBackend | null = getCacheBackend()
): Promise<void> {
  if (!backend) return;
  await Promise.all(keys.map((key) => invalidate(key, backend)));
}

export async function invalidatePrefix(
  prefix: string,
  backend: CacheBackend | null = getCacheBackend()
): Promise<void> {
  if (!backend) return;
  try {
    await backend.delByPrefix(prefix);
  } catch (err) {
    console.warn("[cache] invalidatePrefix failed:", err);
  }
}

/**
 * Clears every cache entry owned by a user: entitlement snapshot, document
 * list, and all per-document reads. Call this after any write that could have
 * changed user entitlement, document list membership, or document content.
 */
export async function invalidateUserCaches(userId: string): Promise<void> {
  await Promise.all([
    invalidate(cacheKeys.entitlement(userId)),
    invalidate(cacheKeys.doclist(userId)),
    invalidatePrefix(`document:${userId}:`),
  ]);
}

export async function flush(
  backend: CacheBackend | null = getCacheBackend()
): Promise<void> {
  if (!backend) return;
  try {
    await backend.flush();
  } catch (err) {
    console.warn("[cache] flush failed:", err);
  }
  inflight.clear();
}

export interface CacheStats {
  hits: number;
  misses: number;
  ops: number;
  hitRate: number;
}

export function stats(): CacheStats {
  const total = counters.hits + counters.misses;
  return {
    ...counters,
    hitRate: total === 0 ? 0 : counters.hits / total,
  };
}

export function resetStats(): void {
  counters = { hits: 0, misses: 0, ops: 0 };
}

/** Flush all entries, drop in-flight loads, and reset counters (tests/dev). */
export async function resetCacheState(): Promise<void> {
  await flush();
  inflight.clear();
  resetStats();
}

function recordHit(): void {
  counters.hits += 1;
  counters.ops += 1;
  maybeLogStats();
}

function recordMiss(): void {
  counters.misses += 1;
  counters.ops += 1;
  maybeLogStats();
}

function maybeLogStats(): void {
  if (process.env.NODE_ENV === "production") return;
  if (CACHE_STATS_LOG_EVERY <= 0) return;
  if (counters.ops % CACHE_STATS_LOG_EVERY !== 0) return;
  const s = stats();
  console.log(
    `[cache] ops=${s.ops} hits=${s.hits} misses=${s.misses} hitRate=${(
      s.hitRate * 100
    ).toFixed(1)}%`
  );
}

function safeParse<T>(raw: string): T | null {
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}