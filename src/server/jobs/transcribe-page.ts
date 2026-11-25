import { PgBoss, Job } from "pg-boss";
import { prisma } from "@/server/db";
import { invalidateUserCaches } from "@/server/cache";
import { getActiveAdapter } from "@/server/ai";
import { preprocessImage } from "@/server/ai/image-preprocess";
import { getImageBuffer } from "@/server/storage/client";
import { checkDocumentCompletion } from "./batch-coordinator";
import { consumeProviderTokens } from "@/server/rate-limit/ai-limits";
import {
  CONFIDENCE_THRESHOLD,
  AUTO_RETRY_MAX,
  TRANSCRIBE_WORKER_CONCURRENCY,
  TRANSCRIBE_WORKER_BATCH_SIZE,
} from "@/lib/config";
import type { TranscriptionSettings } from "@/lib/transcription-settings";
import { DEFAULT_TRANSCRIPTION_SETTINGS } from "@/lib/transcription-settings";
import type { JobLogStatus } from "@prisma/client";

export const JOB_NAME = "transcribe-page";

export interface TranscribePagePayload {
  pageId: string;
  documentId: string;
  settings?: TranscriptionSettings;
}

export async function transcribePage(
  pageId: string,
  documentId: string,
  settings: TranscriptionSettings = DEFAULT_TRANSCRIPTION_SETTINGS
): Promise<void> {
  const page = await prisma.page.findUniqueOrThrow({ where: { id: pageId } });
  if (page.status === "COMPLETED") return;

  const doc = await prisma.document.findUniqueOrThrow({ where: { id: documentId } });

  const jobLog = await prisma.jobLog.create({
    data: {
      jobName: "transcribe-page",
      pageId,
      documentId,
      userId: doc.userId,
      status: "STARTED",
    },
  });

  const startTime = Date.now();

  await prisma.page.update({
    where: { id: pageId },
    data: { status: "PROCESSING" },
  });

  try {
    const rawImage = await getImageBuffer(page.imageKey);
    const imageBuffer = await preprocessImage(rawImage, settings);

    // Global cross-user provider budget. If exhausted, this throws a transient
    // RateLimitError and pg-boss retries the job with backoff (AUTO_RETRY_MAX);
    // it is NOT a hard page failure.
    await consumeProviderTokens();

    const adapter = getActiveAdapter();
    const result = await adapter.transcribeImage(imageBuffer, settings);

    const effectiveThreshold = settings.confidenceThreshold ?? CONFIDENCE_THRESHOLD;

    const blockData = result.blocks.map((b) => ({
      pageId,
      order: b.order,
      type: b.type as "HEADING" | "PARAGRAPH" | "LIST_ITEM",
      content: b.content,
      confidence: b.confidence,
      isLowConfidence: b.confidence < effectiveThreshold,
      modelVersion: b.modelVersion,
    }));

    const assetData = result.regions.map((r, i) => ({
      pageId,
      imageKey: page.imageKey,
      isFullPageFallback: r.confidence < effectiveThreshold,
      positionX: r.positionX,
      positionY: r.positionY,
      width: r.width,
      height: r.height,
      orderInPage: i + 1,
    }));

    await prisma.$transaction([
      prisma.textBlock.createMany({ data: blockData }),
      prisma.pageAsset.createMany({ data: assetData }),
      prisma.page.update({
        where: { id: pageId },
        data: { status: "COMPLETED", errorMessage: null },
      }),
    ]);

    await prisma.jobLog.update({
      where: { id: jobLog.id },
      data: {
        status: "COMPLETED",
        modelVersion: result.blocks[0]?.modelVersion,
        durationMs: Date.now() - startTime,
        completedAt: new Date(),
      },
    });

    await checkDocumentCompletion(documentId);
    await invalidateUserCaches(doc.userId);
  } catch (err) {
    const errorMessage = err instanceof Error ? err.message : String(err);

    await prisma.jobLog.update({
      where: { id: jobLog.id },
      data: {
        status: "FAILED",
        errorMessage,
        durationMs: Date.now() - startTime,
        completedAt: new Date(),
      },
    });

    await prisma.page.update({
      where: { id: pageId },
      data: { status: "FAILED", errorMessage },
    });
    await invalidateUserCaches(doc.userId);
    throw err;
  }
}

export async function registerTranscribePageWorker(boss: PgBoss): Promise<void> {
  await boss.createQueue(JOB_NAME);
  await boss.work<TranscribePagePayload>(
    JOB_NAME,
    { localConcurrency: TRANSCRIBE_WORKER_CONCURRENCY, batchSize: TRANSCRIBE_WORKER_BATCH_SIZE },
    async (jobs: Job<TranscribePagePayload>[]) => {
      const job = jobs[0];
      if (!job) return;
      const { pageId, documentId, settings } = job.data;
      await transcribePage(pageId, documentId, settings);
    }
  );
}

export async function enqueueTranscribePage(
  boss: PgBoss,
  pageId: string,
  documentId: string,
  settings?: TranscriptionSettings
): Promise<void> {
  const doc = await prisma.document.findUniqueOrThrow({ where: { id: documentId } });

  await prisma.jobLog.create({
    data: {
      jobName: "transcribe-page",
      pageId,
      documentId,
      userId: doc.userId,
      status: "ENQUEUED",
    },
  });

  await boss.createQueue(JOB_NAME);
  await boss.send(JOB_NAME, { pageId, documentId, settings }, {
    retryLimit: AUTO_RETRY_MAX,
    retryBackoff: true,
  });
}
