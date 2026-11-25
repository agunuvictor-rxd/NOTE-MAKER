import { generateDocx } from "./docx-exporter";
import { generatePdf } from "./pdf-exporter";

interface ExportBlock {
  order: number;
  type: string;
  content: string;
}

interface ExportAsset {
  imageKey: string;
  positionX: number;
  positionY: number;
  width: number;
  height: number;
  isFullPageFallback: boolean;
  orderInPage: number;
}

interface ExportPage {
  order: number;
  blocks: ExportBlock[];
  assets: ExportAsset[];
}

interface ExportDocument {
  title: string;
  pages: ExportPage[];
}

export async function generateExport(
  doc: ExportDocument,
  format: "DOCX" | "PDF" | "TXT"
): Promise<Buffer> {
  if (format === "DOCX") {
    return generateDocx(doc);
  }
  if (format === "TXT") {
    return generateTxt(doc);
  }
  return generatePdf(doc);
}

export function generateTxt(doc: ExportDocument): Buffer {
  const lines: string[] = [];
  lines.push(doc.title);
  lines.push("");
  for (const page of doc.pages) {
    if (doc.pages.length > 1) {
      lines.push(`--- Page ${page.order} ---`);
    }
    for (const block of page.blocks) {
      if (block.type === "HEADING") {
        lines.push("");
        lines.push(block.content.toUpperCase());
      } else if (block.type === "LIST_ITEM") {
        lines.push(`  • ${block.content}`);
      } else {
        lines.push(block.content);
      }
    }
    lines.push("");
  }
  return Buffer.from(lines.join("\n"), "utf8");
}
