import type { PrismaClient } from "@prisma/client";

export async function cleanDatabase(prisma: PrismaClient): Promise<void> {
  await prisma.processedBillingEvent.deleteMany();
  await prisma.billingAuditLog.deleteMany();
  await prisma.pageRetryLog.deleteMany();
  await prisma.user.deleteMany();
}
