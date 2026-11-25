import type { TranscriptionSettings } from "@/lib/transcription-settings";

export interface TranscriptionBlock {
  order: number;
  type: "HEADING" | "PARAGRAPH" | "LIST_ITEM";
  content: string;
  confidence: number;
  modelVersion: string;
}

export interface TranscriptionRegion {
  positionX: number;
  positionY: number;
  width: number;
  height: number;
  confidence: number;
}

export interface TranscriptionResult {
  blocks: TranscriptionBlock[];
  regions: TranscriptionRegion[];
}

export interface AIAdapter {
  transcribeImage(
    imageBuffer: Buffer,
    settings?: TranscriptionSettings
  ): Promise<TranscriptionResult>;
}
