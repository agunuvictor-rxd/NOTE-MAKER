import { GoogleGenAI } from "@google/genai";
import type {
  AIAdapter,
  TranscriptionResult,
  TranscriptionBlock,
  TranscriptionRegion,
} from "./types";
import type { TranscriptionSettings } from "@/lib/transcription-settings";
import { GEMINI_MODEL, SYNC_TIMEOUT_MS } from "@/lib/config";

const MODEL_VERSION = GEMINI_MODEL;

function detectMediaType(buffer: Buffer): string {
  if (buffer[0] === 0xff && buffer[1] === 0xd8) return "image/jpeg";
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47
  )
    return "image/png";
  if (
    buffer[0] === 0x52 &&
    buffer[1] === 0x49 &&
    buffer[2] === 0x46 &&
    buffer[3] === 0x46
  )
    return "image/webp";
  return "image/jpeg";
}

function buildLanguageInstruction(settings?: TranscriptionSettings): string {
  if (!settings) return "";
  const parts: string[] = [];
  if (settings.autoDetectLanguage) {
    parts.push("Detect the language of the text automatically.");
  } else {
    const langs = [settings.primaryLanguage, settings.secondaryLanguage]
      .filter(Boolean);
    if (langs.length > 0) {
      parts.push(
        `Transcribe the text in the following language(s): ${langs.join(", ")}.`
      );
    }
  }
  if (settings.translateEnabled && settings.targetLanguage) {
    parts.push(
      `Also translate the transcribed text into: ${settings.targetLanguage}.`
    );
  }
  return parts.join(" ");
}

function buildLayoutInstruction(settings?: TranscriptionSettings): string {
  if (!settings) return "";
  if (settings.layoutPreservation === "plain-text") {
    return "Collapse the layout into a continuous flow of paragraphs, ignoring line breaks, columns, and relative positioning.";
  }
  return "Preserve the original layout: retain line breaks, columns, and relative positioning as much as possible.";
}

function buildExtractionInstruction(settings?: TranscriptionSettings): string {
  if (!settings) return "";
  const filter = settings.extractionFilter;
  switch (filter) {
    case "dates":
      return "Extract ONLY dates and time references from the text. Ignore all other content.";
    case "emails":
      return "Extract ONLY email addresses from the text. Ignore all other content.";
    case "phones":
      return "Extract ONLY phone numbers from the text. Ignore all other content.";
    case "amounts":
      return "Extract ONLY monetary values and amounts from the text. Ignore all other content.";
    case "urls":
      return "Extract ONLY URLs and web links from the text. Ignore all other content.";
    case "custom":
      return settings.customExtractionPrompt
        ? `Extraction instruction: ${settings.customExtractionPrompt}`
        : "";
    default:
      return "";
  }
}

function buildErrorCorrectionInstruction(settings?: TranscriptionSettings): string {
  if (!settings || !settings.aiErrorCorrection) return "";
  return "Correct common OCR misreads (e.g., confusing 'O' with '0', 'l' with '1', 'rn' with 'm') while preserving the intended meaning. Do not invent content that isn't in the image.";
}

function buildPiiRedactionInstruction(settings?: TranscriptionSettings): string {
  if (!settings || !settings.piiRedaction) return "";
  return "Redact (replace with [REDACTED]) any personally identifiable information such as names, phone numbers, credit card numbers, national ID numbers, etc.";
}

/**
 * Gemini adapter — uses Gemini's vision model to read handwritten note images.
 * Used in two modes:
 *   1. Standalone: transcribeImage() does OCR + structuring in one call
 *   2. Pipeline OCR: extractRawText() returns plain text only, to be
 *      structured by a separate text model (e.g. DeepSeek)
 */
export class GeminiAdapter implements AIAdapter {
  private client: GoogleGenAI | null = null;

  private getClient(): GoogleGenAI {
    if (!this.client) {
      const apiKey = process.env.GEMINI_API_KEY;
      if (!apiKey) {
        throw new Error("GEMINI_API_KEY is not configured");
      }
      this.client = new GoogleGenAI({ apiKey });
    }
    return this.client;
  }

  /**
   * Extracts raw text from a handwritten note image.
   * Returns plain text only — no JSON structuring.
   * Used by PipelineAdapter to feed DeepSeek for structured output.
   */
  async extractRawText(
    imageBuffer: Buffer,
    settings?: TranscriptionSettings
  ): Promise<string> {
    const mediaType = detectMediaType(imageBuffer);
    const base64 = imageBuffer.toString("base64");

    const language = buildLanguageInstruction(settings);
    const layout = buildLayoutInstruction(settings);
    const extraction = buildExtractionInstruction(settings);
    const correction = buildErrorCorrectionInstruction(settings);
    const pii = buildPiiRedactionInstruction(settings);

    const instructions = [language, layout, extraction, correction, pii]
      .filter(Boolean);

    const promptParts = [
      "Transcribe all text from this handwritten note image. Return only the raw transcribed text, preserving the original layout with line breaks. Do not add any formatting, labels, or commentary — just the text as it appears on the page.",
    ];

    if (instructions.length > 0) {
      promptParts.push(`Additional instructions:\n${instructions.join("\n")}`);
    }

    const response = await Promise.race([
      this.getClient().models.generateContent({
        model: GEMINI_MODEL,
        contents: [
          {
            role: "user",
            parts: [
              {
                inlineData: { mimeType: mediaType, data: base64 },
              },
              {
                text: promptParts.join("\n\n"),
              },
            ],
          },
        ],
      }),
      new Promise<never>((_, reject) =>
        setTimeout(
          () => reject(new Error("Gemini OCR request timed out")),
          SYNC_TIMEOUT_MS
        )
      ),
    ]);

    const text = response.text;
    if (!text) {
      throw new Error("Gemini returned empty OCR response");
    }
    return text;
  }

  async transcribeImage(
    imageBuffer: Buffer,
    settings?: TranscriptionSettings
  ): Promise<TranscriptionResult> {
    const mediaType = detectMediaType(imageBuffer);
    const base64 = imageBuffer.toString("base64");

    const language = buildLanguageInstruction(settings);
    const layout = buildLayoutInstruction(settings);
    const extraction = buildExtractionInstruction(settings);
    const correction = buildErrorCorrectionInstruction(settings);
    const pii = buildPiiRedactionInstruction(settings);

    const instructions = [language, layout, extraction, correction, pii]
      .filter(Boolean);

    const promptParts = [
      `Transcribe this note image. Return a JSON object with:
- "blocks": array of { "order": number, "type": "HEADING"|"PARAGRAPH"|"LIST_ITEM", "content": "text", "confidence": 0.0-1.0 }
- "regions": array of { "positionX": number, "positionY": number, "width": number, "height": number, "confidence": 0.0-1.0 } for diagrams, tables, or non-text areas

Order blocks top-to-bottom as they appear. Use HEADING for titles/headers, LIST_ITEM for bullet points/numbered lists, PARAGRAPH for everything else. Confidence should reflect how certain you are about the transcription accuracy. Regions should capture any non-text visual elements with their approximate bounding box positions as percentages (0-100) of the image dimensions.

Return ONLY valid JSON, no other text.`,
    ];

    if (instructions.length > 0) {
      promptParts.push(`Additional instructions:\n${instructions.join("\n")}`);
    }

    const response = await Promise.race([
      this.getClient().models.generateContent({
        model: GEMINI_MODEL,
        contents: [
          {
            role: "user",
            parts: [
              {
                inlineData: { mimeType: mediaType, data: base64 },
              },
              {
                text: promptParts.join("\n\n"),
              },
            ],
          },
        ],
        config: {
          responseMimeType: "application/json",
        },
      }),
      new Promise<never>((_, reject) =>
        setTimeout(
          () => reject(new Error("Gemini API request timed out")),
          SYNC_TIMEOUT_MS
        )
      ),
    ]);

    const text = response.text;
    if (!text) {
      throw new Error("Empty response from Gemini");
    }

    return this.parseResponse(text);
  }

  private parseResponse(text: string): TranscriptionResult {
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
      throw new Error("Failed to parse Gemini response as valid JSON");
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
