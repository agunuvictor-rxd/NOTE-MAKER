import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "@/server/auth";
import { getDocumentForExport } from "@/server/documents";
import { canExportDocx } from "@/lib/config";

export async function POST(req: NextRequest) {
  const session = await getServerSession();
  if (!session?.userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const { documentId, format, blocks } = await req.json();

    if (!documentId || !format) {
      return NextResponse.json(
        { error: "documentId and format are required" },
        { status: 400 }
      );
    }

    if (format !== "DOCX" && format !== "PDF" && format !== "TXT") {
      return NextResponse.json(
        { error: "Format must be DOCX, PDF, or TXT" },
        { status: 400 }
      );
    }

    const document = await getDocumentForExport(session.userId, documentId);

    if (!document) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    if (document.status !== "READY_FOR_REVIEW") {
      return NextResponse.json(
        { error: "Document is not ready for export yet" },
        { status: 400 }
      );
    }

    const { enforcePlanExpiry } = await import("@/server/billing");
    const plan = await enforcePlanExpiry(session.userId);

    if (format === "DOCX" && !canExportDocx(plan)) {
      return NextResponse.json(
        { error: "DOCX export requires a paid plan" },
        { status: 403 }
      );
    }

    // If the client supplies edited blocks, export those instead of the
    // stored DB blocks (reflecting user edits before download).
    const exportPages = document.pages.map((page) => {
      const edits = Array.isArray(blocks)
        ? (blocks as { pageId: string; order: number; type: string; content: string }[])
            .filter((b) => b.pageId === page.id)
            .sort((a, b) => a.order - b.order)
            .map(({ order, type, content }) => ({ order, type, content }))
        : null;

      return {
        order: page.order,
        blocks:
          edits && edits.length > 0
            ? edits
            : page.blocks.map(({ order, type, content }) => ({
                order,
                type,
                content,
              })),
        assets: page.assets,
      };
    });

    const exportDoc = {
      title: document.title,
      pages: exportPages,
    };

    const { generateExport } = await import("@/server/export");
    const buffer = await generateExport(
      exportDoc,
      format as "DOCX" | "PDF" | "TXT"
    );

    let contentType: string;
    if (format === "DOCX") {
      contentType = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
    } else if (format === "TXT") {
      contentType = "text/plain; charset=utf-8";
    } else {
      contentType = "application/pdf";
    }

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
