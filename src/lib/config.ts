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

// ---------------------------------------------------------------------------
// Caching — in-memory (default) or Redis TTL cache behind the server cache
// layer. TTLs and limits are env-overridable so they can be tuned post-launch
// without a code change (AGENTS.md Rules 8 & 14 pattern). Cached values are
// read-only surfaces; enforcement reads and write side effects always hit the
// database. Redis is CACHE-ONLY and owner-approved — pg-boss and the rate
// limiter stay Postgres-backed.
// ---------------------------------------------------------------------------

/** Master switch: set CACHE_ENABLED=false to disable caching entirely. */
export const CACHE_ENABLED = process.env.CACHE_ENABLED !== "false";

/** Cache backend: "memory" (single-node default) or "redis". */
export const CACHE_MODE: "memory" | "redis" =
  process.env.CACHE_MODE === "redis" ? "redis" : "memory";

/** Redis connection string (server-only). Only read when CACHE_MODE=redis. */
export const CACHE_REDIS_URL = process.env.CACHE_REDIS_URL ?? "";

/** Memory-backend size cap; evicts least-recently-used above this. */
export const CACHE_MAX_ENTRIES = Number(
  process.env.CACHE_MAX_ENTRIES ?? 10_000
);

/** TTL for the per-user plan/usage entitlement snapshot. */
export const CACHE_ENTITLEMENT_TTL_MS = Number(
  process.env.CACHE_ENTITLEMENT_TTL_MS ?? 30_000
);

/** TTL for the per-user documents-list SSR read. */
export const CACHE_DOCLIST_TTL_MS = Number(
  process.env.CACHE_DOCLIST_TTL_MS ?? 15_000
);

/** TTL for the per-document export read (pages + blocks + assets). */
export const CACHE_DOCUMENT_TTL_MS = Number(
  process.env.CACHE_DOCUMENT_TTL_MS ?? 60_000
);

/** TTL for S3/R2 presigned download URLs (well under the 15-min expiry). */
export const CACHE_SIGNED_URL_TTL_MS = Number(
  process.env.CACHE_SIGNED_URL_TTL_MS ?? 60_000
);

/** Log cache hit/miss stats every N cached operations (non-production only). */
export const CACHE_STATS_LOG_EVERY = Number(
  process.env.CACHE_STATS_LOG_EVERY ?? 1_000
);

// ---------------------------------------------------------------------------
// Rate limiting — AI endpoint throttling for Gemini/DeepSeek/Claude.
// All values are env-overridable so they can be tuned post-launch without a
// code change (AGENTS.md Rules 8 & 14). Backed by the Postgres
// RateLimitCounter table; no second data store.
// ---------------------------------------------------------------------------

/** Maximum summarize (sync DeepSeek) calls per user per window. */
export const RATE_LIMIT_SUMMARIZE_MAX =
  Number(process.env.RATE_LIMIT_SUMMARIZE_MAX ?? 10);
export const RATE_LIMIT_SUMMARIZE_WINDOW_MS =
  Number(process.env.RATE_LIMIT_SUMMARIZE_WINDOW_MS ?? 60 * 1000);

/** Maximum transcription pages enqueued per user per window. Covers the
 *  transcribe route and the per-page retry route; aligned with MAX_BATCH_SIZE
 *  so one batch burst stays within the window budget. */
export const RATE_LIMIT_TRANSCRIBE_MAX =
  Number(process.env.RATE_LIMIT_TRANSCRIBE_MAX ?? 40);
export const RATE_LIMIT_TRANSCRIBE_WINDOW_MS =
  Number(process.env.RATE_LIMIT_TRANSCRIBE_WINDOW_MS ?? 60 * 1000);

/** Global cap on provider calls (all users combined) per window, used as a
 *  safety valve inside the worker so bursts cannot saturate the AI API. */
export const RATE_LIMIT_PROVIDER_MAX =
  Number(process.env.RATE_LIMIT_PROVIDER_MAX ?? 50);
export const RATE_LIMIT_PROVIDER_WINDOW_MS =
  Number(process.env.RATE_LIMIT_PROVIDER_WINDOW_MS ?? 60 * 1000);

/** Opportunistic cleanup: delete counter rows older than this many windows
 *  during a check. Keeps the table bounded without a recurring job. */
export const RATE_LIMIT_EXPIRY_WINDOWS =
  Number(process.env.RATE_LIMIT_EXPIRY_WINDOWS ?? 24);

/** pg-boss worker concurrency caps for the transcription queue. */
export const TRANSCRIBE_WORKER_CONCURRENCY = Number(
  process.env.TRANSCRIBE_WORKER_CONCURRENCY ?? 4
);
export const TRANSCRIBE_WORKER_BATCH_SIZE = Number(
  process.env.TRANSCRIBE_WORKER_BATCH_SIZE ?? 1
);

// ---------------------------------------------------------------------------
// AI adapters — env-overridable tuning for the model integrations.
// Provider secrets (DEEPSEEK_API_KEY, GEMINI_API_KEY, ANTHROPIC_API_KEY) are
// intentionally NOT here; they are read only inside their adapter file under
// src/server/ai/, per AGENTS.md Rule 5.
// ---------------------------------------------------------------------------

export const AI_PROVIDER = process.env.AI_PROVIDER ?? "claude";

// DeepSeek (OpenAI-compatible API)
export const DEEPSEEK_BASE_URL =
  process.env.DEEPSEEK_BASE_URL ?? "https://api.deepseek.com";
export const DEEPSEEK_MODEL = process.env.DEEPSEEK_MODEL ?? "deepseek-chat";
export const DEEPSEEK_REASONER_MODEL =
  process.env.DEEPSEEK_REASONER_MODEL ?? "deepseek-reasoner";

// Gemini (Google GenAI REST API) — values ready for a future gemini-adapter
export const GEMINI_BASE_URL =
  process.env.GEMINI_BASE_URL ??
  "https://generativelanguage.googleapis.com/v1beta";
export const GEMINI_MODEL = process.env.GEMINI_MODEL ?? "gemini-3.6-flash";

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

export function addBillingPeriod(cycle: BillingCycle, from: Date): Date {
  const result = new Date(from);
  if (cycle === "YEARLY") {
    result.setFullYear(result.getFullYear() + 1);
  } else {
    result.setMonth(result.getMonth() + 1);
  }
  return result;
}

export function formatPrice(amountInSmallestUnit: number): string {
  if (amountInSmallestUnit <= 0) return "Free";
  const naira = amountInSmallestUnit / 100;
  return `₦${naira.toLocaleString("en-NG", { maximumFractionDigits: 0 })}`;
}
