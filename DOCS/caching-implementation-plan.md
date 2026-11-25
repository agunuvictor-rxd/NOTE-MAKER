# Caching Implementation Plan — NoteScan (MVP)

**Status: PENDING APPROVAL** · Derived from `DOCS/caching-audit.md`

---

## 1. Objective

Reduce redundant DB reads and repeated signed-URL generation on the hot paths identified in the audit, with **zero new infrastructure**. Proposed approach: a configurable **in-memory TTL cache** behind a small `CacheBackend` interface. Nothing in this plan touches pg-boss, the Postgres-only queue decision, or the locked stack.

## 2. Key decision — APPROVED: build both backends

**Approved by owner (2026-09-20): build BOTH an in-memory Map backend and a Redis backend behind one `CacheBackend` interface, selectable via `CACHE_MODE`.**

- **In-memory backend** (`CACHE_MODE=memory`): zero-infra default, fastest reads, matches the single persistent Node hosting target.
- **Redis backend** (`CACHE_MODE=redis`): `ioredis` dependency + `CACHE_REDIS_URL`, shared cache across instances. Runs via docker-compose.
- This is an explicit, owner-approved deviation from the Postgres-only *second data store* pattern — **scoped to caching only**. The job queue (pg-boss) and rate limiter remain Postgres-backed and unchanged.

## 3. What we cache vs. what we deliberately do NOT cache

| Key | Source data | Default TTL | Invalidation | Notes |
|---|---|---|---|---|
| `entitlement:{userId}` | `User` plan fields (plan, pagesUsedThisPeriod, billingPeriodStart, subscriptionExpiresAt, subscriptionCancelledAt) | 30s | On every write to those fields (see §6) | Read-only display + non-destructive checks only. `enforcePlanExpiry` keeps its DB read + downgrade side effect — cache never drives write side effects. |
| `doclist:{userId}` | Documents list + count query used on `(app)/documents/page.tsx` | 15s | Document create/delete, upload, transcribe status change | SSR page currently `force-dynamic`; cache reduces per-render DB work. |
| `document:{id}` | Document + pages + blocks + assets read in `api/export/route.ts` | 60s | Transcription completion (status → `READY_FOR_REVIEW`), force re-run | Blocks are only edited in-memory/client, so the stored read is stable between transcriptions. |
| `signedurl:{bucket}:{key}` | Generated S3/R2 download URL | 60s | TTL only | Presigning is local HMAC work but repeated heavily in renders; TTL well under the 15-min URL expiry. |
| Pricing / plan table | `src/lib/config.ts` `PLANS` | — | — | Already a static module — **no work needed** (audit item 2 already handled). |

**Never cached:**
- AI transcription/summarize output (correctness + `modelVersion`, AGENTS.md Rule 15).
- Rate-limit counters — stay Postgres (`RateLimitCounter`), matching the deliberate Postgres-only pattern.
- NextAuth sessions — Prisma adapter is the source of truth.
- Binary data / Buffers anywhere in cache (JSON-serializable values only).

## 4. New module: `src/server/cache/`

`src/server/cache/index.ts`
- API: `get<T>(key)`, `set(key, value, ttlMs)`, `getOrSet<T>(key, ttlMs, loader)` (dedupes concurrent loads so two simultaneous misses run one DB query), `invalidate(key)`, `invalidatePrefix(prefix)`, `invalidateMany(keys)`, `flush()`, `stats()` (hits/misses for observability).
- Namespaced key builder helpers to avoid collisions (`entitlement:<id>`, etc.).
- bound memory: max-entries LRU eviction + periodic TTL sweep (see §5 config).

`src/server/cache/backends/memory.ts`
- `Map` + expiry timestamps, LRU-ish eviction. Default backend.

`src/server/cache/backends/redis.ts`
- `ioredis` client over the same interface; TTL via Redis `SET ... EX` / `PEXPIRE`, prefix invalidation via `SCAN` + delete. Reconnects per ioredis defaults; a dead Redis must **fail open to a DB read**, never crash a request.
- Server-only; Redis credentials/URL read from env only here (per AGENTS.md credential rules, extended to cache).

Selection: `CACHE_MODE=memory|redis` decides the backend at startup; call sites never know which one is active.

Follows the existing layout rule: anything in `src/server/` is server-only, never imported from client components. New cache reads happen inside server components, API routes, and `src/server/` functions — no client exposure.

## 5. Config additions — `src/lib/config.ts` (env-overridable, per Rules 8 & 14 style)

```
CACHE_ENABLED               (default true)
CACHE_MODE                  (default "memory")           # memory | redis
CACHE_REDIS_URL             (redis://… when mode=redis; server-only)
CACHE_MAX_ENTRIES           (default 10000, memory mode)
CACHE_ENTITLEMENT_TTL_MS    (default 30_000)
CACHE_DOCLIST_TTL_MS        (default 15_000)
CACHE_DOCUMENT_TTL_MS       (default 60_000)
CACHE_SIGNED_URL_TTL_MS     (default 60_000)
```

Add the new names to `.env.example` with default comments. No secrets.

## 6. Invalidation matrix (the correctness core)

Every write that touches cached data must invalidate synchronously after the write succeeds:

| Cache | Invalidation points (file) |
|---|---|
| `entitlement:{userId}` | `src/server/billing/index.ts`: `reconcileAndApply`, `reconcileCheckoutReturn`, `activatePendingPlanChange`, `downgradeExpiredSubscription`, `initiateDunning` (final downgrade), `expireSubscriptions`, `cancelSubscription`. Also `src/app/api/documents/[id]/uploads/route.ts` (pagesUsedThisPeriod increment) and `src/server/jobs/expire-subscriptions.ts`. |
| `doclist:{userId}` | Document create, delete, upload, transcribe start (document status change). Files: `src/app/api/documents/route.ts`, `[id]/route.ts`, `[id]/uploads/route.ts`, `[id]/transcribe/route.ts`. |
| `document:{id}` | Transcription pipeline completion marking the document `READY_FOR_REVIEW` (transcribe worker `src/server/jobs/transcribe-page.ts` / batch coordinator) and force re-run (transcribe route's `force=true` reset path). |
| `signedurl:*` | TTL-only. |

Concentration helper: one small function in `src/server/cache/` (e.g. `invalidateUserCaches(userId)`) that clears entitlement + doclist + any per-user prefixes in one call, so billing/upload/transcribe paths call a single helper and cannot miss a key.

## 7. Work items (phased)

**Phase 0 — Foundation**
- `src/server/cache/` core + **memory backend** + **Redis backend (`ioredis`)** + backend selection + config keys (`CACHE_MODE`, `CACHE_REDIS_URL`, TTLs).
- `ioredis` added to `package.json`; Redis service added to `docker-compose.yml`.
- Unit tests: TTL expiry, LRU eviction cap, `getOrSet` concurrent-load dedupe, prefix invalidation — memory backend via vitest fake timers, and a Redis-backed variant with an adapter seam so tests can run against a fake/tolerant interface without a live server.

**Phase 1 — Signed-URL cache (cheap, safe win)**
- Wrap `getSignedDownloadUrl` in `src/server/storage/client.ts` (and `r2GetSignedDownloadUrl` in `r2.ts`) behind the cache.
- TTL-only invalidation. No data freshness risk.

**Phase 2 — Entitlement snapshot cache**
- `src/server/billing/` gains a read-through `getEntitlementSnapshot(userId)` used for **display + non-destructive checks**.
- Wire `invalidateUserCaches(userId)` into every entitlement-mutating path in §6.
- `enforcePlanExpiry` and `activatePendingPlanAtUsageLimit` keep their DB reads (they have write side effects) — cache never drives plan enforcement.
- Test (money path, required by AGENTS.md §5): after a simulated `reconcileAndApply` plan change, entitlement is invalidated and the next read returns fresh data.

**Phase 3 — SSR document-list cache**
- `(app)/documents/page.tsx` reads the list via cached `getOrSet`.
- Invalidate on create/delete/upload/transcribe (doclist rows in §6).

**Phase 4 — Export document-read cache**
- `api/export/route.ts` reads the document via cached `getOrSet`; invalidated when transcription completes.
- Combined with Phase 1 this also covers "PageAsset/S3 metadata lookups" (asset rows ride along inside the cached document read).

**Phase 5 — Observability + validation**
- `cache.stats()` logged periodically and/or surfaced in the dev log so hit/miss rates can be checked before tuning TTLs post-launch (they stay env-configurable).

Work not required: pricing page (already static config), rate limiter, sessions — explicit non-goals.

## 8. Files touched (summary)

- `src/server/cache/index.ts` (new)
- `src/server/cache/backends/memory.ts` (new)
- `src/server/cache/backends/redis.ts` (new)
- `package.json` (`ioredis`), `docker-compose.yml` (Redis service)
- `src/lib/config.ts` (cache section)
- `.env.example` (cache vars)
- `src/server/storage/client.ts`, `src/server/storage/r2.ts` (Phase 1)
- `src/server/billing/index.ts` (Phase 2 + invalidation)
- `src/app/api/documents/[id]/uploads/route.ts` (invalidation)
- `src/app/api/documents/route.ts`, `[id]/route.ts`, `[id]/transcribe/route.ts` (Phase 3 + invalidation)
- `src/app/(app)/documents/page.tsx` (Phase 3)
- `src/app/api/export/route.ts` (Phase 4)
- `src/server/jobs/transcribe-page.ts` (+ batch coordinator) (Phase 4 invalidation)
- `tests/cache.*.test.ts` (new)

## 9. Testing

- Cache service unit tests (§7 Phase 0).
- Billing invalidation test — money path (§7 Phase 2).
- Upload-path invalidation test: upload increments usage → entitlement + doclist invalidated.
- `next build` passes with zero TS/build errors; `npm run lint` and `npm test` pass.

## 10. Risks & guardrails

- **Staleness is bounded** by short TTLs (15–60s). Memory mode is per-process (multi-worker Next.js on one host); worst-case staleness equals the TTL, acceptable for display data since enforcement reads stay on the DB. Redis mode shares cache across instances.
- **Redis failure mode**: the Redis backend must fail open (read-through to DB, skip caching) so cache unavailability never breaks a request or enforcement.
- **Enforcement never runs off cache.** `enforcePlanExpiry`'s downgrade side effect and page-limit checks keep hitting Postgres; the cache only feeds read-only surfaces.
- **No AI-output caching** preserves `modelVersion` provenance and prevents serving stale transcriptions.
- **Redis is cache-only, owner-approved.** pg-boss, the rate limiter, and the Postgres-only queue pattern stay exactly as they are; Redis must never be reused for jobs.

## 11. Done definition (AGENTS.md §6)

- [ ] Implements audit items 1, 3, 4, 5 from `DOCS/caching-audit.md` (entitlement, doc list, export document/asset reads, signed URLs).
- [ ] No Rule 3 violation: guest use unchanged, deletion cascade untouched, retry caps untouched, no client-side AI/payment access, no hardcoded pricing/TTL literals (all env-configurable), no literal-unlimited tier change, modelVersion untouched, webhook verification untouched.
- [ ] No V2/V3 roadmap feature pulled forward.
- [ ] `next build` zero errors; lint + tests pass.
- [ ] No Prisma schema change / no migration needed.
- [ ] Backend decision recorded in §2 (owner-approved, cache-only Redis deviation); `CACHE_REDIS_URL` documented server-side-only.
- [ ] New tests added for the billing (money) invalidation path, the cache service (both backends), and the Redis fail-open behavior.