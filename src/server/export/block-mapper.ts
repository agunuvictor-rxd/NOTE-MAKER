export interface RenderInstruction {
  kind: "heading" | "paragraph" | "list_item" | "image";
  text?: string;
  imageKey?: string;
  position?: { x: number; y: number; width: number; height: number };
}

interface MapperBlock {
  order: number;
  type: string;
  content: string;
}

interface MapperAsset {
  imageKey: string;
  positionX: number;
  positionY: number;
  width: number;
  height: number;
  orderInPage: number;
}

export function mapBlocksToInstructions(
  blocks: MapperBlock[],
  assets: MapperAsset[]
): RenderInstruction[] {
  const instructions: RenderInstruction[] = blocks
    .sort((a, b) => a.order - b.order)
    .map((block) => ({
      kind:
        block.type === "HEADING"
          ? "heading"
          : block.type === "LIST_ITEM"
            ? "list_item"
            : "paragraph",
      text: block.content,
    }));

  for (const asset of assets.sort((a, b) => a.orderInPage - b.orderInPage)) {
    instructions.push({
      kind: "image",
      imageKey: asset.imageKey,
      position: {
        x: asset.positionX,
        y: asset.positionY,
        width: asset.width,
        height: asset.height,
      },
    });
  }

  return instructions;
}
