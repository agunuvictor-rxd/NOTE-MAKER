import { describe, it, expect, beforeEach, vi } from "vitest";
import { prisma } from "@/server/db";
import { cleanDatabase } from "./helpers";
import { consumeWindow, RateLimitError } from "@/server/rate-limit";
import {
  assertSummarizeAllowed,
  assertTranscribeAllowed,
} from "@/server/rate-limit/ai-limits";
import {
  RATE_LIMIT_SUMMARIZE_MAX,
  RATE_LIMIT_TRANSCRIBE_MAX,
} from "@/lib/config";

describe("consumeWindow (Postgres fixed-window limiter)", () => {
  beforeEach(async () => {
    await cleanDatabase(prisma);
  });

  it("allows requests up to the limit, then denies the next one", async () => {
    const r1 = await consumeWindow("test-scope", "k1", 3, 60_000);
    const r2 = await consumeWindow("test-scope", "k1", 3, 60_000);
    const r3 = await consumeWindow("test-scope", "k1", 3, 60_000);
    const r4 = await consumeWindow("test-scope", "k1", 3, 60_000);

    expect(r1.allowed).toBe(true);
    expect(r1.remaining).toBe(2);
    expect(r2.allowed).toBe(true);
    expect(r2.remaining).toBe(1);
    expect(r3.allowed).toBe(true);
    expect(r3.remaining).toBe(0);
    expect(r4.allowed).toBe(false);
    expect(r4.retryAfterMs).toBeGreaterThan(0);
    expect(r4.remaining).toBe(0);
  });

  it("consumes weighted tokens for batched work", async () => {
    const r1 = await consumeWindow("test-scope", "k2", 5, 60_000, { weight: 2 });
    const r2 = await consumeWindow("test-scope", "k2", 5, 60_000, { weight: 2 });
    expect(r1.remaining).toBe(3);
    expect(r2.remaining).toBe(1);

    // Third call of weight 2 exceeds the total of 5.
    const r3 = await consumeWindow("test-scope", "k2", 5, 60_000, { weight: 2 });
    expect(r3.allowed).toBe(false);
  });

  it("does not let one key exhaust another key's budget", async () => {
    await consumeWindow("test-scope", "user-a", 1, 60_000);
    const userB = await consumeWindow("test-scope", "user-b", 1, 60_000);
    expect(userB.allowed).toBe(true);
  });

  it("treats a non-positive limit as disabled (always allowed)", async () => {
    const r = await consumeWindow("test-scope", "k3", 0, 60_000);
    expect(r.allowed).toBe(true);
    expect(r.remaining).toBe(Number.POSITIVE_INFINITY);
  });

  it("re-arms after the window elapses", async () => {
    vi.useFakeTimers();
    try {
      const scope = "test-scope";
      const key = "k4";
      await consumeWindow(scope, key, 1, 100);
      const denied = await consumeWindow(scope, key, 1, 100);
      expect(denied.allowed).toBe(false);

      vi.advanceTimersByTime(150);
      const allowed = await consumeWindow(scope, key, 1, 100);
      expect(allowed.allowed).toBe(true);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("AI-specific helpers", () => {
  beforeEach(async () => {
    await cleanDatabase(prisma);
  });

  it("assertSummarizeAllowed denies when a user exceeds the configured window budget", async () => {
    const userId = "user-1";
    for (let i = 0; i < RATE_LIMIT_SUMMARIZE_MAX; i++) {
      await assertSummarizeAllowed(userId);
    }
    await expect(assertSummarizeAllowed(userId)).rejects.toThrow(RateLimitError);
  });

  it("assertTranscribeAllowed charges one token per page", async () => {
    const userId = "user-t";
    // Exhaust the budget in one weighted call equal to the full limit.
    await assertTranscribeAllowed(userId, RATE_LIMIT_TRANSCRIBE_MAX);
    await expect(assertTranscribeAllowed(userId, 1)).rejects.toThrow(
      RateLimitError
    );
  });
});