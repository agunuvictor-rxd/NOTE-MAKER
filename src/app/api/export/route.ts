import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "@/server/auth";
import { prisma } from "@/server/db";
import { canExportDocx } from "@/lib/config";

export async function POST(req: NextRequest) {
  const session = await getServerSession();
  if (!session?.userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const { documentId, format } = await req.json();

    if (!documentId || !format) {
      return NextResponse.json(
        { error: "documentId and format are required" },
        { status: 400 }
      );
    }

    if (format !== "DOCX" && format !== "PDF") {
      return NextResponse.json(
        { error: "Format must be DOCX or PDF" },
        { status: 400 }
      );
    }

    const document = await prisma.document.findFirst({
      where: { id: documentId, userId: session.userId },
      include: {
        pages: {
          include: {
            blocks: { orderBy: { order: "asc" } },
            assets: { orderBy: { orderInPage: "asc" } },
          },
          orderBy: { order: "asc" },
        },
        user: { select: { plan: true } },
      },
    });

    if (!document) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    if (document.status !== "READY_FOR_REVIEW") {
      return NextResponse.json(
        { error: "Document is not ready for export yet" },
        { status: 400 }
      );
    }

    if (format === "DOCX" && !canExportDocx(document.user.plan)) {
      return NextResponse.json(
        { error: "DOCX export requires a paid plan" },
        { status: 403 }
      );
    }

    const { generateExport } = await import("@/server/export");
    const buffer = await generateExport(document, format as "DOCX" | "PDF");

    const contentType =
      format === "DOCX"
        ? "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
        : "application/pdf";

    const filename = `${document.title}.${format.toLowerCase()}`;

    return new NextResponse(new Uint8Array(buffer), {
      headers: {
        "Content-Type": contentType,
        "Content-Disposition": `attachment; filename="${filename}"`,
      },
    });
  } catch (err) {
    console.error("POST /api/export failed", err);
    return NextResponse.json(
      { error: "Something went wrong" },
      { status: 500 }
    );
  }
}
