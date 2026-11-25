import { describe, it, expect, beforeEach } from "vitest";
import { prisma } from "@/server/db";
import { cleanDatabase } from "./helpers";
import {
  getUserDocumentList,
  getDocumentForExport,
} from "@/server/documents";
import { getEntitlementSnapshot } from "@/server/billing";
import { invalidateUserCaches, resetCacheState } from "@/server/cache";

beforeEach(async () => {
  await cleanDatabase(prisma);
  await resetCacheState();
});

describe("document-list cache (doclist:)", () => {
  it("serves cached list until invalidated, then reads fresh data", async () => {
    const user = await prisma.user.create({
      data: { email: "list1@test.dev", authProvider: "credentials" },
    });
    await prisma.document.create({
      data: { userId: user.id, title: "Alpha", status: "UPLOADED" },
    });

    const first = await getUserDocumentList(user.id);
    expect(first).toHaveLength(1);
    expect(first[0].title).toBe("Alpha");
    expect(first[0].createdAt).toEqual(expect.any(String));

    await prisma.document.create({
      data: { userId: user.id, title: "Beta", status: "UPLOADED" },
    });
    const cached = await getUserDocumentList(user.id);
    expect(cached).toHaveLength(1);

    await invalidateUserCaches(user.id);
    const fresh = await getUserDocumentList(user.id);
    expect(fresh).toHaveLength(2);
    expect(fresh.map((d) => d.title).sort()).toEqual(["Alpha", "Beta"]);
  });

  it("scopes the cached list per user", async () => {
    const userA = await prisma.user.create({
      data: { email: "lista@test.dev", authProvider: "credentials" },
    });
    const userB = await prisma.user.create({
      data: { email: "listb@test.dev", authProvider: "credentials" },
    });
    await prisma.document.create({
      data: { userId: userA.id, title: "A only", status: "UPLOADED" },
    });

    expect(await getUserDocumentList(userA.id)).toHaveLength(1);
    expect(await getUserDocumentList(userB.id)).toHaveLength(0);
  });
});

describe("export document-read cache (document:)", () => {
  async function seededReviewDocument(userId: string) {
    const doc = await prisma.document.create({
      data: { userId, title: "Note", status: "READY_FOR_REVIEW" },
    });
    const page = await prisma.page.create({
      data: {
        documentId: doc.id,
        order: 1,
        imageKey: "pages/demo/page.jpg",
        status: "COMPLETED",
      },
    });
    const block = await prisma.textBlock.create({
      data: {
        pageId: page.id,
        order: 1,
        type: "PARAGRAPH",
        content: "hello",
        confidence: 0.98,
        isLowConfidence: false,
        modelVersion: "claude-test",
      },
    });
    return { doc, page, block };
  }

  it("serves cached export read and refreshes after invalidation", async () => {
    const user = await prisma.user.create({
      data: { email: "exp1@test.dev", authProvider: "credentials" },
    });
    const { doc, page, block } = await seededReviewDocument(user.id);

    const first = await getDocumentForExport(user.id, doc.id);
    expect(first).not.toBeNull();
    expect(first!.title).toBe("Note");
    expect(first!.status).toBe("READY_FOR_REVIEW");
    expect(first!.pages[0].blocks[0].content).toBe("hello");

    await prisma.textBlock.update({
      where: { id: block.id },
      data: { content: "edited on disk" },
    });

    const cached = await getDocumentForExport(user.id, doc.id);
    expect(cached!.pages[0].blocks[0].content).toBe("hello");

    await invalidateUserCaches(user.id);
    const fresh = await getDocumentForExport(user.id, doc.id);
    expect(fresh!.pages[0].blocks[0].content).toBe("edited on disk");
    expect(fresh!.pages[0].id).toBe(page.id);
  });

  it("scopes the export read to the owner", async () => {
    const owner = await prisma.user.create({
      data: { email: "exp2@test.dev", authProvider: "credentials" },
    });
    const other = await prisma.user.create({
      data: { email: "exp3@test.dev", authProvider: "credentials" },
    });
    const { doc } = await seededReviewDocument(owner.id);

    expect(await getDocumentForExport(other.id, doc.id)).toBeNull();
  });
});

describe("upload-path invalidation", () => {
  it("entitlement and doclist reflect an upload after invalidateUserCaches", async () => {
    const user = await prisma.user.create({
      data: {
        email: "up@test.dev",
        authProvider: "credentials",
        plan: "PLUS",
        pagesUsedThisPeriod: 0,
      },
    });
    const doc = await prisma.document.create({
      data: { userId: user.id, title: "UploadDoc", status: "PROCESSING" },
    });

    expect((await getEntitlementSnapshot(user.id)).pagesUsedThisPeriod).toBe(0);
    expect((await getUserDocumentList(user.id))[0].status).toBe("PROCESSING");

    await prisma.user.update({
      where: { id: user.id },
      data: { pagesUsedThisPeriod: { increment: 3 } },
    });
    await prisma.document.update({
      where: { id: doc.id },
      data: { status: "UPLOADED" },
    });
    await invalidateUserCaches(user.id);

    expect((await getEntitlementSnapshot(user.id)).pagesUsedThisPeriod).toBe(3);
    expect((await getUserDocumentList(user.id))[0].status).toBe("UPLOADED");
  });
});