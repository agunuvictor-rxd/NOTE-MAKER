// ---------------------------------------------------------------------------
// Transcription Settings — client-side config that feeds the server pipeline
// ---------------------------------------------------------------------------

export type PreprocessProfile = "handwritten" | "receipts" | "book-pages" | "screenshots" | "none";

export type AIModelTier = "fast" | "standard" | "heavy";

export type LayoutPreservation = "preserve" | "plain-text";

export type ExtractionFilter = "all" | "dates" | "emails" | "phones" | "amounts" | "urls" | "custom";

export interface TranscriptionSettings {
  // ── Image Pre-Processing ──────────────────────────────────────────────
  preprocessProfile: PreprocessProfile;
  autoEnhance: boolean;
  autoContrast: boolean;
  binarize: boolean;
  sharpen: boolean;
  autoDeskew: boolean;
  rotation: 0 | 90 | 180 | 270;
  flipH: boolean;
  flipV: boolean;

  // ── ROI (region of interest) — percentages 0-100 ─────────────────────
  roiEnabled: boolean;
  roiX: number;
  roiY: number;
  roiW: number;
  roiH: number;

  // ── AI & Extraction ──────────────────────────────────────────────────
  modelTier: AIModelTier;
  primaryLanguage: string;
  secondaryLanguage: string;
  autoDetectLanguage: boolean;
  layoutPreservation: LayoutPreservation;
  extractionFilter: ExtractionFilter;
  customExtractionPrompt: string;
  targetLanguage: string;
  translateEnabled: boolean;

  // ── Post-Processing ──────────────────────────────────────────────────
  confidenceThreshold: number;
  aiErrorCorrection: boolean;
  piiRedaction: boolean;
}

export const DEFAULT_TRANSCRIPTION_SETTINGS: TranscriptionSettings = {
  preprocessProfile: "handwritten",
  autoEnhance: true,
  autoContrast: true,
  binarize: false,
  sharpen: true,
  autoDeskew: true,
  rotation: 0,
  flipH: false,
  flipV: false,
  roiEnabled: false,
  roiX: 0,
  roiY: 0,
  roiW: 100,
  roiH: 100,
  modelTier: "standard",
  primaryLanguage: "en",
  secondaryLanguage: "",
  autoDetectLanguage: true,
  layoutPreservation: "preserve",
  extractionFilter: "all",
  customExtractionPrompt: "",
  targetLanguage: "",
  translateEnabled: false,
  confidenceThreshold: 0.75,
  aiErrorCorrection: true,
  piiRedaction: false,
};

export const PREPROCESS_PROFILES: { value: PreprocessProfile; label: string; description: string; icon: string }[] = [
  { value: "handwritten", label: "Handwritten", description: "Optimized for handwritten notes with variable ink", icon: "✏️" },
  { value: "receipts", label: "Receipts", description: "High contrast for thermal paper and printed receipts", icon: "🧾" },
  { value: "book-pages", label: "Book Pages", description: "Flat lighting, deskew for bound documents", icon: "📖" },
  { value: "screenshots", label: "Screenshots", description: "Sharp text, no enhancement needed", icon: "📱" },
  { value: "none", label: "None", description: "No preprocessing — raw image as-is", icon: "Off" },
];

export const AI_MODEL_TIERS: { value: AIModelTier; label: string; description: string }[] = [
  { value: "fast", label: "Fast", description: "Quick OCR for clean, simple text" },
  { value: "standard", label: "Standard", description: "Balanced speed and accuracy" },
  { value: "heavy", label: "Heavy", description: "Best accuracy for poor handwriting" },
];

export const LANGUAGES: { value: string; label: string }[] = [
  { value: "en", label: "English" },
  { value: "es", label: "Spanish" },
  { value: "fr", label: "French" },
  { value: "de", label: "German" },
  { value: "pt", label: "Portuguese" },
  { value: "it", label: "Italian" },
  { value: "nl", label: "Dutch" },
  { value: "ru", label: "Russian" },
  { value: "zh", label: "Chinese" },
  { value: "ja", label: "Japanese" },
  { value: "ko", label: "Korean" },
  { value: "ar", label: "Arabic" },
  { value: "hi", label: "Hindi" },
  { value: "yo", label: "Yoruba" },
  { value: "ha", label: "Hausa" },
  { value: "ig", label: "Igbo" },
];

export const EXTRACTION_FILTERS: { value: ExtractionFilter; label: string; description: string }[] = [
  { value: "all", label: "All Content", description: "Transcribe everything" },
  { value: "dates", label: "Dates Only", description: "Extract dates and time references" },
  { value: "emails", label: "Emails", description: "Extract email addresses" },
  { value: "phones", label: "Phone Numbers", description: "Extract phone numbers" },
  { value: "amounts", label: "Amounts", description: "Extract monetary values" },
  { value: "urls", label: "URLs", description: "Extract web links" },
  { value: "custom", label: "Custom", description: "Write your own extraction prompt" },
];
