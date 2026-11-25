import { describe, it, expect, beforeEach, vi } from "vitest";
import { NextRequest } from "next/server";
import { prisma } from "@/server/db";
import { cleanDatabase } from "./helpers";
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
import { POST as transcribe } from "@/app/api/documents/[id]/transcribe/route";

const mockSession = getServerSession as ReturnType<typeof vi.fn>;

function callTranscribe(documentId: string) {
  return transcribe(
    new NextRequest("http://localhost/api/documents/x/transcribe", {
      method: "POST",
      body: JSON.stringify({}),
      headers: { "Content-Type": "application/json" },
    }),
    { params: Promise.resolve({ id: documentId }) }
  );
}

async function createUserWithQueuedPages() {
  const user = await prisma.user.create({
    data: {
      email: "transcribe@test.dev",
      authProvider: "credentials",
      passwordHash: "x",
    },
  });
  const document = await prisma.document.create({
    data: { userId: user.id, title: "Notes", status: "UPLOADED" },
  });
  const page = await prisma.page.create({
    data: {
      documentId: document.id,
      order: 1,
      imageKey: "pages/1.png",
      status: "QUEUED",
    },
  });
  return { user, document, page };
}

beforeEach(async () => {
  await cleanDatabase(prisma);
  mockSession.mockReset();
});

describe("POST /api/documents/[id]/transcribe", () => {
  it("returns 401 when unauthenticated", async () => {
    mockSession.mockResolvedValue(null);
    const res = await callTranscribe("anything");
    expect(res.status).toBe(401);
  });

  it("returns 404 for another user's document", async () => {
    const { document } = await createUserWithQueuedPages();
    const other = await prisma.user.create({
      data: {
        email: "other@test.dev",
        authProvider: "credentials",
        passwordHash: "x",
      },
    });
    mockSession.mockResolvedValue({ userId: other.id });

    const res = await callTranscribe(document.id);
    expect(res.status).toBe(404);
  });

  it("queues waiting pages and returns 202", async () => {
    const { user, page, document } = await createUserWithQueuedPages();
    mockSession.mockResolvedValue({ userId: user.id });

    const res = await callTranscribe(document.id);
    expect(res.status).toBe(202);
    expect((await res.json()).transcribed).toBe(1);

    const updated = await prisma.page.findUniqueOrThrow({ where: { id: page.id } });
    expect(updated.status).toBe("QUEUED");
  });

  it("returns 429 with Retry-After when the user exceeds the transcription rate limit", async () => {
    const { user, document } = await createUserWithQueuedPages();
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

    const res = await callTranscribe(document.id);
    expect(res.status).toBe(429);
    expect(res.headers.get("Retry-After")).toBeTruthy();

    // The document must not have been flipped to TRANSCRIBING on a 429.
    const updated = await prisma.document.findUniqueOrThrow({
      where: { id: document.id },
    });
    expect(updated.status).not.toBe("TRANSCRIBING");
  });
});