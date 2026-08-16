import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "@/server/auth";
import { prisma } from "@/server/db";

export async function POST(req: NextRequest) {
  const session = await getServerSession();
  if (!session?.userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const formData = await req.formData();
    const title = formData.get("title") as string;
    const files = formData.getAll("files") as File[];

    if (!title || title.trim().length === 0) {
      return NextResponse.json({ error: "Title is required" }, { status: 400 });
    }

    if (!files || files.length === 0) {
      return NextResponse.json(
        { error: "At least one image is required" },
        { status: 400 }
      );
    }

    if (files.length > 20) {
      return NextResponse.json(
        { error: "Maximum 20 images per batch" },
        { status: 400 }
      );
    }

    const ACCEPTED_TYPES = [
      "image/jpeg",
      "image/png",
      "image/heic",
      "image/webp",
    ];
    const MAX_SIZE = 15 * 1024 * 1024;

    for (const file of files) {
      if (!ACCEPTED_TYPES.includes(file.type)) {
        return NextResponse.json(
          { error: `Unsupported file type: ${file.name}` },
          { status: 400 }
        );
      }
      if (file.size > MAX_SIZE) {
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
          { error: `File content does not match an accepted image type: ${file.name}` },
          { status: 400 }
        );
      }
      fileBuffers.push(buffer);
    }

    const user = await prisma.user.findUniqueOrThrow({
      where: { id: session.userId },
      select: { plan: true },
    });

    const { getPagesLimit } = await import("@/lib/config");
    const limit = getPagesLimit(user.plan);

    if (files.length > limit) {
      return NextResponse.json(
        {
          error: `This upload would exceed your monthly page limit (${limit} pages)`,
        },
        { status: 403 }
      );
    }

    const document = await prisma.document.create({
      data: {
        userId: session.userId,
        title: title.trim(),
        status: "PROCESSING",
        uploads: {
          create: files.map((f) => ({
            originalName: f.name,
            status: "PENDING",
          })),
        },
        pages: {
          create: files.map((_, i) => ({
            order: i + 1,
            imageKey: `pending/${crypto.randomUUID()}`,
            status: "QUEUED",
          })),
        },
      },
      include: { pages: true, uploads: true },
    });

    for (let i = 0; i < files.length; i++) {
      const buffer = fileBuffers[i];
      const ext = files[i].name.split(".").pop() ?? "jpg";
      const storageKey = `pages/${document.id}/${document.pages[i].id}.${ext}`;

      const { putObject } = await import("@/server/storage/client");
      await putObject(storageKey, buffer);

      await prisma.page.update({
        where: { id: document.pages[i].id },
        data: { imageKey: storageKey },
      });

      await prisma.upload.update({
        where: { id: document.uploads[i].id },
        data: { status: "COMPLETE" },
      });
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

    const { getBoss, ensureWorkers } = await import("@/server/jobs/queue");
    const { enqueueTranscribePage } = await import("@/server/jobs/transcribe-page");
    await ensureWorkers();
    const boss = getBoss();
    for (const page of document.pages) {
      await enqueueTranscribePage(boss, page.id, document.id);
    }

    return NextResponse.json({ documentId: document.id }, { status: 201 });
  } catch (err) {
    console.error("POST /api/documents failed", err);
    return NextResponse.json(
      { error: "Something went wrong" },
      { status: 500 }
    );
  }
}

export async function GET() {
  const session = await getServerSession();
  if (!session?.userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const documents = await prisma.document.findMany({
      where: { userId: session.userId },
      include: {
        pages: { select: { id: true, status: true, order: true } },
      },
      orderBy: { createdAt: "desc" },
    });

    return NextResponse.json({ documents });
  } catch (err) {
    console.error("GET /api/documents failed", err);
    return NextResponse.json(
      { error: "Something went wrong" },
      { status: 500 }
    );
  }
}
