import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "@/server/auth";
import { prisma } from "@/server/db";
import { invalidateUserCaches } from "@/server/cache";
import { deleteObject } from "@/server/storage/client";

export async function GET(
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
      include: {
        pages: {
          include: {
            blocks: { orderBy: { order: "asc" } },
            assets: { orderBy: { orderInPage: "asc" } },
          },
          orderBy: { order: "asc" },
        },
      },
    });

    if (!document) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    return NextResponse.json(document);
  } catch (err) {
    console.error("GET /api/documents/[id] failed", err);
    return NextResponse.json(
      { error: "Something went wrong" },
      { status: 500 }
    );
  }
}

export async function DELETE(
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
    });

    if (!document) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    const fullDoc = await prisma.document.findFirst({
      where: { id, userId: session.userId },
      include: {
        pages: {
          select: { imageKey: true, assets: { select: { imageKey: true } } },
        },
      },
    });

    const s3Keys = new Set<string>();
    if (fullDoc) {
      for (const page of fullDoc.pages) {
        if (page.imageKey) s3Keys.add(page.imageKey);
        for (const asset of page.assets) {
          if (asset.imageKey) s3Keys.add(asset.imageKey);
        }
      }
    }

    await Promise.allSettled(
      Array.from(s3Keys).map((key) => deleteObject(key))
    );

    await prisma.document.delete({ where: { id } });
    await invalidateUserCaches(session.userId);

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("DELETE /api/documents/[id] failed", err);
    return NextResponse.json(
      { error: "Something went wrong" },
      { status: 500 }
    );
  }
}
