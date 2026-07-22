---
trigger: glob
---

# Database Schema Rules

`prisma/schema.prisma` is the single source of truth for the data model. This file states the invariants that schema must always satisfy — it does not restate the schema itself. If this file and `schema.prisma` ever disagree, treat that as a bug to be flagged, not resolved silently.

Violating a **MUST** below means the task failed, even if `prisma generate` succeeds and the feature works.

## Locked models

- **MUST**: The core models (`User`, `Document`, `Upload`, `Page`, `TextBlock`, `PageAsset`) and their enums are not renamed, merged, flattened, or removed without an explicit instruction to do so. Adding new models or fields to support a task is fine; deleting or restructuring existing ones is not.
- **MUST**: The `User` model's payment identifier field is `flutterwaveCustomerId` (or the closest equivalent Flutterwave-issued identifier), not `stripeCustomerId`. This is the one confirmed, authorized deviation from the PRD's literal schema text.

## Referential integrity

- **MUST**: Every parent-child relation where the PRD specifies cascade delete (`Document → Page`, `Page → TextBlock`, `Page → PageAsset`, `User → Document`, `Document → Upload`) is implemented with `onDelete: Cascade`. Deleting a `User` must never leave orphaned rows in any child table.
- **MUST**: If a relation is intentionally *not* cascading (e.g., a future audit-log style table that should survive user deletion), that must be a deliberate, documented decision — not an accidental omission.

## Constraints

- **MUST**: `Page.order` is unique per `documentId` (`@@unique([documentId, order])`). `TextBlock.order` is unique per `pageId` (`@@unique([pageId, order])`). These prevent silently scrambled document order and must not be dropped for convenience.
- **MUST**: `TextBlock.modelVersion` is a required field, populated on every write, recording which AI model/version produced that transcription.

## Money and plan fields

- **MUST**: Any field storing a monetary amount is an integer representing the smallest currency unit (e.g., kobo, cents). Never `Float` or `Decimal` used as a float. See `money-and-billing.md`.
- **MUST**: `User.plan`, `User.pagesUsedThisPeriod`, and `User.billingPeriodStart` exist and are the only fields business logic reads to determine a user's tier/limits. Do not compute plan status by inference from other tables.

## Migrations

- **MUST**: Every schema change ships with a corresponding Prisma migration file, generated via the standard migration workflow. Hand-editing the database outside of a migration is not allowed.
- **MUST**: Never edit a migration file that has already been applied in any shared environment. If a mistake was made, write a new migration to correct it.
- **MUST**: A pull request that changes `schema.prisma` without an accompanying migration file fails review, regardless of whether the feature works locally.

## Storage boundary

- **MUST**: No binary file content (images, exports) is ever stored in a Postgres column. Only object storage keys/URLs and metadata are stored. See `uploads-and-storage.md`.