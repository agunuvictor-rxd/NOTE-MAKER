import { PDFDocument, StandardFonts, rgb, type PDFFont } from "pdf-lib";
import { mapBlocksToInstructions } from "./block-mapper";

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

export async function generatePdf(doc: ExportDocument): Promise<Buffer> {
  const pdfDoc = await PDFDocument.create();
  const font = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const boldFont = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

  const PAGE_WIDTH = 612;
  const PAGE_HEIGHT = 792;
  const MARGIN = 72;
  const CONTENT_WIDTH = PAGE_WIDTH - MARGIN * 2;

  for (let i = 0; i < doc.pages.length; i++) {
    const page = doc.pages[i];
    const instructions = mapBlocksToInstructions(page.blocks, page.assets);
    const pdfPage = pdfDoc.addPage([PAGE_WIDTH, PAGE_HEIGHT]);

    let y = PAGE_HEIGHT - MARGIN;

    for (const inst of instructions) {
      if (y < MARGIN + 40) break;

      switch (inst.kind) {
        case "heading": {
          const text = inst.text ?? "";
          const fontSize = 18;
          pdfPage.drawText(text, {
            x: MARGIN,
            y,
            font: boldFont,
            size: fontSize,
            color: rgb(0, 0, 0),
          });
          y -= fontSize + 16;
          break;
        }
        case "list_item": {
          const text = `• ${inst.text ?? ""}`;
          const fontSize = 11;
          const lines = wrapText(text, font, fontSize, CONTENT_WIDTH);
          for (const line of lines) {
            if (y < MARGIN) break;
            pdfPage.drawText(line, {
              x: MARGIN,
              y,
              font,
              size: fontSize,
              color: rgb(0.05, 0.05, 0.05),
            });
            y -= fontSize + 4;
          }
          y -= 4;
          break;
        }
        case "paragraph": {
          const text = inst.text ?? "";
          const fontSize = 11;
          const lines = wrapText(text, font, fontSize, CONTENT_WIDTH);
          for (const line of lines) {
            if (y < MARGIN) break;
            pdfPage.drawText(line, {
              x: MARGIN,
              y,
              font,
              size: fontSize,
              color: rgb(0.05, 0.05, 0.05),
            });
            y -= fontSize + 4;
          }
          y -= 8;
          break;
        }
        case "image": {
          const fontSize = 10;
          pdfPage.drawText(`[Image: ${inst.imageKey}]`, {
            x: MARGIN,
            y,
            font,
            size: fontSize,
            color: rgb(0.5, 0.5, 0.5),
          });
          y -= fontSize + 12;
          break;
        }
      }
    }
  }

  const pdfBytes = await pdfDoc.save();
  return Buffer.from(pdfBytes);
}

function wrapText(
  text: string,
  font: PDFFont,
  fontSize: number,
  maxWidth: number
): string[] {
  const words = text.split(" ");
  const lines: string[] = [];
  let currentLine = "";

  for (const word of words) {
    const testLine = currentLine ? `${currentLine} ${word}` : word;
    const width = font.widthOfTextAtSize(testLine, fontSize);
    if (width > maxWidth && currentLine) {
      lines.push(currentLine);
      currentLine = word;
    } else {
      currentLine = testLine;
    }
  }
  if (currentLine) lines.push(currentLine);
  return lines.length > 0 ? lines : [""];
}
