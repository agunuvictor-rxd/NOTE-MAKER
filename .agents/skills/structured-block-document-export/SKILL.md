---
name: structured-block-document-export
description: Use when adding or changing a transcription block type, or when touching .docx or .pdf export generation. Triggers on tasks touching src/server/export/, document export, Word export, PDF export, block rendering, or diagram/table embedding in exports.
---

# Structured Block Document Export

Renders the same structured block content into both `.docx` and `.pdf` so the two formats never drift apart. Laws come from PRD Section 7 (Technical Requirements) and Section 6 step 7 (AI Processing Pipeline).

## Steps

1. Treat the `TextBlock` and `PageAsset` records for a document (per `database-schema.md`) as the single source of content. Never read from two different data shapes for `.docx` versus `.pdf`.
2. Build or extend a shared block-to-render-instruction mapper that both exporters call. Do not write block-handling logic separately inside the `.docx` generator and the `.pdf` generator (PRD Section 7, Document export: "applied to the same structured block content... so both formats stay consistent").
3. For each block type (`HEADING`, `PARAGRAPH`, `LIST_ITEM`), implement its rendering in the shared mapper first, then call that mapper from both the `.docx` path and the `.pdf` path. Never add a new block type to only one exporter.
4. Preserve page breaks matching the original uploaded pages in both formats (PRD FR 22).
5. Preserve paragraph structure and detected headings, but not original layout, font, or spacing (PRD FR 23).
6. Place embedded diagram/table images inline at the position they appeared in the source page, using each `PageAsset`'s `positionX`/`positionY`/`width`/`height` (PRD FR 24).
7. If a `PageAsset.isFullPageFallback` is true, embed the full page image instead of a crop, in both formats identically (PRD Section 6, step 7; database-schema.md).
8. Gate `.docx` export behind the user's plan; `.pdf` export is always available (PRD Section 9, Business Model; Goal 3 correction in Section 3).
9. When a new block type or asset behavior is added, update the shared mapper once, then verify both rendered outputs contain the new behavior before considering the task done.

## Code skeleton

```typescript
// src/server/export/block-mapper.ts
import type { TextBlock, PageAsset } from "@prisma/client";

export interface RenderInstruction {
  kind: "heading" | "paragraph" | "list_item" | "image";
  text?: string;
  imageKey?: string;
  position?: { x: number; y: number; width: number; height: number };
}

// Single source of truth both exporters must call.
export function mapBlocksToInstructions(
  blocks: TextBlock[],
  assets: PageAsset[]
): RenderInstruction[] {
  const instructions: RenderInstruction[] = blocks
    .sort((a, b) => a.order - b.order)
    .map((block) => ({
      kind: block.type === "HEADING" ? "heading"
          : block.type === "LIST_ITEM" ? "list_item"
          : "paragraph",
      text: block.content,
    }));

  for (const asset of assets.sort((a, b) => a.orderInPage - b.orderInPage)) {
    instructions.push({
      kind: "image",
      imageKey: asset.imageKey, // full-page fallback or crop, same field either way
      position: { x: asset.positionX, y: asset.positionY, width: asset.width, height: asset.height },
    });
  }
  return instructions;
}

// src/server/export/docx-exporter.ts
import { mapBlocksToInstructions } from "./block-mapper";

export async function exportDocx(document: DocumentWithPages): Promise<Buffer> {
  for (const page of document.pages) {
    const instructions = mapBlocksToInstructions(page.blocks, page.assets);
    // render each instruction into the .docx document, insert page break between pages
  }
  throw new Error("not implemented");
}

// src/server/export/pdf-exporter.ts
import { mapBlocksToInstructions } from "./block-mapper";

export async function exportPdf(document: DocumentWithPages): Promise<Buffer> {
  for (const page of document.pages) {
    const instructions = mapBlocksToInstructions(page.blocks, page.assets);
    // render each instruction into the .pdf document, insert page break between pages
  }
  throw new Error("not implemented");
}
```

## Traps

- Adding a new block type's rendering logic directly inside the `.docx` exporter and forgetting the `.pdf` exporter, or vice versa.
- Reading block content from a slightly different query/shape in each exporter, which invites silent divergence.
- Skipping the full-page fallback check and always trying to crop, even when `isFullPageFallback` is true.
- Allowing `.docx` export on a Free-tier account that hasn't unlocked it.
- Losing page-break boundaries when concatenating multiple pages into one export.

## Verify before done

- [ ] The new or changed block/asset behavior is implemented once, in the shared mapper.
- [ ] Both `.docx` and `.pdf` outputs reflect the same content for the same document.
- [ ] Page breaks in the export match the original page boundaries.
- [ ] Full-page fallback assets render as full images, not attempted crops, in both formats.
- [ ] `.docx` export respects the plan gate; `.pdf` does not.
- [ ] Tests written: given one set of blocks/assets, both exporters produce output containing the same block content and the same image placements; a fallback asset renders identically in both formats; a Free-tier `.docx` export attempt is rejected.