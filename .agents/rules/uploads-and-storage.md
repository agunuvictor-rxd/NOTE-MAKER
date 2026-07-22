---
trigger: always_on
---

# Uploads and Storage Rules

Violating a **MUST** below means the task failed, even if a file "successfully" ends up stored somewhere.

## Accepted input

- **MUST**: Only JPG, JPEG, PNG, HEIC, and WEBP are accepted. Any other format is rejected with a clear client-facing error before upload begins, not after a wasted round trip to the server.
- **MUST**: Max file size per image is 15 MB, enforced client-side before upload starts and re-validated server-side (never trust the client-side check alone).
- **MUST**: Max batch size is 20 images per upload, enforced server-side regardless of what the client sends.

## Validation

- **MUST**: Uploaded files are validated by actual file content (magic-byte/type checking), not by file extension or declared MIME type alone, before being written to object storage. An attacker renaming a non-image file to `.jpg` must not pass validation.
- **MUST**: A file failing content validation is rejected with a clear error and is never written to object storage, even temporarily.

## Storage boundary

- **MUST**: Original images and cropped diagram/table assets are stored only in S3-compatible object storage. Postgres never stores binary file content — only storage keys, URLs, and metadata.
- **MUST**: All client upload and download operations use short-lived signed URLs. Large files are never routed through the Next.js server as a proxy.

## Processing pipeline

- **MUST**: Every image is resized/compressed server-side to a size appropriate for the AI vision model's input limits before it is sent to the transcription API. An uncompressed original is never sent directly to the AI API.
- **MUST**: A batch upload supports resuming after an interrupted connection, scoped specifically to: pages that finished uploading before the disconnect are not re-uploaded. This does not require byte-range chunking of a single in-progress file — that level of resumability is out of scope for MVP.

## Retention and deletion

- **MUST**: Original images are deleted from object storage 30 days after processing completes, per the PRD's retention policy (Section 12). This deletion is automated and scheduled, not a manual or best-effort process.
- **MUST**: Deleting a user's account cascades to delete all associated `Page`, `Upload`, and `PageAsset` records and their corresponding object storage files. An orphaned file left in storage after account deletion is a failure, even if the database rows were cleaned up correctly. See `database-schema.md` for the cascade rule and `security.md` for the access-control rule that depends on it.

## Failure handling

- **MUST**: If a page fails processing entirely (corrupt or unreadable image), the failure is scoped to that page only. The rest of the batch continues processing and is not blocked or discarded.
- **MUST**: User-initiated retries for a failed page are capped at 3 per page per 24 hours, per AGENTS.md Rule 3. After the cap, the page must be removed and re-uploaded, not retried again.