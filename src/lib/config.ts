export const SITE_NAME = "NoteScan";
export const SITE_DESCRIPTION = "Upload handwritten notes, get typed documents.";

export const ACCEPTED_IMAGE_TYPES = ["jpg", "jpeg", "png", "heic", "webp"] as const;
export const MAX_FILE_SIZE_BYTES = 15 * 1024 * 1024;
export const MAX_BATCH_SIZE = 20;

export const MAX_AVATAR_SIZE_BYTES = 5 * 1024 * 1024;
export const AVATAR_SIZE = 256;

export const CONFIDENCE_THRESHOLD = parseFloat(
  process.env.CONFIDENCE_THRESHOLD ?? "0.75"
);

export const SYNC_TIMEOUT_MS = 20_000;

export const MANUAL_RETRY_MAX = 3;
export const MANUAL_RETRY_WINDOW_MS = 24 * 60 * 60 * 1000;

export const AUTO_RETRY_MAX = 3;

export const VERIFICATION_CODE_TTL_MS = 60 * 60 * 1000;

export const UNLIMITED_TIER_SOFT_CAP = 1000;

export const IMAGE_RETENTION_DAYS = 30;

export const PLANS = {
  FREE: {
    name: "Free",
    monthlyPrice: 0,
    yearlyPrice: 0,
    currency: "NGN",
    pagesPerMonth: 20,
    docxExport: false,
  },
  PLUS: {
    name: "Plus",
    monthlyPrice: 950000,
    yearlyPrice: 8000000,
    currency: "NGN",
    pagesPerMonth: 150,
    docxExport: true,
  },
  UNLIMITED: {
    name: "Unlimited",
    monthlyPrice: 1750000,
    yearlyPrice: 15000000,
    currency: "NGN",
    pagesPerMonth: 1000,
    docxExport: true,
  },
} as const;

export type PlanTier = keyof typeof PLANS;

export type BillingCycle = "MONTHLY" | "YEARLY";

export function getPlanConfig(tier: PlanTier) {
  return PLANS[tier];
}

export function getPagesLimit(tier: PlanTier): number {
  return PLANS[tier].pagesPerMonth;
}

export function canExportDocx(tier: PlanTier): boolean {
  return PLANS[tier].docxExport;
}

export function getPlanPrice(
  tier: PlanTier,
  cycle: BillingCycle
): number {
  return cycle === "YEARLY" ? PLANS[tier].yearlyPrice : PLANS[tier].monthlyPrice;
}

export function formatPrice(amountInSmallestUnit: number): string {
  if (amountInSmallestUnit <= 0) return "Free";
  const naira = amountInSmallestUnit / 100;
  return `₦${naira.toLocaleString("en-NG", { maximumFractionDigits: 0 })}`;
}
