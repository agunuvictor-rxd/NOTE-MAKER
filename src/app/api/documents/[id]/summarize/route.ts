import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "@/server/auth";
import { prisma } from "@/server/db";
import { summarizeNotes } from "@/server/ai/summarize";
import { assertSummarizeAllowed, consumeSummarizeProviderToken } from "@/server/rate-limit/ai-limits";
import { RateLimitError } from "@/server/rate-limit";

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await getServerSession();
  if (!session?.userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    // Per-user throttle on the synchronous DeepSeek summarize call.
    await assertSummarizeAllowed(session.userId);

    const { id } = await params;

    let blocks: { pageId: string; order: number; type: string; content: string }[] | undefined;
    let instructions: string | undefined;
    try {
      const body = await req.json();
      if (Array.isArray(body?.blocks)) blocks = body.blocks;
      if (typeof body?.instructions === "string" && body.instructions.trim()) {
        instructions = body.instructions.trim();
      }
    } catch {
      // No body or invalid JSON — fall back to stored blocks.
    }

    const document = await prisma.document.findFirst({
      where: { id, userId: session.userId },
      select: { id: true, status: true },
    });

    if (!document) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    // Resolve the text to summarize: honor client-edited blocks if the user
    // supplied them (so the summary reflects edits made in the viewer),
    // otherwise fall back to the stored transcription.
    let summarizeInput: { type: string; content: string }[];

    if (blocks && blocks.length > 0) {
      const pageIds = await prisma.page.findMany({
        where: { documentId: id },
        select: { id: true },
      });
      const allowed = new Set(pageIds.map((p) => p.id));
      summarizeInput = blocks
        .filter((b) => allowed.has(b.pageId))
        .sort((a, b) => a.order - b.order)
        .map((b) => ({ type: b.type, content: b.content }));
    } else {
      const pageBlocks = await prisma.textBlock.findMany({
        where: { page: { documentId: id } },
        orderBy: [{ page: { order: "asc" } }, { order: "asc" }],
        select: { type: true, content: true, order: true },
      });
      summarizeInput = pageBlocks.map((b) => ({
        type: b.type,
        content: b.content,
      }));
    }

    await consumeSummarizeProviderToken();
    const summary = await summarizeNotes(summarizeInput, { instructions });

    return NextResponse.json({ summary });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Something went wrong";
    console.error("POST /api/documents/[id]/summarize failed", err);

    if (message.includes("no transcribed text")) {
      return NextResponse.json({ error: message }, { status: 400 });
    }
    if (err instanceof RateLimitError) {
      const retryAfterSec = Math.ceil(err.retryAfterMs / 1000);
      return NextResponse.json(
        { error: err.message, retryAfterSec },
        { status: 429, headers: { "Retry-After": String(retryAfterSec) } }
      );
    }
    return NextResponse.json(
      { error: "Summarization failed. Please try again." },
      { status: 500 }
    );
  }
}