---
trigger: glob
---

# AI Pipeline Rules

This project's transcription pipeline (PRD Section 6) supports exactly two AI providers: **Anthropic Claude** and **DeepSeek**. The pipeline is structured with a shared adapter interface so that adding or swapping between these two providers does not require rewriting jobs, threshold logic, or UI code. No third provider may be added without an explicit instruction to do so. If this file conflicts with a rule elsewhere that names only "Claude" (e.g. an older PRD or AGENTS.md reference), treat that reference as "the configured AI provider" and follow this file's two-provider model.

Violating a **MUST** below means the task failed, even if transcription output looks correct today.

## Provider abstraction

- **MUST**: All AI provider calls go through a single adapter interface in `src/server/ai/`, exposing one contract regardless of which of the two supported providers (Anthropic Claude or DeepSeek) is active: image(s) in, structured output out — transcribed blocks (heading/paragraph/list item), a normalized confidence score per block (0–1 scale), and non-text region coordinates with their own normalized confidence score.
- **MUST**: No file outside `src/server/ai/` contains provider-specific logic (response shape parsing, provider-specific field names, provider-specific error codes). If the pipeline, the job queue, or any route handler needs to branch on which provider is active, that is a violation — the adapter must normalize the difference away before it leaves `src/server/ai/`.
- **MUST**: Swapping between the two supported providers (Claude ↔ DeepSeek) means updating the adapter configuration or implementation. It never requires touching `src/server/jobs/transcribe-page.ts`, the confidence-threshold logic, or any UI code. Adding a third provider requires explicit authorization and a update to this file.

## Capability verification

- **MUST**: Before a provider/model is used for transcription, confirm it actually supports image input and can return the structured output the adapter contract requires. Do not assume a model is vision-capable because a sibling model in the same family is. If a configured model cannot do true image-input transcription, the task fails — it is not acceptable to silently fall back to describing the image in words or guessing content.
- **MUST**: Both supported providers — Anthropic Claude and DeepSeek — must be confirmed to have vision-capable models before being wired into the pipeline. Do not assume feature parity between Claude and DeepSeek vision capabilities without checking each provider's documentation.

## Credentials

- **MUST**: Each provider's API key (Anthropic and DeepSeek) is read only inside its own adapter file in `src/server/ai/` and is never sent to, embedded in, or reachable from the client bundle — no exceptions for "just testing."
- **MUST**: No request or response payload from any AI provider is ever logged in a way that includes the API key, authorization header, or full raw credential. Log request metadata (provider name, model name, page ID, latency, token/cost usage) — never the credential itself.

## Confidence and thresholds

- **MUST**: Each adapter normalizes its provider's native confidence signal (whatever scale or format Claude or DeepSeek returns) into the shared 0–1 confidence scale before returning it. The shared `low_confidence` threshold (0.75, configurable per Section 6) is applied once, centrally, against normalized values — never against a raw, provider-specific number.
- **MUST**: If a provider does not natively return a confidence score for a block or region, the adapter must derive or default to a value in a documented, consistent way (e.g., a conservative default that triggers review) — never silently treat "no confidence data" as "high confidence."

## Bounding boxes and fallback

- **MUST**: The low-confidence bounding-box fallback (Section 6, step 7 — embed the full page image and flag for review when detection confidence is below threshold) applies identically regardless of whether Claude or DeepSeek is the active provider. An adapter that doesn't support region detection at all must report zero regions, which the pipeline then treats the same as "all regions below threshold" — full-page fallback, not a crash or a skipped step.

## Model version tracking

- **MUST**: Every `TextBlock.modelVersion` value records both the provider and the specific model identifier (e.g. `claude-<model-name>-<version>` or `deepseek-<model-name>-<version>`), never just a bare version number that doesn't indicate which provider produced it. Without this, accuracy issues can never be traced back to a specific provider/model combination.

## Retries

- **MUST**: The automated transient-failure retry cap (max 3, exponential backoff) is enforced once, in shared pipeline code, applied uniformly regardless of whether Claude or DeepSeek is active. An adapter must not implement its own separate retry loop that bypasses or duplicates this cap.
- **MUST**: This automated retry cap remains fully separate from the user-initiated manual retry cap (3 per page per 24 hours, AGENTS.md Rule 3/4). Neither cap is provider-specific, and neither extends the other.

## Failover between providers

- **MUST**: Automatic, silent failover from one provider to the other (e.g., DeepSeek is called because Claude errored, or vice versa) is not implemented unless it is an explicit, environment-level configuration decision, documented as such.
- **MUST**: If configured failover between Claude and DeepSeek is enabled, every failover event is logged with which provider was originally attempted, which provider actually served the request, and why. A user or reviewer must be able to tell, after the fact, that a given page's transcription came from a different provider than the default.
- **MUST**: Failover, if enabled, never silently changes which provider is billed or reported in cost tracking. The actual serving provider is what gets recorded, not the originally configured one.

## Cost and rate limits

- **MUST**: Token/request usage per provider is tracked per call (provider, model, approximate cost) so that a cost comparison between Claude and DeepSeek is possible without relying on a single vendor's dashboard. This supports the cost-spike risk mitigation already required in `security.md` and `money-and-billing.md`.
- **MUST**: Rate limiting on AI-triggering endpoints (per `security.md`) applies regardless of which provider is configured — it protects against cost spikes at the application layer, not per-vendor.

## Prompting and output contract

- **MUST**: The structured-output instruction (what blocks to return, how to mark headings vs. paragraphs, how to report regions and confidence) is defined once, in a shared prompt/schema definition, and adapted per provider only in how it's transmitted (e.g., Claude-specific or DeepSeek-specific tool-calling/structured-output syntax) — not rewritten independently per provider in a way that could drift and produce inconsistent block structures between Claude and DeepSeek.
- **MUST**: If a provider's response doesn't parse into the expected structured contract, the adapter throws a clear, typed error for the pipeline to handle (triggering the standard retry/failure path) — it never guesses at malformed output or silently returns partial/empty blocks as if they were a successful transcription.