import { DeepSeekAdapter } from "./deepseek-adapter";

/**
 * Summarizes a set of structured note blocks into concise review form.
 * Called only from server-side code (API routes / server actions), never
 * from client components — DeepSeek is a server-only provider.
 */
export interface SummarizableBlock {
  type: string;
  content: string;
}

export interface SummarizeOptions {
  /** Optional user instruction shaping the summary (e.g. "exam-style", "short"). */
  instructions?: string;
  /** Optional explicit language for the summary. */
  language?: string;
}

export function blocksToPlainText(blocks: SummarizableBlock[]): string {
  return blocks
    .map((b) =>
      b.type === "LIST_ITEM" && b.content.trim() ? `- ${b.content}` : b.content
    )
    .filter((line) => line.trim().length > 0)
    .join("\n");
}

export async function summarizeNotes(
  blocks: SummarizableBlock[],
  options?: SummarizeOptions
): Promise<string> {
  const text = blocksToPlainText(blocks);
  if (text.trim().length === 0) {
    throw new Error("There is no transcribed text to summarize yet.");
  }

  const adapter = new DeepSeekAdapter();
  // Defensive cap: bound the input so an unusually long document cannot
  // blow past the model context window on a single summary call.
  const input = text.length > 60_000 ? text.slice(0, 60_000) : text;
  return adapter.summarize(input, options);
}