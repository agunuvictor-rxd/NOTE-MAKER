import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "@/server/auth";
import { prisma } from "@/server/db";
import { MANUAL_RETRY_MAX, MANUAL_RETRY_WINDOW_MS } from "@/lib/config";
import { assertTranscribeAllowed } from "@/server/rate-limit/ai-limits";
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
    const { id } = await params;
    const page = await prisma.page.findFirst({
      where: {
        id,
        document: { userId: session.userId },
      },
      include: { document: true },
    });

    if (!page) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    if (page.status !== "FAILED") {
      return NextResponse.json(
        { error: "Only failed pages can be retried" },
        { status: 400 }
      );
    }

    const windowStart = new Date(Date.now() - MANUAL_RETRY_WINDOW_MS);
    const recentRetries = await prisma.$queryRawUnsafe<Record<string, unknown>[]>(
      `SELECT COUNT(*) as count FROM "PageRetryLog" WHERE "pageId" = $1 AND "createdAt" > $2`,
      id,
      windowStart
    );

    const retryCount = Number(recentRetries[0]?.count ?? 0);
    if (retryCount >= MANUAL_RETRY_MAX) {
      return NextResponse.json(
        {
          error: `Retry limit reached (${MANUAL_RETRY_MAX} per 24 hours). Please re-upload this page.`,
        },
        { status: 429 }
      );
    }

    // Per-user transcription budget: a retry is a real transcription job, so
    // it charges one token from the same window as batch enqueues.
    await assertTranscribeAllowed(session.userId, 1);

    await prisma.$transaction([
      prisma.page.update({
        where: { id },
        data: { status: "QUEUED", errorMessage: null },
      }),
      prisma.pageRetryLog.create({
        data: { pageId: id },
      }),
    ]);

    const { getBoss, ensureWorkers } = await import("@/server/jobs/queue");
    const { enqueueTranscribePage } = await import("@/server/jobs/transcribe-page");
    await ensureWorkers();
    await enqueueTranscribePage(getBoss(), id, page.document.id);

    return NextResponse.json({ ok: true, retried: retryCount + 1 });
  } catch (err) {
    console.error("POST /api/pages/[id]/retry failed", err);
    if (err instanceof RateLimitError) {
      const retryAfterSec = Math.ceil(err.retryAfterMs / 1000);
      return NextResponse.json(
        { error: err.message, retryAfterSec },
        { status: 429, headers: { "Retry-After": String(retryAfterSec) } }
      );
    }
    return NextResponse.json(
      { error: "Something went wrong" },
      { status: 500 }
    );
  }
}
