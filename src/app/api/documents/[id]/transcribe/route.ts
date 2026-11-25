import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "@/server/auth";
import { prisma } from "@/server/db";
import { invalidateUserCaches } from "@/server/cache";
import type { TranscriptionSettings } from "@/lib/transcription-settings";
import { DEFAULT_TRANSCRIPTION_SETTINGS } from "@/lib/transcription-settings";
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

    // Accept transcription settings from client (with defaults as fallback)
    let settings: TranscriptionSettings = DEFAULT_TRANSCRIPTION_SETTINGS;
    let force = false;
    try {
      const body = await req.json();
      if (body?.settings && typeof body.settings === "object") {
        settings = { ...DEFAULT_TRANSCRIPTION_SETTINGS, ...body.settings };
      }
      if (typeof body?.force === "boolean") {
        force = body.force;
      }
    } catch {
      // No body or invalid JSON — use defaults
    }

    const document = await prisma.document.findFirst({
      where: { id, userId: session.userId },
      select: {
        id: true,
        status: true,
        pages: {
          select: { id: true, status: true },
        },
      },
    });

    if (!document) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    if (document.status === "TRANSCRIBING" || document.status === "PROCESSING") {
      return NextResponse.json(
        { error: "This document is already being transcribed" },
        { status: 409 }
      );
    }

    // When force is true (re-run extraction), also reset completed pages so
    // they get transcribed again from scratch.
    if (force) {
      const completedIds = document.pages
        .filter((page) => page.status === "COMPLETED")
        .map((page) => page.id);
      if (completedIds.length > 0) {
        await prisma.$transaction([
          prisma.page.updateMany({
            where: { id: { in: completedIds } },
            data: { status: "QUEUED", errorMessage: null },
          }),
          prisma.textBlock.deleteMany({
            where: { pageId: { in: completedIds } },
          }),
          prisma.pageAsset.deleteMany({
            where: { pageId: { in: completedIds } },
          }),
        ]);
      }
    }

    const queuablePages = document.pages.filter(
      (page) =>
        page.status === "QUEUED" ||
        page.status === "FAILED" ||
        (force && page.status === "COMPLETED")
    );

    if (queuablePages.length === 0) {
      return NextResponse.json(
        { error: "No pages are waiting to be transcribed" },
        { status: 400 }
      );
    }

    // Per-user throttle: charge one token per page so a batch burst stays
    // within the window budget. Manual per-page retries share this budget.
    await assertTranscribeAllowed(session.userId, queuablePages.length);

    await prisma.document.update({
      where: { id },
      data: { status: "TRANSCRIBING" },
    });
    await invalidateUserCaches(session.userId);

    const { getBoss, ensureWorkers } = await import("@/server/jobs/queue");
    const { enqueueTranscribePage } = await import(
      "@/server/jobs/transcribe-page"
    );
    await ensureWorkers();
    const boss = getBoss();
    for (const page of queuablePages) {
      await enqueueTranscribePage(boss, page.id, id, settings);
    }

    return NextResponse.json({ transcribed: queuablePages.length }, { status: 202 });
  } catch (err) {
    console.error("POST /api/documents/[id]/transcribe failed", err);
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
