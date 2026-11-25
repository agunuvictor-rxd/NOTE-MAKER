import { GeminiAdapter } from "./gemini-adapter";
import { DeepSeekAdapter } from "./deepseek-adapter";
import type { AIAdapter, TranscriptionResult } from "./types";
import type { TranscriptionSettings } from "@/lib/transcription-settings";
import {
  GEMINI_MODEL,
  DEEPSEEK_MODEL,
  DEEPSEEK_REASONER_MODEL,
} from "@/lib/config";

/**
 * Two-stage pipeline adapter:
 *   1. Gemini (vision) reads the image → extracts raw text
 *   2. DeepSeek (text) structures the raw text → blocks + regions JSON
 *
 * This combines Gemini's strong multimodal OCR with DeepSeek's
 * structured text processing.
 */
export class PipelineAdapter implements AIAdapter {
  private gemini: GeminiAdapter;
  private deepseek: DeepSeekAdapter;

  constructor() {
    this.gemini = new GeminiAdapter();
    this.deepseek = new DeepSeekAdapter();
  }

  async transcribeImage(
    imageBuffer: Buffer,
    settings?: TranscriptionSettings
  ): Promise<TranscriptionResult> {
    const model = settings?.modelTier === "heavy" ? DEEPSEEK_REASONER_MODEL : undefined;

    // 1. Gemini does OCR — extract raw text with the requested language/layout/translation/PII options
    const rawText = await this.gemini.extractRawText(imageBuffer, settings);

    // 2. DeepSeek structures the text into blocks + regions
    const result = await this.deepseek.structureText(rawText, settings, model);

    const pipelineVersion = `pipeline:${GEMINI_MODEL}+${model ?? DEEPSEEK_MODEL}`;
    result.blocks.forEach((b) => {
      b.modelVersion = pipelineVersion;
    });

    return result;
  }
}
