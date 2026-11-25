import { randomUUID } from "node:crypto";
import { prisma } from "@/server/db";
import { RATE_LIMIT_EXPIRY_WINDOWS } from "@/lib/config";

/**
 * Postgres-backed sliding-window-ish rate limiter.
 *
 * Uses a fixed-window counter table: the window start is floored from the
 * current time, and the count for (scope, key, windowStart) is incremented
 * atomically via INSERT ... ON CONFLICT, so concurrent requests cannot blow
 * past the limit through read-then-write races. No second data store is used
 * (AGENTS.md Rule 2 locks the stack to Postgres/Prisma only).
 *
 * Limits are configurable per scope in src/lib/config.ts, never hardcoded at
 * call sites (AGENTS.md Rules 8 & 14).
 */

export interface RateLimiterResult {
  allowed: boolean;
  limit: number;
  remaining: number;
  /** Milliseconds until the current window resets, when denied. Null when allowed. */
  retryAfterMs: number | null;
}

export interface ConsumeOptions {
  /** Number of tokens to consume in one call (default 1). */
  weight?: number;
  /** How many stale windows to keep per bucket before pruning (default config). */
  expiryWindows?: number;
}

const DEFAULT_EXPIRY_WINDOWS = RATE_LIMIT_EXPIRY_WINDOWS;

export async function consumeWindow(
  scope: string,
  key: string,
  limit: number,
  windowMs: number,
  options: ConsumeOptions = {}
): Promise<RateLimiterResult> {
  const weight =
    Number.isInteger(options.weight) && (options.weight ?? 0) > 0
      ? options.weight!
      : 1;
  const expiryWindows =
    Number.isInteger(options.expiryWindows) && (options.expiryWindows ?? 0) > 0
      ? options.expiryWindows!
      : DEFAULT_EXPIRY_WINDOWS;

  // A non-positive limit means the limiter is disabled for this scope.
  if (limit <= 0) {
    return {
      allowed: true,
      limit: 0,
      remaining: Number.POSITIVE_INFINITY,
      retryAfterMs: null,
    };
  }

  const now = Date.now();
  const windowStartMs = Math.floor(now / windowMs) * windowMs;
  const windowStart = new Date(windowStartMs);

  const rows = await prisma.$queryRaw<{ count: number }[]>`
    INSERT INTO "RateLimitCounter" ("id", "scope", "key", "windowStart", "count")
    VALUES (${randomUUID()}, ${scope}, ${key}, ${windowStart}, ${weight})
    ON CONFLICT ("scope", "key", "windowStart")
    DO UPDATE SET "count" = "RateLimitCounter"."count" + ${weight}
    RETURNING "count"
  `;

  const count = Number(rows[0]?.count ?? weight);
  const allowed = count <= limit;
  const retryAfterMs = allowed ? null : windowStartMs + windowMs - now + 1;

  // Opportunistic prune: when this bucket opened a brand-new window, drop its
  // expired windows so the table stays bounded without a recurring cleanup job.
  if (count === weight) {
    const cutoff = new Date(windowStartMs - expiryWindows * windowMs);
    await prisma.$executeRaw`
      DELETE FROM "RateLimitCounter"
      WHERE "scope" = ${scope} AND "key" = ${key} AND "windowStart" < ${cutoff}
    `;
  }

  return {
    allowed,
    limit,
    remaining: Math.max(0, limit - count),
    retryAfterMs,
  };
}

/** Raised when a rate limit is exceeded; routes map this to HTTP 429. */
export class RateLimitError extends Error {
  readonly retryAfterMs: number;
  readonly limit: number;

  constructor(message: string, retryAfterMs: number, limit: number) {
    super(message);
    this.name = "RateLimitError";
    this.retryAfterMs = retryAfterMs;
    this.limit = limit;
  }
}