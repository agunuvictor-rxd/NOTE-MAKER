import { describe, it, expect, beforeEach } from "vitest";
import { prisma } from "@/server/db";
import { cleanDatabase } from "./helpers";

beforeEach(async () => {
  await cleanDatabase(prisma);
});

describe("account deletion (FR 28)", () => {
  it("cascade-deletes all documents, pages, uploads, blocks, assets, and verifications", async () => {
    const user = await prisma.user.create({
      data: { email: "delete@test.dev", authProvider: "credentials", passwordHash: "x" },
    });

    const document = await prisma.document.create({
      data: { userId: user.id, title: "Notes", status: "READY_FOR_REVIEW" },
    });

    const upload = await prisma.upload.create({
      data: { documentId: document.id, originalName: "page.png", status: "COMPLETE" },
    });

    const page = await prisma.page.create({
      data: { documentId: document.id, order: 1, imageKey: "pages/1.png", status: "COMPLETED" },
    });

    const block = await prisma.textBlock.create({
      data: {
        pageId: page.id,
        order: 1,
        type: "PARAGRAPH",
        content: "transcribed text",
        confidence: 0.9,
        modelVersion: "test-model",
      },
    });

    const asset = await prisma.pageAsset.create({
      data: {
        pageId: page.id,
        imageKey: "pages/1-diagram.png",
        positionX: 0,
        positionY: 0,
        width: 50,
        height: 50,
        orderInPage: 1,
      },
    });

    await prisma.emailVerification.create({
      data: { userId: user.id, codeHash: "abc123", expiresAt: new Date() },
    });

    await prisma.pendingPlanChange.create({
      data: {
        userId: user.id,
        plan: "PLUS",
        billingCycle: "MONTHLY",
        amountMinor: 950000,
        currency: "NGN",
        txRef: "tx-delete-cascade",
      },
    });

    await prisma.user.delete({ where: { id: user.id } });

    expect(await prisma.user.count({ where: { id: user.id } })).toBe(0);
    expect(await prisma.document.count({ where: { id: document.id } })).toBe(0);
    expect(await prisma.upload.count({ where: { id: upload.id } })).toBe(0);
    expect(await prisma.page.count({ where: { id: page.id } })).toBe(0);
    expect(await prisma.textBlock.count({ where: { id: block.id } })).toBe(0);
    expect(await prisma.pageAsset.count({ where: { id: asset.id } })).toBe(0);
    expect(await prisma.emailVerification.count()).toBe(0);
    expect(await prisma.pendingPlanChange.count()).toBe(0);
  });
});
