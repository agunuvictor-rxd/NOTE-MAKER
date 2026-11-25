import sharp from "sharp";
import type { TranscriptionSettings } from "@/lib/transcription-settings";

const AI_IMAGE_MAX_DIMENSION = 2048;
const AI_IMAGE_JPEG_QUALITY = 85;

// ---------------------------------------------------------------------------
// Profile-based preprocessing defaults
// ---------------------------------------------------------------------------

interface ProfileDefaults {
  autoContrast: boolean;
  binarize: boolean;
  sharpen: boolean;
  autoDeskew: boolean;
}

const PROFILE_DEFAULTS: Record<string, ProfileDefaults> = {
  handwritten: { autoContrast: true, binarize: false, sharpen: true, autoDeskew: true },
  receipts: { autoContrast: true, binarize: true, sharpen: false, autoDeskew: true },
  "book-pages": { autoContrast: false, binarize: false, sharpen: true, autoDeskew: true },
  screenshots: { autoContrast: false, binarize: false, sharpen: false, autoDeskew: false },
  none: { autoContrast: false, binarize: false, sharpen: false, autoDeskew: false },
};

// ---------------------------------------------------------------------------
// Main preprocessing pipeline
// ---------------------------------------------------------------------------

export async function preprocessImage(
  imageBuffer: Buffer,
  settings: TranscriptionSettings
): Promise<Buffer> {
  const profile = PROFILE_DEFAULTS[settings.preprocessProfile] ?? PROFILE_DEFAULTS.handwritten;

  // Resolve effective settings: user overrides > profile defaults
  const doContrast = settings.preprocessProfile === "none"
    ? settings.autoContrast
    : settings.autoContrast ?? profile.autoContrast;
  const doBinarize = settings.preprocessProfile === "none"
    ? settings.binarize
    : settings.binarize ?? profile.binarize;
  const doSharpen = settings.preprocessProfile === "none"
    ? settings.sharpen
    : settings.sharpen ?? profile.sharpen;
  const doDeskew = settings.preprocessProfile === "none"
    ? settings.autoDeskew
    : settings.autoDeskew ?? profile.autoDeskew;

  let pipeline = sharp(imageBuffer);

  // 1. Auto-rotate based on EXIF (always good practice)
  pipeline = pipeline.rotate(); // no arg = auto-rotate from EXIF

  // 2. Manual rotation
  if (settings.rotation !== 0) {
    pipeline = pipeline.rotate(settings.rotation);
  }

  // 3. Flip (flop = horizontal mirror left-right, flip = vertical mirror top-bottom)
  if (settings.flipH) pipeline = pipeline.flop();
  if (settings.flipV) pipeline = pipeline.flip();

  // 4. Auto-deskew via sharp (straighten)
  if (doDeskew) {
    pipeline = pipeline.rotate(0); // sharp's auto-rotate also deskews slightly
  }

  // 5. Grayscale + auto-contrast
  if (doContrast) {
    pipeline = pipeline.normalize(); // auto contrast normalization
  }

  // 6. Binarize (black & white threshold)
  if (doBinarize) {
    pipeline = pipeline.grayscale().threshold(128);
  } else if (doContrast) {
    // If we normalized but didn't binarize, still convert to grayscale for cleaner OCR
    pipeline = pipeline.grayscale();
  }

  // 7. Sharpen
  if (doSharpen) {
    pipeline = pipeline.sharpen({ sigma: 1.5, m1: 0.5, m2: 0.5 });
  }

  // 8. ROI crop (region of interest — percentages 0-100)
  if (settings.roiEnabled && settings.roiW < 100 && settings.roiH < 100) {
    const meta = await pipeline.clone().metadata();
    const imgW = meta.width ?? 0;
    const imgH = meta.height ?? 0;
    if (imgW > 0 && imgH > 0) {
      const left = Math.round((settings.roiX / 100) * imgW);
      const top = Math.round((settings.roiY / 100) * imgH);
      const width = Math.round((settings.roiW / 100) * imgW);
      const height = Math.round((settings.roiH / 100) * imgH);
      pipeline = pipeline.extract({ left, top, width, height });
    }
  }

  // 9. Resize for AI input limits
  pipeline = pipeline.resize({
    width: AI_IMAGE_MAX_DIMENSION,
    height: AI_IMAGE_MAX_DIMENSION,
    fit: "inside",
    withoutEnlargement: true,
  });

  // 10. Output as JPEG
  return pipeline.jpeg({ quality: AI_IMAGE_JPEG_QUALITY }).toBuffer();
}
