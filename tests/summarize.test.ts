import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";
import { prisma } from "@/server/db";
import { cleanDatabase } from "./helpers";
import { blocksToPlainText } from "@/server/ai/summarize";
import {
  RATE_LIMIT_SUMMARIZE_MAX,
  RATE_LIMIT_SUMMARIZE_WINDOW_MS,
} from "@/lib/config";

vi.mock("@/server/auth", () => ({
  getServerSession: vi.fn(),
}));

vi.mock("@/server/ai/summarize", async (importActual) => {
  const actual = (await importActual()) as typeof import("@/server/ai/summarize");
  return {
    ...actual,
    summarizeNotes: vi.fn(async () => "Mocked summary of the notes."),
  };
});

import { getServerSession } from "@/server/auth";
import { summarizeNotes } from "@/server/ai/summarize";
import { POST as summarize } from "@/app/api/documents/[id]/summarize/route";

const mockSession = getServerSession as ReturnType<typeof vi.fn>;
const mockSummarize = summarizeNotes as ReturnType<typeof vi.fn>;

function callSummarize(documentId: string, body?: unknown) {
  return summarize(
    new NextRequest("http://localhost/api/documents/x/summarize", {
      method: "POST",
      body: body === undefined ? undefined : JSON.stringify(body),
      headers: body === undefined ? undefined : { "Content-Type": "application/json" },
    }),
    { params: Promise.resolve({ id: documentId }) }
  );
}

describe("POST /api/documents/[id]/summarize", () => {
  beforeEach(async () => {
    await cleanDatabase(prisma);
    mockSession.mockReset();
    mockSummarize.mockClear();
    mockSummarize.mockResolvedValue("Mocked summary of the notes.");
  });

  it("rejects unauthenticated requests with 401", async () => {
    mockSession.mockResolvedValue(null);
    const res = await callSummarize("some-id", { blocks: [] });
    expect(res.status).toBe(401);
  });

  it("returns 404 when the document does not belong to the user", async () => {
    mockSession.mockResolvedValue({ userId: "user-a" });
    await prisma.user.create({
      data: { id: "user-a", email: "a@example.com", authProvider: "credentials", passwordHash: "x" },
    });
    const res = await callSummarize("missing-doc");
    expect(res.status).toBe(404);
  });

  it("returns 400 when there is no transcribed text", async () => {
    mockSession.mockResolvedValue({ userId: "user-a" });
    const user = await prisma.user.create({
      data: { id: "user-a", email: "a@example.com", authProvider: "credentials", passwordHash: "x" },
    });
    const document = await prisma.document.create({
      data: { userId: user.id, title: "Notes", status: "READY_FOR_REVIEW" },
    });

    mockSummarize.mockRejectedValue(
      new Error("There is no transcribed text to summarize yet.")
    );

    const res = await callSummarize(document.id);
    const body = (await res.json()) as { error: string };
    expect(res.status).toBe(400);
    expect(body.error).toContain("no transcribed text");
  });

  it("summarizes stored blocks and returns the summary", async () => {
    mockSession.mockResolvedValue({ userId: "user-a" });
    const user = await prisma.user.create({
      data: { id: "user-a", email: "a@example.com", authProvider: "credentials", passwordHash: "x" },
    });
    const document = await prisma.document.create({
      data: { userId: user.id, title: "Notes", status: "READY_FOR_REVIEW" },
    });
    const page = await prisma.page.create({
      data: {
        documentId: document.id,
        order: 1,
        status: "COMPLETED",
        imageKey: "pages/1.png",
      },
    });
    await prisma.textBlock.create({
      data: {
        pageId: page.id,
        order: 1,
        type: "PARAGRAPH",
        content: "Photosynthesis converts light into chemical energy.",
        confidence: 0.95,
        modelVersion: "pipeline:test",
      },
    });

    const res = await callSummarize(document.id);
    const body = (await res.json()) as { summary: string };
    expect(res.status).toBe(200);
    expect(body.summary).toBe("Mocked summary of the notes.");
  });

  it("returns 429 with Retry-After when the user exceeds the summarize rate limit", async () => {
    mockSession.mockResolvedValue({ userId: "user-a" });
    const user = await prisma.user.create({
      data: { id: "user-a", email: "a@example.com", authProvider: "credentials", passwordHash: "x" },
    });
    const document = await prisma.document.create({
      data: { userId: user.id, title: "Notes", status: "READY_FOR_REVIEW" },
    });

    // Preload the user's summarize window so the budget is already exhausted.
    const windowStart = new Date(
      Math.floor(Date.now() / RATE_LIMIT_SUMMARIZE_WINDOW_MS) *
        RATE_LIMIT_SUMMARIZE_WINDOW_MS
    );
    await prisma.rateLimitCounter.create({
      data: {
        scope: "summarize",
        key: user.id,
        windowStart,
        count: RATE_LIMIT_SUMMARIZE_MAX,
      },
    });

    const res = await callSummarize(document.id);
    expect(res.status).toBe(429);
    expect(res.headers.get("Retry-After")).toBeTruthy();
  });
});

describe("blocksToPlainText", () => {
  it("flattens blocks into readable text with list bullets", () => {
    const text = blocksToPlainText([
      { type: "HEADING", content: "Chapter 3" },
      { type: "PARAGRAPH", content: "Body text." },
      { type: "LIST_ITEM", content: "First point" },
    ]);
    expect(text).toContain("Chapter 3");
    expect(text).toContain("Body text.");
    expect(text).toContain("- First point");
  });

  it("drops empty blocks", () => {
    const text = blocksToPlainText([
      { type: "PARAGRAPH", content: "" },
      { type: "PARAGRAPH", content: "Only this survives." },
    ]);
    expect(text).toBe("Only this survives.");
  });
});