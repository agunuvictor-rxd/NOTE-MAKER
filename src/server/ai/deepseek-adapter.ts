import OpenAI from "openai";
import type {
  AIAdapter,
  TranscriptionResult,
  TranscriptionBlock,
  TranscriptionRegion,
} from "./types";
import type { TranscriptionSettings } from "@/lib/transcription-settings";
import { DEEPSEEK_BASE_URL, DEEPSEEK_MODEL, CONFIDENCE_THRESHOLD } from "@/lib/config";

const MODEL_VERSION = DEEPSEEK_MODEL;

const SUMMARY_PROMPT = `You are a study-assistant AI. You will be given the typed-out transcription of handwritten study notes (or book notes).

Your job is to produce a clear, well-organized summary that helps the reader review and understand the material:
- Follow the flow of the original notes, but condense: keep definitions, formulas, key facts, examples, and conclusions; drop repetition and filler.
- Use short headings and simple bullets (one "-" per item) where structure helps.
- Do not invent facts that are not in the notes.
- Keep language neutral and faithful to the source.
- Return ONLY the summary text, no preamble.`;

/**
 * DeepSeek adapter — text-only model used for two purposes:
 *   1. Standalone text chat via chat()
 *   2. Pipeline structuring via structureText(): takes raw OCR text
 *      (from Gemini) and structures it into blocks + regions JSON
 */

function createDeepSeekClient(): OpenAI {
  const apiKey = process.env.DEEPSEEK_API_KEY;
  if (!apiKey) {
    throw new Error("DEEPSEEK_API_KEY is not configured");
  }
  return new OpenAI({
    apiKey,
    baseURL: DEEPSEEK_BASE_URL,
  });
}

export type DeepSeekMessage = {
  role: "system" | "user" | "assistant";
  content: string;
};

const STRUCTURE_PROMPT = `You are a document structuring assistant. You will receive raw transcribed text from a handwritten note image.

Your job is to structure this text into a JSON object with:
- "blocks": array of { "order": number, "type": "HEADING"|"PARAGRAPH"|"LIST_ITEM", "content": "string", "confidence": 0.0-1.0 }
- "regions": array of { "positionX": number, "positionY": number, "width": number, "height": number, "confidence": 0.0-1.0 } for any diagrams, tables, or non-text areas mentioned or implied

Rules:
- Order blocks top-to-bottom as they appear in the text
- Use HEADING for titles, headers, section names, or emphasized standalone lines
- Use LIST_ITEM for bullet points, numbered lists, or dash-prefixed items
- Use PARAGRAPH for everything else (normal body text, explanations, descriptions)
- Confidence should reflect how certain you are about the transcription accuracy (0.9+ for clear text, lower for ambiguous or messy handwriting indicators)
- Regions should capture any non-text visual elements with their approximate bounding box positions as percentages (0-100) of the image dimensions. If no non-text regions are detected, return an empty array.
- Preserve the original text content exactly — do not paraphrase, correct spelling, or add/remove words
- Return ONLY valid JSON, no other text, no markdown fences`;

export class DeepSeekAdapter implements AIAdapter {
  private client: OpenAI | null = null;

  private getClient(): OpenAI {
    if (!this.client) {
      this.client = createDeepSeekClient();
    }
    return this.client;
  }

  async transcribeImage(
    _imageBuffer: Buffer,
    _settings?: TranscriptionSettings
  ): Promise<TranscriptionResult> {
    throw new Error(
      "DeepSeek provides no vision-capable model (deepseek-chat and " +
        "deepseek-reasoner are text-only), so it cannot transcribe note images. " +
        "Use AI_PROVIDER=pipeline for the two-stage Gemini+DeepSeek pipeline."
    );
  }

  /**
   * Takes raw OCR text (from Gemini) and structures it into blocks + regions.
   * Used by PipelineAdapter as the second stage.
   */
  async structureText(
    rawText: string,
    settings?: TranscriptionSettings,
    model?: string
  ): Promise<TranscriptionResult> {
    const layoutInstruction =
      settings?.layoutPreservation === "plain-text"
        ? "Layout: collapse the text into a continuous flow of paragraphs, ignoring line breaks, columns, and relative positioning."
        : "Layout: preserve line breaks and group related lines into logical blocks.";

    const completion = await this.getClient().chat.completions.create({
      model: model ?? DEEPSEEK_MODEL,
      messages: [
        { role: "system", content: STRUCTURE_PROMPT },
        {
          role: "user",
          content: `${layoutInstruction}\n\nStructure the following transcribed text into blocks and regions:\n\n${rawText}`,
        },
      ],
      response_format: { type: "json_object" },
    });

    const text = completion.choices[0]?.message?.content;
    if (!text) {
      throw new Error("Empty response from DeepSeek structuring");
    }

    return this.parseStructureResponse(text);
  }

  /**
   * Text completion wired to the DeepSeek endpoint via the OpenAI SDK.
   * Model defaults to deepseek-chat (config); pass deepseek-reasoner when
   * reasoning traces are wanted.
   */
  async chat(
    messages: DeepSeekMessage[],
    options?: { model?: string }
  ): Promise<string> {
    const completion = await this.getClient().chat.completions.create({
      model: options?.model ?? DEEPSEEK_MODEL,
      messages,
    });
    const text = completion.choices[0]?.message?.content;
    if (!text) {
      throw new Error("Empty response from DeepSeek");
    }
    return text;
  }

  /**
   * Summarizes transcribed notes into concise study-review form.
   * Text only (no vision needed) — the notes have already been structured.
   */
  async summarize(
    notesText: string,
    options?: { instructions?: string; language?: string }
  ): Promise<string> {
    const languageInstruction = options?.language
      ? `Write the summary in ${options.language}.`
      : "If the notes are not in English, write the summary in the same language as the notes.";

    const userContent = options?.instructions
      ? `Follow this extra instruction: ${options.instructions}\n\n---\n\nSummary of the following notes:\n\n${notesText}`
      : `Summary of the following notes:\n\n${notesText}`;

    const completion = await this.getClient().chat.completions.create({
      model: DEEPSEEK_MODEL,
      messages: [
        { role: "system", content: SUMMARY_PROMPT },
        { role: "user", content: userContent },
      ],
      max_tokens: 2048,
    });

    const text = completion.choices[0]?.message?.content;
    if (!text || text.trim().length === 0) {
      throw new Error("Empty response from DeepSeek summarization");
    }
    return text.trim();
  }

  private parseStructureResponse(text: string): TranscriptionResult {
    try {
      const cleaned = text
        .replace(/```json\n?/g, "")
        .replace(/```\n?/g, "")
        .trim();
      const parsed = JSON.parse(cleaned);

      const blocks: TranscriptionBlock[] = (parsed.blocks ?? []).map(
        (b: Record<string, unknown>, i: number) => ({
          order: typeof b.order === "number" ? b.order : i + 1,
          type: this.normalizeBlockType(b.type),
          content: String(b.content ?? ""),
          confidence: this.normalizeConfidence(b.confidence),
          modelVersion: MODEL_VERSION,
        })
      );

      const regions: TranscriptionRegion[] = (parsed.regions ?? []).map(
        (r: Record<string, unknown>) => ({
          positionX: Number(r.positionX ?? 0),
          positionY: Number(r.positionY ?? 0),
          width: Number(r.width ?? 0),
          height: Number(r.height ?? 0),
          confidence: this.normalizeConfidence(r.confidence),
        })
      );

      return { blocks, regions };
    } catch {
      throw new Error("Failed to parse DeepSeek structuring response as valid JSON");
    }
  }

  private normalizeBlockType(
    type: unknown
  ): "HEADING" | "PARAGRAPH" | "LIST_ITEM" {
    const t = String(type).toUpperCase();
    if (t === "HEADING" || t === "LIST_ITEM") return t;
    return "PARAGRAPH";
  }

  private normalizeConfidence(value: unknown): number {
    if (typeof value !== "number") return 0.5;
    if (value < 0) return 0;
    if (value > 1) return 1;
    return value;
  }
}