import { Document as DocxDocument, Packer, Paragraph, TextRun, HeadingLevel } from "docx";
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

export async function generateDocx(doc: ExportDocument): Promise<Buffer> {
  const paragraphs: Paragraph[] = [];

  for (let i = 0; i < doc.pages.length; i++) {
    const page = doc.pages[i];
    const instructions = mapBlocksToInstructions(page.blocks, page.assets);

    for (const inst of instructions) {
      switch (inst.kind) {
        case "heading":
          paragraphs.push(
            new Paragraph({
              children: [
                new TextRun({
                  text: inst.text ?? "",
                  bold: true,
                  size: 32,
                }),
              ],
              heading: HeadingLevel.HEADING_1,
              spacing: { before: 240, after: 120 },
            })
          );
          break;
        case "list_item":
          paragraphs.push(
            new Paragraph({
              children: [
                new TextRun({
                  text: `• ${inst.text ?? ""}`,
                }),
              ],
              spacing: { before: 60, after: 60 },
            })
          );
          break;
        case "paragraph":
          paragraphs.push(
            new Paragraph({
              children: [new TextRun({ text: inst.text ?? "" })],
              spacing: { before: 120, after: 120 },
            })
          );
          break;
        case "image":
          paragraphs.push(
            new Paragraph({
              children: [
                new TextRun({
                  text: `[Image: ${inst.imageKey}]`,
                  italics: true,
                  color: "888888",
                }),
              ],
              spacing: { before: 120, after: 120 },
            })
          );
          break;
      }
    }

    if (i < doc.pages.length - 1) {
      paragraphs.push(
        new Paragraph({
          children: [],
          pageBreakBefore: true,
        })
      );
    }
  }

  const document = new DocxDocument({
    sections: [
      {
        properties: {},
        children: paragraphs,
      },
    ],
  });

  const buffer = await Packer.toBuffer(document);
  return Buffer.from(buffer);
}
