import type { AIAdapter, TranscriptionResult, TranscriptionBlock, TranscriptionRegion } from "./types";
import type { TranscriptionSettings } from "@/lib/transcription-settings";
import { SYNC_TIMEOUT_MS } from "@/lib/config";

const MODEL_VERSION = "claude-sonnet-4-6";

export class ClaudeAdapter implements AIAdapter {
  private apiKey = process.env.ANTHROPIC_API_KEY;

  async transcribeImage(
    imageBuffer: Buffer,
    _settings?: TranscriptionSettings
  ): Promise<TranscriptionResult> {
    if (!this.apiKey) {
      throw new Error("ANTHROPIC_API_KEY is not configured");
    }

    const base64 = imageBuffer.toString("base64");
    const mediaType = this.detectMediaType(imageBuffer);

    const response = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": this.apiKey,
        "anthropic-version": "2023-06-01",
      },
      signal: AbortSignal.timeout(SYNC_TIMEOUT_MS),
      body: JSON.stringify({
        model: "claude-sonnet-4-20250514",
        max_tokens: 4096,
        messages: [
          {
            role: "user",
            content: [
              {
                type: "image",
                source: {
                  type: "base64",
                  media_type: mediaType,
                  data: base64,
                },
              },
              {
                type: "text",
                text: `Transcribe this handwritten note image. Return a JSON object with:
- "blocks": array of { "order": number, "type": "HEADING"|"PARAGRAPH"|"LIST_ITEM", "content": "text", "confidence": 0.0-1.0 }
- "regions": array of { "positionX": number, "positionY": number, "width": number, "height": number, "confidence": 0.0-1.0 } for diagrams, tables, or non-text areas

Order blocks top-to-bottom as they appear. Use HEADING for titles/headers, LIST_ITEM for bullet points/numbered lists, PARAGRAPH for everything else. Confidence should reflect how certain you are about the transcription accuracy. Regions should capture any non-text visual elements with their approximate bounding box positions as percentages (0-100) of the image dimensions.

Return ONLY valid JSON, no other text.`,
              },
            ],
          },
        ],
      }),
    });

    if (!response.ok) {
      const error = await response.text();
      throw new Error(`Claude API error: ${response.status} - ${error}`);
    }

    const data = await response.json();
    const text = data.content?.[0]?.text;
    if (!text) {
      throw new Error("Empty response from Claude");
    }

    return this.parseResponse(text);
  }

  private parseResponse(text: string): TranscriptionResult {
    try {
      const cleaned = text.replace(/```json\n?/g, "").replace(/```\n?/g, "").trim();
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
      throw new Error("Failed to parse Claude response as valid JSON");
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

  private detectMediaType(buffer: Buffer): string {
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
}
