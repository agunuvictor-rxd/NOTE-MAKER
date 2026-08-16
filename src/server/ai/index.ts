import { ClaudeAdapter } from "./claude-adapter";
import type { AIAdapter } from "./types";

export function getActiveAdapter(): AIAdapter {
  const provider = process.env.AI_PROVIDER ?? "claude";

  switch (provider) {
    case "claude":
      return new ClaudeAdapter();
    default:
      return new ClaudeAdapter();
  }
}

export type { AIAdapter, TranscriptionResult, TranscriptionBlock, TranscriptionRegion } from "./types";
