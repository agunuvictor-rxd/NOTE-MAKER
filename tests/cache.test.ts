import { describe, it, expect, beforeEach } from "vitest";
import { MemoryCacheBackend } from "@/server/cache/backends/memory";
import {
  RedisCacheBackend,
  type RedisLike,
} from "@/server/cache/backends/redis";
import {
  get,
  set,
  getOrSet,
  invalidate,
  invalidatePrefix,
  invalidateUserCaches,
  cacheKeys,
  resetCacheState,
  stats,
} from "@/server/cache";

class FakeRedis implements RedisLike {
  private data = new Map<string, { value: string; expiresAt: number }>();
  private readonly now: () => number;

  constructor(now: () => number = Date.now) {
    this.now = now;
  }

  async get(key: string): Promise<string | null> {
    const entry = this.data.get(key);
    if (!entry) return null;
    if (entry.expiresAt <= this.now()) {
      this.data.delete(key);
      return null;
    }
    return entry.value;
  }

  async set(
    key: string,
    value: string,
    _mode: "PX",
    ttlMs: number
  ): Promise<unknown> {
    this.data.set(key, { value, expiresAt: this.now() + ttlMs });
    return "OK";
  }

  async del(key: string): Promise<unknown> {
    this.data.delete(key);
    return 1;
  }

  async scan(
    cursor: string | number,
    options: { match: string; count: number }
  ): Promise<[string, string[]]> {
    if (cursor !== "0") return ["0", []];
    const pattern = options.match;
    const regex = new RegExp(
      "^" +
        pattern.replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*") +
        "$"
    );
    return [
      "0",
      [...this.data.keys()].filter((k) => regex.test(k)),
    ];
  }

  on(_event: string, _listener: (...args: unknown[]) => void): unknown {
    return undefined;
  }

  quit?(): Promise<void> | void {
    this.data.clear();
  }
}

class ThrowingRedis implements RedisLike {
  async get(): Promise<string | null> {
    throw new Error("ECONNREFUSED");
  }
  async set(): Promise<unknown> {
    throw new Error("ECONNREFUSED");
  }
  async del(): Promise<unknown> {
    throw new Error("ECONNREFUSED");
  }
  async scan(): Promise<[string, string[]]> {
    throw new Error("ECONNREFUSED");
  }
  on(_event: string, _listener: (...args: unknown[]) => void): unknown {
    return undefined;
  }
  quit?(): Promise<void> | void {
    return undefined;
  }
}

let nowMs: number;

beforeEach(async () => {
  nowMs = 1_000_000_000_000;
  await resetCacheState();
});

function advance(ms: number): void {
  nowMs += ms;
}

describe("MemoryCacheBackend", () => {
  it("round-trips a value and expires it after the TTL", async () => {
    const backend = new MemoryCacheBackend({ maxEntries: 10, now: () => nowMs });

    await backend.set("k", "v", 500);
    expect(await backend.get("k")).toEqual({ value: "v", expiresAt: nowMs + 500 });

    advance(501);
    expect(await backend.get("k")).toBeNull();
  });

  it("evicts the least-recently-used entry above maxEntries", async () => {
    const backend = new MemoryCacheBackend({ maxEntries: 2, now: () => nowMs });

    await backend.set("a", "1", 1000);
    await backend.set("b", "2", 1000);
    await backend.set("c", "3", 1000);

    expect(await backend.get("b")).not.toBeNull();
    expect(await backend.get("a")).toBeNull();
  });

  it("deletes by prefix", async () => {
    const backend = new MemoryCacheBackend({ maxEntries: 10, now: () => nowMs });

    await backend.set("signedurl:a", "1", 1000);
    await backend.set("signedurl:b", "2", 1000);
    await backend.set("entitlement:c", "3", 1000);

    await backend.delByPrefix("signedurl:");
    expect(await backend.get("signedurl:a")).toBeNull();
    expect(await backend.get("signedurl:b")).toBeNull();
    expect(await backend.get("entitlement:c")).not.toBeNull();
  });
});

describe("cache core", () => {
  it("getOrSet caches loaders and dedupes concurrent loads", async () => {
    let loads = 0;
    const loader = async () => {
      loads += 1;
      return { plan: "FREE", pagesUsed: 3 };
    };

    const [a, b, c] = await Promise.all([
      getOrSet("key-dedupe", 1000, loader),
      getOrSet("key-dedupe", 1000, loader),
      getOrSet("key-dedupe", 1000, loader),
    ]);

    expect(a).toEqual({ plan: "FREE", pagesUsed: 3 });
    expect(b).toEqual(a);
    expect(c).toEqual(a);
    expect(loads).toBe(1);

    const cached = await get<{ plan: string; pagesUsed: number }>("key-dedupe");
    expect(cached).toEqual(a);
  });

  it("does not cache null loader results (not-found semantics)", async () => {
    let loads = 0;
    const result = await getOrSet<{ id: string } | null>(
      "key-null",
      1000,
      async () => {
        loads += 1;
        return null;
      }
    );
    expect(result).toBeNull();

    await getOrSet<{ id: string } | null>("key-null", 1000, async () => {
      loads += 1;
      return { id: "x" };
    });
    expect(loads).toBe(2);
  });

  it("invalidate removes a single entry and drops in-flight loads", async () => {
    await getOrSet("key-invalidate", 1000, async () => ({ v: 1 }));
    expect(await get<{ v: number }>("key-invalidate")).toEqual({ v: 1 });

    await invalidate("key-invalidate");
    expect(await get<{ v: number }>("key-invalidate")).toBeNull();
  });

  it("invalidatePrefix removes every matching key", async () => {
    await set("document:u1:d1", { t: "a" }, 1000);
    await set("document:u1:d2", { t: "b" }, 1000);
    await set("document:u2:d1", { t: "c" }, 1000);

    await invalidatePrefix("document:u1:");
    expect(await get("document:u1:d1")).toBeNull();
    expect(await get("document:u1:d2")).toBeNull();
    expect(await get("document:u2:d1")).toEqual({ t: "c" });
  });

  it("invalidateUserCaches clears entitlement, doclist, and user documents", async () => {
    await set(cacheKeys.entitlement("u1"), { plan: "FREE" }, 1000);
    await set(cacheKeys.doclist("u1"), { count: 1 }, 1000);
    await set(cacheKeys.document("u1", "d1"), { title: "x" }, 1000);
    await set(cacheKeys.document("u2", "d1"), { title: "y" }, 1000);

    await invalidateUserCaches("u1");

    expect(await get(cacheKeys.entitlement("u1"))).toBeNull();
    expect(await get(cacheKeys.doclist("u1"))).toBeNull();
    expect(await get(cacheKeys.document("u1", "d1"))).toBeNull();
    expect(await get(cacheKeys.document("u2", "d1"))).toEqual({ title: "y" });
  });

  it("tracks hit/miss stats", async () => {
    await getOrSet("key-stats", 1000, async () => ({ v: 1 }));
    await get("key-stats");
    await get("key-stats-miss");

    expect(stats().hits).toBe(1);
    expect(stats().misses).toBeGreaterThanOrEqual(1);
  });
});

describe("RedisCacheBackend", () => {
  it("round-trips through its envelope and honours native TTL eviction", async () => {
    const fake = new FakeRedis(() => nowMs);
    const backend = new RedisCacheBackend({ client: fake, namespace: "ns:" });

    const before = Date.now();
    await backend.set("k", "v", 500);
    const entry = await backend.get("k");
    expect(entry?.value).toBe("v");
    expect(entry?.expiresAt).toBeGreaterThanOrEqual(before + 500);
    expect(entry?.expiresAt).toBeLessThanOrEqual(before + 500 + 50);

    advance(501);
    expect(await backend.get("k")).toBeNull();
  });

  it("namespaces keys so flush only touches its own scope", async () => {
    const fake = new FakeRedis(() => nowMs);
    const backend = new RedisCacheBackend({ client: fake, namespace: "ns:" });

    await backend.set("a", "1", 1000);
    await fake.set("unrelated", "keep", "PX", 1000);

    await backend.flush();
    expect(await backend.get("a")).toBeNull();
    expect(await fake.get("unrelated")).toBe("keep");
  });

  it("deletes by prefix using a scan", async () => {
    const fake = new FakeRedis(() => nowMs);
    const backend = new RedisCacheBackend({ client: fake, namespace: "notescan:" });

    await backend.set("document:u1:d1", "1", 1000);
    await backend.set("document:u1:d2", "2", 1000);
    await backend.set("entitlement:u1", "3", 1000);

    await backend.delByPrefix("document:u1:");
    expect(await backend.get("document:u1:d1")).toBeNull();
    expect(await backend.get("document:u1:d2")).toBeNull();
    expect(await backend.get("entitlement:u1")).not.toBeNull();
  });

  it("fails open when Redis is unreachable", async () => {
    const backend = new RedisCacheBackend({ client: new ThrowingRedis() });

    await expect(backend.get("k")).resolves.toBeNull();
    await expect(backend.set("k", "v", 1000)).resolves.toBeUndefined();
    await expect(backend.del("k")).resolves.toBeUndefined();
    await expect(backend.delByPrefix("p")).resolves.toBeUndefined();
  });

  it("starts in fail-open mode without errors when no URL is configured", async () => {
    const backend = new RedisCacheBackend({});
    await expect(backend.get("k")).resolves.toBeNull();
    await expect(backend.set("k", "v", 1000)).resolves.toBeUndefined();
  });
});