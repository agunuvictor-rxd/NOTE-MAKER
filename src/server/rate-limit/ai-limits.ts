import {
  RATE_LIMIT_SUMMARIZE_MAX,
  RATE_LIMIT_SUMMARIZE_WINDOW_MS,
  RATE_LIMIT_TRANSCRIBE_MAX,
  RATE_LIMIT_TRANSCRIBE_WINDOW_MS,
  RATE_LIMIT_PROVIDER_MAX,
  RATE_LIMIT_PROVIDER_WINDOW_MS,
  RATE_LIMIT_EXPIRY_WINDOWS,
  AI_PROVIDER,
} from "@/lib/config";
import { consumeWindow, RateLimitError } from "./index";

const SCOPE_SUMMARIZE = "summarize";
const SCOPE_TRANSCRIBE = "transcribe";
const GLOBAL_KEY = "global";

function providerScope(provider: string): string {
  return `provider:${provider}`;
}

/**
 * Providers exercised by the active adapter configuration. The pipeline
 * consumes both Gemini (OCR) and DeepSeek (structuring) tokens per page, so
 * each provider gets its own global budget.
 */
export function getActiveProviderScopes(): string[] {
  switch (AI_PROVIDER) {
    case "pipeline":
      return [providerScope("gemini"), providerScope("deepseek")];
    case "gemini":
      return [providerScope("gemini")];
    case "deepseek":
      return [providerScope("deepseek")];
    case "claude":
    default:
      return [providerScope("claude")];
  }
}

function throwIfDenied(
  result: Awaited<ReturnType<typeof consumeWindow>>,
  action: string
): void {
  if (result.allowed) return;
  const retryAfterSec = Math.ceil((result.retryAfterMs ?? 1000) / 1000);
  throw new RateLimitError(
    `Rate limit exceeded for ${action}. Try again in ${retryAfterSec}s.`,
    result.retryAfterMs ?? 1000,
    result.limit
  );
}

/**
 * Per-user throttle for the synchronous summarize path (one DeepSeek call per
 * request). Throws RateLimitError (→ HTTP 429) when over the window budget.
 */
export async function assertSummarizeAllowed(userId: string): Promise<void> {
  const result = await consumeWindow(
    SCOPE_SUMMARIZE,
    userId,
    RATE_LIMIT_SUMMARIZE_MAX,
    RATE_LIMIT_SUMMARIZE_WINDOW_MS,
    { expiryWindows: RATE_LIMIT_EXPIRY_WINDOWS }
  );
  throwIfDenied(result, "summarization");
}

/**
 * Per-user throttle for transcription work (enqueues + manual retries share
 * one budget, keyed by user). `pages` charges one token per page so one batch
 * burst cannot exceed the window. Throws RateLimitError (→ HTTP 429).
 */
export async function assertTranscribeAllowed(
  userId: string,
  pages: number
): Promise<void> {
  const result = await consumeWindow(
    SCOPE_TRANSCRIBE,
    userId,
    RATE_LIMIT_TRANSCRIBE_MAX,
    RATE_LIMIT_TRANSCRIBE_WINDOW_MS,
    { weight: pages, expiryWindows: RATE_LIMIT_EXPIRY_WINDOWS }
  );
  throwIfDenied(result, "transcription");
}

/**
 * Global cross-user safety valve applied inside the worker before a provider
 * call. Throws RateLimitError (a transient failure) when the combined budget
 * is exhausted so pg-boss retries the job with backoff rather than failing
 * the page permanently.
 */
export async function consumeProviderTokens(): Promise<void> {
  for (const scope of getActiveProviderScopes()) {
    const result = await consumeWindow(
      scope,
      GLOBAL_KEY,
      RATE_LIMIT_PROVIDER_MAX,
      RATE_LIMIT_PROVIDER_WINDOW_MS,
      { expiryWindows: RATE_LIMIT_EXPIRY_WINDOWS }
    );
    throwIfDenied(result, `${scope} provider`);
  }
}

/**
 * DeepSeek is always the summarization provider regardless of AI_PROVIDER, so
 * it gets its own explicit global budget alongside the per-user limit.
 */
export async function consumeSummarizeProviderToken(): Promise<void> {
  const result = await consumeWindow(
    providerScope("deepseek"),
    GLOBAL_KEY,
    RATE_LIMIT_PROVIDER_MAX,
    RATE_LIMIT_PROVIDER_WINDOW_MS,
    { expiryWindows: RATE_LIMIT_EXPIRY_WINDOWS }
  );
  throwIfDenied(result, "deepseek provider");
}