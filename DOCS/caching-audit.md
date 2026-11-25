# Caching Audit

## Current state: no caching, no Redis

- **No Redis client anywhere** (`redis`, `ioredis`, `upstash` — nothing in `package.json`, `.env`, or config). The job queue uses **pg-boss**, which is deliberately Postgres-backed (AGENTS.md Section 2 locks out Redis as a second data store for the queue).
- **No app-level caching**: no `unstable_cache`, no `revalidatePath`/`revalidateTag`, no Next.js data cache usage. All user pages are `export const dynamic = "force-dynamic"` (e.g. `src/app/(app)/documents/page.tsx:1`).
- **Rate limiting is already Postgres-backed** via a `RateLimitCounter` table (`src/server/rate-limit/index.ts`), using atomic `INSERT ... ON CONFLICT` — explicitly "no second data store (AGENTS.md Rule 2)".

## Workflows/points that would benefit from caching (MVP)

### Worth caching — high read frequency, low volatility

1. **Plan/entitlement data** — plans and page-limits are read on nearly every authenticated request (transcribe, upload, retry, checkout). Best candidate: a short-TTL cache of `User` + plan row avoids a DB hit per request. Currently `src/server/billing/index.ts` + `provision-plans.ts`.
2. **Pricing page / marketing render** — plan table + pricing config (already configurable in `src/lib/config.ts`, so effectively a static cache today).
3. **Document metadata lists** — `documents` pages are `force-dynamic`; caching per-user document lists with invalidation on create/delete would cut SSR DB queries, though user-scoped data makes this lower value in MVP.
4. **PageAsset/S3 metadata lookups** — the export flow reads page/asset rows to generate `.docx`/`.pdf`; asset metadata with short TTL avoids repeated reads for the same document.
5. **S3 presigned URLs** — URL generation is network + compute; a very short-TTL cache (seconds) keyed by asset key is a cheap win if export is re-run.

### Not worth caching / avoid

6. **AI transcription/summarize output** — don't cache provider responses: pages are unique, and caching stale model output risks Rule 15 (model version tracking) and correctness.
7. **Rate-limit counters** — currently Postgres; Redis would be the classic fit but this deliberately follows the Postgres-only pattern. Flag before changing, since it touches the locked stack decision.
8. **NextAuth sessions** — Prisma adapter sessions live in Postgres; caching sessions isn't part of MVP.

## Note

Redis for *caching* isn't explicitly prohibited by AGENTS.md (only for the queue), but there's no Redis instance configured and the established pattern is Postgres-only. If caching is introduced, `src/lib/config.ts` + pg-boss stay as-is.