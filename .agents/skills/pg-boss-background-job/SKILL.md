---
name: pg-boss-background-job
description: Use when creating a new asynchronous job or modifying an existing one — transcription jobs, export generation jobs, image purge jobs, or payment retry/dunning jobs. Triggers on tasks touching src/server/jobs/, pg-boss, background processing, or job queue work.
---

# pg-boss Background Job

Defines and registers a background job on the locked pg-boss queue, consistent with the Postgres/Prisma stack. Laws come from AGENTS.md Section 2 and 4, and PRD Section 6 (steps 2, 9, 10) and Section 7.

## Steps

1. Confirm the job belongs in the background queue and not inline in a route handler: batch page processing, single-image processing that exceeded the 20-second sync timeout, document export generation, the 30-day image purge, or payment dunning retries (AGENTS.md Section 2, 7; PRD Section 12).
2. Create the job definition in `src/server/jobs/`, one file per job type (e.g. `transcribe-page.ts`, `export-document.ts`) (AGENTS.md Section 4 folder layout).
3. Define the job payload as a typed object containing only the IDs needed to look up state — never pass large binary content (images) through the job payload itself; jobs read from object storage using the stored key (`uploads-and-storage.md`, Storage boundary).
4. On job start, do not assume the entity is still in a valid state — read its current status from Postgres first.
5. Register the worker with pg-boss, and on completion or failure, persist the resulting status onto the linked entity in Postgres (`Page.status`, `Document.status`, etc.) so the frontend can poll or subscribe for it (AGENTS.md Section 2, "Job status is persisted in PostgreSQL").
6. Apply the correct retry cap for the job type: automated transient-failure retries (exponential backoff, max 3) for AI calls (AGENTS.md Section 7; `ai-pipeline.md`, Retries). This is separate from and does not extend the user-initiated manual retry cap (3 per page per 24 hours) enforced at the API layer, not inside the job itself (AGENTS.md Rule 3, 4).
7. If a page in a batch fails after exhausting retries, mark only that page `FAILED`. Do not fail or block the rest of the batch (PRD FR 13; `uploads-and-storage.md`, Failure handling).
8. For jobs that touch money (dunning retries), never update `User.plan` directly from job logic alone — reconcile against Flutterwave's verify-transaction endpoint first, per `money-and-billing.md` and the `flutterwave-billing-integration` skill.
9. For the image purge job, delete only object storage files and `Page.imageKey` references older than 30 days; never delete `TextBlock` transcription data (`uploads-and-storage.md`, Retention and deletion; PRD Section 12).
10. Handle every error explicitly inside the worker function. Do not let an unhandled rejection silently fail the job (`coding-standards.md`, Error handling).

## Code skeleton

```typescript
// src/server/jobs/transcribe-page.ts
import PgBoss from "pg-boss";
import { prisma } from "@/server/db";
import { getActiveAdapter } from "@/server/ai";
import { getImageBuffer } from "@/server/storage";
import { checkDocumentCompletion } from "./batch-coordinator";

export const JOB_NAME = "transcribe-page";

export interface TranscribePagePayload {
  pageId: string;
  documentId: string; // needed for batch completion check
}

export async function registerTranscribePageWorker(boss: PgBoss) {
  await boss.work<TranscribePagePayload>(JOB_NAME, async (job) => {
    const { pageId, documentId } = job.data;

    const page = await prisma.page.findUniqueOrThrow({ where: { id: pageId } });
    if (page.status === "COMPLETED") return; // already done, do not reprocess

    try {
      const imageBuffer = await getImageBuffer(page.imageKey);
      const adapter = getActiveAdapter();
      const result = await adapter.transcribeImage(imageBuffer);

      await prisma.$transaction([
        prisma.textBlock.createMany({ data: result.blocks.map((b) => ({ ...b, pageId })) }),
        prisma.page.update({ where: { id: pageId }, data: { status: "COMPLETED" } }),
      ]);

      // Check if all pages in the document are now complete
      await checkDocumentCompletion(documentId);
    } catch (err) {
      // automated retry cap (max 3, exponential backoff) is configured on the job send options,
      // not re-implemented here
      await prisma.page.update({ where: { id: pageId }, data: { status: "FAILED" } });
      throw err; // rethrow so pg-boss records the failure and can retry per its config
    }
  });
}

// enqueue example, called from the route/service that dispatches the batch
export async function enqueueTranscribePage(boss: PgBoss, pageId: string, documentId: string) {
  await boss.send(JOB_NAME, { pageId, documentId }, { retryLimit: 3, retryBackoff: true });
}

// src/server/jobs/batch-coordinator.ts
import { prisma } from "@/server/db";

export async function checkDocumentCompletion(documentId: string): Promise<void> {
  const document = await prisma.document.findUniqueOrThrow({
    where: { id: documentId },
    include: { pages: { select: { status: true } } },
  });

  const allPagesProcessed = document.pages.every(
    (page) => page.status === "COMPLETED" || page.status === "FAILED"
  );

  if (!allPagesProcessed) return; // still waiting for some pages

  const anyPageCompleted = document.pages.some((page) => page.status === "COMPLETED");
  const newStatus = anyPageCompleted ? "COMPLETED" : "FAILED";

  await prisma.document.update({
    where: { id: documentId },
    data: { status: newStatus },
  });

  // Optional: send notification to user (email, push, etc.)
  // await notifyUserDocumentReady(document.userId, documentId, newStatus);
}

// src/server/jobs/export-document.ts
import PgBoss from "pg-boss";
import { prisma } from "@/server/db";
import { generateDocx, generatePdf } from "@/server/export";

export const EXPORT_JOB_NAME = "export-document";

export interface ExportDocumentPayload {
  documentId: string;
  format: "DOCX" | "PDF";
}

export async function registerExportDocumentWorker(boss: PgBoss) {
  await boss.work<ExportDocumentPayload>(EXPORT_JOB_NAME, async (job) => {
    const { documentId, format } = job.data;

    const document = await prisma.document.findUniqueOrThrow({
      where: { id: documentId },
      include: { 
        pages: { 
          include: { 
            textBlocks: true,
            assets: true,
          },
          orderBy: { order: "asc" },
        },
        user: { select: { plan: true } },
      },
    });

    // Check if document is ready for export
    if (document.status !== "COMPLETED") {
      throw new Error(`Document ${documentId} is not ready for export (status: ${document.status})`);
    }

    // Check plan restrictions
    if (format === "DOCX" && document.user.plan === "FREE") {
      throw new Error("DOCX export requires a paid plan");
    }

    try {
      const exportBuffer = format === "DOCX" 
        ? await generateDocx(document)
        : await generatePdf(document);

      // Store export file and return signed URL
      // Implementation depends on storage strategy
      return { success: true, documentId, format };
    } catch (err) {
      console.error(`Export failed for document ${documentId}:`, err);
      throw err;
    }
  });
}

export async function enqueueExportDocument(boss: PgBoss, documentId: string, format: "DOCX" | "PDF") {
  await boss.send(EXPORT_JOB_NAME, { documentId, format }, { retryLimit: 2, retryBackoff: true });
}
```

## Traps

- Passing an image buffer directly in the job payload instead of a storage key.
- Letting one failed page in a 20-page batch mark the whole document `FAILED`.
- Re-implementing the manual retry cap inside the job worker — that cap lives at the API layer, not here.
- Updating `User.plan` from inside a dunning job without reconciling against Flutterwave first.
- Deleting `TextBlock` rows in the image-purge job instead of only the original image file/key.
- Swallowing an error instead of rethrowing it, which hides the failure from pg-boss's retry mechanism.

## Verify before done

- [ ] Job payload contains only IDs, no binary content.
- [ ] Job worker reads current entity status before acting.
- [ ] Job status updates are persisted to Postgres on both success and failure.
- [ ] Retry cap matches the job type and does not conflate with the manual retry cap.
- [ ] A single page failure in a batch does not affect sibling pages.
- [ ] Image purge job removes only files/keys older than 30 days, never transcription text.
- [ ] Tests written: worker updates status correctly on success; worker updates status to `FAILED` and rethrows on error; a batch with one failing page leaves other pages unaffected.S