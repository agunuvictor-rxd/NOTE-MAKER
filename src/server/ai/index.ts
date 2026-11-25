import { ClaudeAdapter } from "./claude-adapter";
import { DeepSeekAdapter } from "./deepseek-adapter";
import { GeminiAdapter } from "./gemini-adapter";
import { PipelineAdapter } from "./pipeline-adapter";
import { AI_PROVIDER } from "@/lib/config";
import type { AIAdapter } from "./types";

export function getActiveAdapter(): AIAdapter {
  switch (AI_PROVIDER) {
    case "claude":
      return new ClaudeAdapter();
    case "deepseek":
      return new DeepSeekAdapter();
    case "gemini":
      return new GeminiAdapter();
    case "pipeline":
      return new PipelineAdapter();
    default:
      return new ClaudeAdapter();
  }
}

export type { AIAdapter, TranscriptionResult, TranscriptionBlock, TranscriptionRegion } from "./types";
