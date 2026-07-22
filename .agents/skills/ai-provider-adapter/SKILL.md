---
name: ai-provider-adapter
description: Use when adding, updating, or swapping an AI transcription provider (Claude, DeepSeek, or any future vision-capable model). Triggers on tasks touching src/server/ai/, transcription calls, vision model integration, provider adapters, confidence normalization, or bounding-box region detection.
---

# AI Provider Adapter

Builds one adapter per AI provider so the rest of the app never knows or cares which provider is active. Laws come from `ai-pipeline.md` and PRD Section 6 (AI Processing Pipeline).

## Steps

1. Confirm the target model is vision-capable before writing any adapter code. Check the provider's docs for image-input support. Do not assume a model supports vision because a sibling model in the same family does (`ai-pipeline.md`, Capability verification).
2. Create one file per provider in `src/server/ai/` (e.g. `claude-adapter.ts`, `deepseek-adapter.ts`). Each file implements the same shared interface — never branch on provider name outside this folder (`ai-pipeline.md`, Provider abstraction).
3. Read the provider's API key only inside that provider's adapter file, from environment variables. Never pass it, log it, or expose it outside `src/server/ai/` (`ai-pipeline.md`, Credentials; AGENTS.md Rule 5).
4. Send the image with a structured prompt instructing the model to return: transcribed blocks (heading, paragraph, list item), a confidence signal per block, and non-text region coordinates with their own confidence signal (PRD Section 6, step 4).
5. Parse the provider's raw response into the shared adapter contract: `{ blocks: Block[], regions: Region[] }`. If parsing fails or the shape doesn't match, throw a typed error — never guess at malformed output or return partial/empty blocks as if transcription succeeded (`ai-pipeline.md`, Prompting and output contract).
6. Normalize confidence into a shared 0–1 scale inside the adapter, regardless of the provider's native scale (stars, percent, raw logits). If a provider returns no confidence value for a block or region, apply a documented conservative default that triggers review — never treat missing data as high confidence (`ai-pipeline.md`, Confidence and thresholds).
7. Tag every block with `modelVersion` in the form `<provider>-<model-name>-<version>` (e.g. `claude-sonnet-4-6`, `deepseek-<model>-<version>`) before returning it (`ai-pipeline.md`, Model version tracking; PRD Section 6, step 8).
8. Do not implement retry logic inside the adapter. Automated transient-failure retries (max 3, exponential backoff) live once in shared pipeline code, applied uniformly across providers (`ai-pipeline.md`, Retries).
9. Do not implement silent failover to another provider inside the adapter. Failover, if enabled, is an explicit environment-level configuration decision made outside the adapter, and every failover event must be logged with which provider actually served the request (`ai-pipeline.md`, Failover between providers).
10. Track per-call usage (provider, model, approximate cost) for every request, to support cost monitoring across providers (`ai-pipeline.md`, Cost and rate limits).

## Code skeleton

```typescript
// src/server/ai/types.ts
export interface TranscriptionBlock {
  order: number;
  type: "HEADING" | "PARAGRAPH" | "LIST_ITEM";
  content: string;
  confidence: number;       // normalized 0-1
  modelVersion: string;     // "<provider>-<model>-<version>"
}

export interface TranscriptionRegion {
  positionX: number;
  positionY: number;
  width: number;
  height: number;
  confidence: number;       // normalized 0-1
}

export interface TranscriptionResult {
  blocks: TranscriptionBlock[];
  regions: TranscriptionRegion[];
}

export interface AIAdapter {
  transcribeImage(imageBuffer: Buffer): Promise<TranscriptionResult>;
}

// src/server/ai/claude-adapter.ts
import type { AIAdapter, TranscriptionResult } from "./types";

const CLAUDE_MODEL_VERSION = "claude-<model-name>-<version>";

export class ClaudeAdapter implements AIAdapter {
  private apiKey = process.env.ANTHROPIC_API_KEY; // never exported, never logged

  async transcribeImage(imageBuffer: Buffer): Promise<TranscriptionResult> {
    const raw = await this.callClaude(imageBuffer);
    return this.normalize(raw);
  }

  private async callClaude(imageBuffer: Buffer) {
    // structured prompt call — image in, structured text out
  }

  private normalize(raw: unknown): TranscriptionResult {
    // map Claude's native response + confidence scale into the shared contract
    // tag every block with CLAUDE_MODEL_VERSION
    // if raw doesn't match expected shape, throw a typed error
  }
}

// src/server/ai/deepseek-adapter.ts
import type { AIAdapter, TranscriptionResult } from "./types";

export class DeepSeekAdapter implements AIAdapter {
  private apiKey = process.env.DEEPSEEK_API_KEY;

  async transcribeImage(imageBuffer: Buffer): Promise<TranscriptionResult> {
    // same contract, DeepSeek-specific parsing and confidence normalization
    throw new Error("not implemented");
  }
}

// src/server/ai/index.ts
// The rest of the app imports only from here, never a specific adapter file.
import { ClaudeAdapter } from "./claude-adapter";
import { DeepSeekAdapter } from "./deepseek-adapter";
import type { AIAdapter } from "./types";

export function getActiveAdapter(): AIAdapter {
  const provider = process.env.AI_PROVIDER; // "claude" | "deepseek"
  if (provider === "deepseek") return new DeepSeekAdapter();
  return new ClaudeAdapter();
}
```

## Traps

- Writing `if (provider === "claude")` anywhere outside `src/server/ai/`. That logic belongs only inside `getActiveAdapter()`.
- Assuming a new DeepSeek model variant supports vision input without checking.
- Comparing raw, un-normalized confidence values against the shared 0.75 threshold — normalization must happen inside the adapter, before the value leaves it.
- Logging the full request/response payload, which can contain the API key in headers.
- Adding a second, separate retry loop inside the adapter that duplicates the shared automated-retry cap.
- Silently falling back to a different provider on error without a logged, configured failover decision.

## Verify before done

- [ ] No provider-specific branching exists outside `src/server/ai/`.
- [ ] API key for the new/changed provider is read only inside its own adapter file.
- [ ] Confidence values returned by the adapter are always in the 0–1 range, regardless of provider.
- [ ] `modelVersion` includes both provider and model identifier on every returned block.
- [ ] A malformed provider response throws a typed error instead of returning guessed content.
- [ ] Zero regions from a provider that doesn't support region detection is treated as "all regions below threshold," not a crash.
- [ ] Tests written: adapter returns correctly-shaped output for a valid response; adapter throws on a malformed response; confidence normalization produces values in 0–1 for both a high-confidence and a missing-confidence input.