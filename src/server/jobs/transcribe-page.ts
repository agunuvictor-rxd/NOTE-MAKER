import { PgBoss, Job } from "pg-boss";
import { prisma } from "@/server/db";
import { getActiveAdapter } from "@/server/ai";
import { getImageBuffer } from "@/server/storage/client";
import { checkDocumentCompletion } from "./batch-coordinator";
import { CONFIDENCE_THRESHOLD, AUTO_RETRY_MAX } from "@/lib/config";

export const JOB_NAME = "transcribe-page";

export interface TranscribePagePayload {
  pageId: string;
  documentId: string;
}

export async function transcribePage(
  pageId: string,
  documentId: string
): Promise<void> {
  const page = await prisma.page.findUniqueOrThrow({ where: { id: pageId } });
  if (page.status === "COMPLETED") return;

  await prisma.page.update({
    where: { id: pageId },
    data: { status: "PROCESSING" },
  });

  try {
    const imageBuffer = await getImageBuffer(page.imageKey);
    const adapter = getActiveAdapter();
    const result = await adapter.transcribeImage(imageBuffer);

    const blockData = result.blocks.map((b) => ({
      pageId,
      order: b.order,
      type: b.type as "HEADING" | "PARAGRAPH" | "LIST_ITEM",
      content: b.content,
      confidence: b.confidence,
      isLowConfidence: b.confidence < CONFIDENCE_THRESHOLD,
      modelVersion: b.modelVersion,
    }));

    const assetData = result.regions.map((r, i) => ({
      pageId,
      imageKey: page.imageKey,
      isFullPageFallback: r.confidence < CONFIDENCE_THRESHOLD,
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
        data: { status: "COMPLETED" },
      }),
    ]);

    await checkDocumentCompletion(documentId);
  } catch (err) {
    await prisma.page.update({
      where: { id: pageId },
      data: { status: "FAILED" },
    });
    throw err;
  }
}

export async function registerTranscribePageWorker(boss: PgBoss): Promise<void> {
  await boss.createQueue(JOB_NAME);
  await boss.work<TranscribePagePayload>(JOB_NAME, async (jobs: Job<TranscribePagePayload>[]) => {
    const job = jobs[0];
    if (!job) return;
    const { pageId, documentId } = job.data;
    await transcribePage(pageId, documentId);
  });
}

export async function enqueueTranscribePage(
  boss: PgBoss,
  pageId: string,
  documentId: string
): Promise<void> {
  await boss.createQueue(JOB_NAME);
  await boss.send(JOB_NAME, { pageId, documentId }, {
    retryLimit: AUTO_RETRY_MAX,
    retryBackoff: true,
  });
}
