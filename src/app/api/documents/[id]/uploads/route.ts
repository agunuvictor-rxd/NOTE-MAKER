import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "@/server/auth";
import { prisma } from "@/server/db";
import { invalidateUserCaches } from "@/server/cache";
import { MAX_BATCH_SIZE, MAX_FILE_SIZE_BYTES } from "@/lib/config";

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
    const document = await prisma.document.findFirst({
      where: { id, userId: session.userId },
      select: { id: true },
    });

    if (!document) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    const formData = await req.formData();
    const files = formData.getAll("files") as File[];

    if (!files || files.length === 0) {
      return NextResponse.json(
        { error: "At least one image is required" },
        { status: 400 }
      );
    }

    if (files.length > MAX_BATCH_SIZE) {
      return NextResponse.json(
        { error: `Maximum ${MAX_BATCH_SIZE} images per batch` },
        { status: 400 }
      );
    }

    const ACCEPTED_TYPES = [
      "image/jpeg",
      "image/png",
      "image/heic",
      "image/webp",
    ];

    for (const file of files) {
      if (!ACCEPTED_TYPES.includes(file.type)) {
        return NextResponse.json(
          { error: `Unsupported file type: ${file.name}` },
          { status: 400 }
        );
      }
      if (file.size > MAX_FILE_SIZE_BYTES) {
        return NextResponse.json(
          { error: `File too large: ${file.name}` },
          { status: 400 }
        );
      }
    }

    const { fileTypeFromBuffer } = await import("file-type");
    const ACCEPTED_MIMES = ["image/jpeg", "image/png", "image/webp"];
    const fileBuffers: Buffer[] = [];
    for (const file of files) {
      const buffer = Buffer.from(await file.arrayBuffer());
      const detected = await fileTypeFromBuffer(buffer);
      if (!detected || !ACCEPTED_MIMES.includes(detected.mime)) {
        return NextResponse.json(
          {
            error: `File content does not match an accepted image type: ${file.name}`,
          },
          { status: 400 }
        );
      }
      fileBuffers.push(buffer);
    }

    const { enforcePlanExpiry, activatePendingPlanAtUsageLimit } = await import(
      "@/server/billing"
    );
    const { getPagesLimit } = await import("@/lib/config");
    await enforcePlanExpiry(session.userId);
    const plan = await activatePendingPlanAtUsageLimit(
      session.userId,
      files.length
    );
    const limit = getPagesLimit(plan);
    const existingPages = await prisma.page.count({
      where: { documentId: id },
    });

    if (existingPages + files.length > limit) {
      return NextResponse.json(
        {
          error: `This upload would exceed your monthly page limit (${limit} pages)`,
        },
        { status: 403 }
      );
    }

    const pagesUpdated = await prisma.user.updateMany({
      where: {
        id: session.userId,
        pagesUsedThisPeriod: { lte: limit - files.length },
      },
      data: {
        pagesUsedThisPeriod: { increment: files.length },
      },
    });

    if (pagesUpdated.count === 0) {
      return NextResponse.json(
        {
          error: `This upload would exceed your monthly page limit (${limit} pages)`,
        },
        { status: 403 }
      );
    }

    const lastPage = await prisma.page.findFirst({
      where: { documentId: id },
      orderBy: { order: "desc" },
      select: { order: true },
    });
    const startOrder = (lastPage?.order ?? 0) + 1;

    const uploads = await prisma.$transaction(
      files.map((file) =>
        prisma.upload.create({
          data: { documentId: id, originalName: file.name, status: "PENDING" },
        })
      )
    );

    const pages = await prisma.$transaction(
      files.map((_, i) =>
        prisma.page.create({
          data: {
            documentId: id,
            order: startOrder + i,
            imageKey: `pending/${crypto.randomUUID()}`,
            status: "QUEUED",
          },
        })
      )
    );

    const uploadedKeys: string[] = [];
    try {
      for (let i = 0; i < files.length; i++) {
        const buffer = fileBuffers[i];
        const ext = files[i].name.split(".").pop() ?? "jpg";
        const storageKey = `pages/${id}/${pages[i].id}.${ext}`;

        const { putObject } = await import("@/server/storage/client");
        await putObject(storageKey, buffer);
        uploadedKeys.push(storageKey);

        await prisma.page.update({
          where: { id: pages[i].id },
          data: { imageKey: storageKey },
        });

        await prisma.upload.update({
          where: { id: uploads[i].id },
          data: { status: "COMPLETE" },
        });
      }

      await prisma.document.update({
        where: { id },
        data: { status: "UPLOADED" },
      });
      await invalidateUserCaches(session.userId);
    } catch (s3Err) {
      const { deleteObject } = await import("@/server/storage/client");
      await Promise.allSettled(uploadedKeys.map((key) => deleteObject(key)));
      await prisma.page.deleteMany({
        where: { id: { in: pages.map((p) => p.id) } },
      });
      await prisma.upload.deleteMany({
        where: { id: { in: uploads.map((u) => u.id) } },
      });
      await invalidateUserCaches(session.userId);
      throw s3Err;
    }

    return NextResponse.json(
      { documentId: id, added: files.length },
      { status: 201 }
    );
  } catch (err) {
    console.error("POST /api/documents/[id]/uploads failed", err);
    return NextResponse.json(
      { error: "Something went wrong" },
      { status: 500 }
    );
  }
}
