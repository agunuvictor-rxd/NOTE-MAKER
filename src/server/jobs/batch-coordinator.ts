import { prisma } from "@/server/db";

const STALE_PROCESSING_MS = 15 * 60 * 1000;

export async function checkDocumentCompletion(
  documentId: string
): Promise<void> {
  const staleCutoff = new Date(Date.now() - STALE_PROCESSING_MS);

  await prisma.page.updateMany({
    where: {
      documentId,
      status: "PROCESSING",
      createdAt: { lt: staleCutoff },
    },
    data: { status: "FAILED" },
  });

  const remaining = await prisma.page.count({
    where: {
      documentId,
      status: { notIn: ["COMPLETED", "FAILED"] },
    },
  });

  if (remaining > 0) return;

  const anyCompleted = await prisma.page.count({
    where: { documentId, status: "COMPLETED" },
  });

  await prisma.document.updateMany({
    where: { id: documentId, status: { in: ["TRANSCRIBING", "PROCESSING"] } },
    data: { status: anyCompleted > 0 ? "READY_FOR_REVIEW" : "FAILED" },
  });
}
