import { prisma } from "@/server/db";
import { deleteObject } from "@/server/storage/client";

export class AccountDeletionError extends Error {}

export async function deleteUserAccount(userId: string): Promise<void> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      avatarKey: true,
      documents: {
        select: {
          pages: {
            select: {
              imageKey: true,
              assets: { select: { imageKey: true } },
            },
          },
        },
      },
    },
  });

  if (!user) {
    return;
  }

  const storageKeys = new Set<string>();
  if (user.avatarKey) storageKeys.add(user.avatarKey);
  for (const doc of user.documents) {
    for (const page of doc.pages) {
      if (page.imageKey) storageKeys.add(page.imageKey);
      for (const asset of page.assets) {
        if (asset.imageKey) storageKeys.add(asset.imageKey);
      }
    }
  }

  await Promise.allSettled(
    Array.from(storageKeys).map((key) => deleteObject(key))
  );

  await prisma.user.delete({ where: { id: userId } });
}
