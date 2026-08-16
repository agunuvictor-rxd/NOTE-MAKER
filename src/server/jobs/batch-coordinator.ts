import { prisma } from "@/server/db";

export async function checkDocumentCompletion(
  documentId: string
): Promise<void> {
  const document = await prisma.document.findUniqueOrThrow({
    where: { id: documentId },
    include: { pages: { select: { status: true } } },
  });

  const allProcessed = document.pages.every(
    (p) => p.status === "COMPLETED" || p.status === "FAILED"
  );

  if (!allProcessed) return;

  const anyCompleted = document.pages.some((p) => p.status === "COMPLETED");

  await prisma.document.update({
    where: { id: documentId },
    data: { status: anyCompleted ? "READY_FOR_REVIEW" : "FAILED" },
  });
}
