import { prisma } from "@/server/db";
import { deleteObject } from "@/server/storage/client";
import { IMAGE_RETENTION_DAYS } from "@/lib/config";

export const IMAGE_PURGE_JOB_NAME = "image-purge";

export async function purgeOldImages(): Promise<void> {
  const cutoff = new Date();
  cutoff.setDate(cutoff.getDate() - IMAGE_RETENTION_DAYS);

  const oldPages = await prisma.page.findMany({
    where: {
      createdAt: { lt: cutoff },
      status: "COMPLETED",
    },
    select: { id: true, imageKey: true },
  });

  for (const page of oldPages) {
    try {
      await deleteObject(page.imageKey);
      await prisma.page.update({
        where: { id: page.id },
        data: { imageKey: "" },
      });
    } catch (err) {
      console.error(`Failed to purge image for page ${page.id}:`, err);
    }
  }

  const oldAssets = await prisma.pageAsset.findMany({
    where: {
      page: { createdAt: { lt: cutoff } },
      isFullPageFallback: false,
    },
    select: { id: true, imageKey: true },
  });

  for (const asset of oldAssets) {
    try {
      await deleteObject(asset.imageKey);
    } catch (err) {
      console.error(`Failed to purge asset ${asset.id}:`, err);
    }
  }
}
