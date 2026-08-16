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
  format: "DOCX" | "PDF"
): Promise<Buffer> {
  if (format === "DOCX") {
    return generateDocx(doc);
  }
  return generatePdf(doc);
}
