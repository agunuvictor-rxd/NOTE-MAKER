---
name: upload-validation-pipeline
description: Use for any task touching file upload handling — single image upload, batch upload, upload validation, or storage writes. Triggers on tasks touching src/server/storage/, upload routes, upload components, or image processing before AI transcription.
---

# Upload Validation Pipeline

Runs every uploaded file through the same fixed order of checks before it reaches storage or the AI pipeline. Laws come from `uploads-and-storage.md`, `security.md`, and PRD Section 6 step 1.

## Steps

1. Check the file extension against the accepted list: JPG, JPEG, PNG, HEIC, WEBP. Reject anything else immediately, before any other check (`uploads-and-storage.md`, Accepted input; PRD FR 3).
2. Check file size against the 15 MB per-image limit, and batch size against the 20-image limit. Enforce both server-side even if the client already checked (`uploads-and-storage.md`, Accepted input; PRD FR 4).
3. Validate the file's actual content using magic-byte/type checking, not the extension or declared MIME type alone. A file failing this check is rejected and never written to storage, even temporarily (`uploads-and-storage.md`, Validation; `security.md`, Uploads).
4. Only after content validation passes, resize/compress the image server-side to a size appropriate for the AI vision model's input limits (`uploads-and-storage.md`, Processing pipeline; `ai-pipeline.md` capability constraints).
5. Write the compressed file to S3-compatible object storage using a signed URL. Never route the file through the Next.js server as a proxy, and never store the binary in Postgres (`uploads-and-storage.md`, Storage boundary; AGENTS.md Section 2).
6. Create the corresponding `Upload` and `Page` records in Postgres with the storage key, not the file content (`database-schema.md`, `Upload` model).
7. For batch uploads, track per-page upload completion so an interrupted connection can resume. Only pages not yet fully uploaded are re-sent; completed pages are never re-uploaded (`uploads-and-storage.md`, Processing pipeline: resumable batch upload; PRD FR 8).
8. If a page fails validation or upload entirely, scope the failure to that page only. The rest of the batch continues (`uploads-and-storage.md`, Failure handling; PRD FR 13).
9. Do not implement retry logic for a failed page inside this pipeline beyond flagging it as failed — the retry cap (3 per page per 24 hours) is enforced at the API layer per `upload-validation-pipeline` callers, not duplicated here (AGENTS.md Rule 3).

## Code skeleton

```typescript
// src/server/storage/upload-pipeline.ts
import { fileTypeFromBuffer } from "file-type";
import sharp from "sharp";
import { getSignedUploadUrl, putObject } from "./client";

const ACCEPTED_EXTENSIONS = ["jpg", "jpeg", "png", "heic", "webp"];
const MAX_FILE_SIZE_BYTES = 15 * 1024 * 1024;
const MAX_BATCH_SIZE = 20;

export class UploadRejectedError extends Error {}

export async function validateAndStoreImage(
  filename: string,
  buffer: Buffer
): Promise<{ storageKey: string }> {
  // 1. Extension check
  const ext = filename.split(".").pop()?.toLowerCase();
  if (!ext || !ACCEPTED_EXTENSIONS.includes(ext)) {
    throw new UploadRejectedError("Unsupported file format");
  }

  // 2. Size check
  if (buffer.byteLength > MAX_FILE_SIZE_BYTES) {
    throw new UploadRejectedError("File exceeds 15MB limit");
  }

  // 3. Content validation — magic bytes, not extension
  const detected = await fileTypeFromBuffer(buffer);
  const acceptedMimes = ["image/jpeg", "image/png", "image/heic", "image/webp"];
  if (!detected || !acceptedMimes.includes(detected.mime)) {
    throw new UploadRejectedError("File content does not match an accepted image type");
  }

  // 4. Compression — only after validation passes
  const compressed = await sharp(buffer).resize({ width: 2000, withoutEnlargement: true }).toBuffer();

  // 5. Store via signed URL, not through this server as a proxy for the client's original upload
  const storageKey = `pages/${crypto.randomUUID()}.${ext}`;
  await putObject(storageKey, compressed);

  return { storageKey };
}

export function assertBatchSizeAllowed(count: number) {
  if (count > MAX_BATCH_SIZE) {
    throw new UploadRejectedError(`Batch exceeds ${MAX_BATCH_SIZE} page limit`);
  }
}
```

## Traps

- Checking the file extension and calling it "validated" without checking magic bytes.
- Compressing the image before content validation, which processes a potentially disguised file before rejecting it.
- Proxying the raw upload through the Next.js server instead of using a signed URL.
- Storing image binary content in a Postgres column.
- Failing an entire batch because one page's file was invalid.
- Re-uploading pages that already completed successfully when resuming an interrupted batch.
- Re-implementing the manual retry cap inside this pipeline instead of leaving it at the API layer.

## Verify before done

- [ ] Extension, size, and batch-limit checks run before content validation, and content validation runs before compression.
- [ ] A file with a mismatched extension-vs-content (e.g. renamed non-image) is rejected and never reaches storage.
- [ ] No binary image content is written to Postgres.
- [ ] Uploads use signed URLs, not a server proxy.
- [ ] An interrupted batch resumes without re-uploading already-completed pages.
- [ ] One invalid or failed page in a batch does not block or fail the rest of the batch.
- [ ] Tests written: a renamed non-image file is rejected at content validation; an oversized file is rejected before any storage write; a batch with one bad page still stores the other valid pages.