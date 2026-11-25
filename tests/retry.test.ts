import { describe, it, expect, beforeEach, vi } from "vitest";
import { NextRequest } from "next/server";
import { prisma } from "@/server/db";
import { cleanDatabase } from "./helpers";
import { MANUAL_RETRY_MAX } from "@/lib/config";
import {
  RATE_LIMIT_TRANSCRIBE_MAX,
  RATE_LIMIT_TRANSCRIBE_WINDOW_MS,
} from "@/lib/config";

vi.mock("@/server/auth", () => ({
  getServerSession: vi.fn(),
}));

vi.mock("@/server/jobs/queue", () => ({
  getBoss: vi.fn(() => ({ send: vi.fn() })),
  ensureWorkers: vi.fn(async () => {}),
}));

vi.mock("@/server/jobs/transcribe-page", () => ({
  enqueueTranscribePage: vi.fn(async () => {}),
}));

import { getServerSession } from "@/server/auth";
import { POST as retryPage } from "@/app/api/pages/[id]/retry/route";

const mockSession = getServerSession as ReturnType<typeof vi.fn>;

async function callRetry(pageId: string) {
  return retryPage(
    new NextRequest("http://localhost/api/pages/x/retry", { method: "POST" }),
    { params: Promise.resolve({ id: pageId }) }
  );
}

async function createUserWithFailedPage(email: string) {
  const user = await prisma.user.create({
    data: { email, authProvider: "credentials", passwordHash: "x" },
  });
  const document = await prisma.document.create({
    data: { userId: user.id, title: "Notes", status: "FAILED" },
  });
  const page = await prisma.page.create({
    data: {
      documentId: document.id,
      order: 1,
      imageKey: "pages/1.png",
      status: "FAILED",
    },
  });
  return { user, document, page };
}

beforeEach(async () => {
  await cleanDatabase(prisma);
  mockSession.mockReset();
});

describe("POST /api/pages/[id]/retry (FR 14)", () => {
  it("returns 401 when unauthenticated", async () => {
    mockSession.mockResolvedValue(null);
    const res = await callRetry("anything");
    expect(res.status).toBe(401);
  });

  it("returns 404 for another user's page", async () => {
    const owner = await createUserWithFailedPage("owner@test.dev");
    const other = await prisma.user.create({
      data: { email: "other@test.dev", authProvider: "credentials", passwordHash: "x" },
    });
    mockSession.mockResolvedValue({ userId: other.id });

    const res = await callRetry(owner.page.id);
    expect(res.status).toBe(404);
  });

  it("returns 400 when the page is not failed", async () => {
    const { user, document } = await createUserWithFailedPage("ok@test.dev");
    mockSession.mockResolvedValue({ userId: user.id });

    const completed = await prisma.page.create({
      data: {
        documentId: document.id,
        order: 2,
        imageKey: "pages/2.png",
        status: "COMPLETED",
      },
    });

    const res = await callRetry(completed.id);
    expect(res.status).toBe(400);
  });

  it("retries a failed page, logs it, and requeues transcription", async () => {
    const { user, page } = await createUserWithFailedPage("retry@test.dev");
    mockSession.mockResolvedValue({ userId: user.id });

    const res = await callRetry(page.id);
    expect(res.status).toBe(200);
    expect((await res.json()).retried).toBe(1);

    const updated = await prisma.page.findUniqueOrThrow({ where: { id: page.id } });
    expect(updated.status).toBe("QUEUED");
    expect(await prisma.pageRetryLog.count({ where: { pageId: page.id } })).toBe(1);
  });

  it("blocks retries once the 24-hour cap is reached", async () => {
    const { user, page } = await createUserWithFailedPage("capped@test.dev");
    mockSession.mockResolvedValue({ userId: user.id });

    await prisma.pageRetryLog.createMany({
      data: Array.from({ length: MANUAL_RETRY_MAX }, () => ({ pageId: page.id })),
    });

    const res = await callRetry(page.id);
    expect(res.status).toBe(429);
    expect((await res.json()).error).toContain("Retry limit reached");

    const updated = await prisma.page.findUniqueOrThrow({ where: { id: page.id } });
    expect(updated.status).toBe("FAILED");
    expect(await prisma.pageRetryLog.count({ where: { pageId: page.id } })).toBe(
      MANUAL_RETRY_MAX
    );
  });

  it("blocks manual retries when the transcription rate limit is exceeded", async () => {
    const { user, page } = await createUserWithFailedPage("rl@test.dev");
    mockSession.mockResolvedValue({ userId: user.id });

    const windowStart = new Date(
      Math.floor(Date.now() / RATE_LIMIT_TRANSCRIBE_WINDOW_MS) *
        RATE_LIMIT_TRANSCRIBE_WINDOW_MS
    );
    await prisma.rateLimitCounter.create({
      data: {
        scope: "transcribe",
        key: user.id,
        windowStart,
        count: RATE_LIMIT_TRANSCRIBE_MAX,
      },
    });

    const res = await callRetry(page.id);
    expect(res.status).toBe(429);
    expect(res.headers.get("Retry-After")).toBeTruthy();

    // The page must not have been requeued.
    const updated = await prisma.page.findUniqueOrThrow({ where: { id: page.id } });
    expect(updated.status).toBe("FAILED");
  });
});
