# NoteScan — Product Requirement Document
### Revision 2 — Post-Review Corrections Applied

This revision incorporates every correction from the multi-role PRD review (Skeptic / Author / Engineer / Product Lead / Judge). Blocks marked **FIX APPLIED** reflect a direct change resulting from that review. Items still awaiting resolution are marked **BLOCKING** in Section 14.

---

## 1. Product Summary

NoteScan is a web application that converts photos of handwritten student notes into editable digital documents. Students upload single images or batches of images taken during class or study sessions. The app runs each image through an AI vision model to transcribe the handwriting into text, flags any low-confidence sections, and lets the student review and edit the result before exporting. Output is available as a .docx or .pdf file, depending on the student's plan. The product targets high school and college students who take handwritten notes but want a searchable, typed copy they can export and share through their own channels (email, cloud drive), without manually retyping them.

> **FIX APPLIED:** Replaced "searchable, shareable, typed copy" with "searchable, typed copy the student can export and share through their own channels." The original wording implied an in-app sharing feature that Section 3 explicitly rules out as a Non-Goal.

## 2. Problem Statement

Students who prefer handwriting notes, because it aids retention or is faster during fast-paced lectures, end up with content that is hard to search, hard to share, and easy to lose. Based on internal estimation, not measured user research, retyping a single lecture's worth of notes takes roughly 30 to 60 minutes, and most students never do it. General-purpose note apps (for example, tools built around typing, organizing, or live stylus capture) are not designed to bulk-convert a stack of handwritten pages a student has already taken outside the app. Single-page phone OCR tools exist, but do not handle multi-page batches, do not specialize in messy or cursive handwriting, and do not export directly into a document format a student can file alongside typed class notes. The result is a stack of handwritten pages that gets referenced once and then forgotten.

> **FIX APPLIED:** Labeled the 30–60 minute figure as an estimate, not a stated fact. Replaced the unsupported claim that competitors "perform poorly" with a specific, testable statement of the gap NoteScan closes: bulk conversion of an already-existing stack of handwritten pages, which general note apps and single-page OCR tools are not built around.

## 3. Goals and Non-Goals

### Goals
- A student can upload 1 to 20 images and receive processing completion (all pages reaching `completed` or `failed` status) in under 3 minutes for a 20-page batch, measured from submission, not including human review time.
- Transcription accuracy reaches at least 90 percent word-level accuracy on a benchmark set, reported separately for three handwriting difficulty tiers: clean print, average cursive, and messy/fast cursive. A single blended average is not sufficient.
- A student can export a finished document as .docx and/or .pdf depending on their plan, with zero additional tools required for whichever format is available to them.
- A student can correct transcription errors inline before export, and corrections take less time than retyping from scratch.

### Non-Goals
- Real-time transcription during live handwriting (this is a post-capture tool, not a live stylus/tablet app).
- Multi-user collaboration or shared note libraries in v1.
- Support for languages other than English in v1.
- Reconstruction of diagrams, charts, or math notation as native editable objects. These are preserved as embedded images only.
- Mobile native apps in v1. The web app must be mobile-browser usable for photo upload, but no App Store or Play Store submission.

> **FIX APPLIED:** Goal 1 reworded to specify processing time only, excluding human review, to make it testable. Goal 2 now requires accuracy reported per handwriting difficulty tier rather than one pooled number, since a blended average can mask poor performance on exactly the harder handwriting styles described in the personas. Goal 3 reworded to remove the contradiction with Section 9, which gates .docx export behind a paid tier.

## 4. User Personas

**Persona 1 and Persona 3 below are confirmed for MVP design. Persona 2 is provisional, pending resolution of Open Question 1 (Section 14), and must not be treated as a confirmed MVP target until that question is answered.**

### Persona 1: Amara, 19, college sophomore — Confirmed
Takes notes by hand in lectures because typing on a laptop distracts her. Uses her phone to photograph pages after class. Comfortable with apps like Google Drive and Notion. Wants typed notes she can paste into a study guide. Primary use case: batch upload after each lecture, light editing, export to Word for further formatting in her own study doc.

### Persona 2: Daniel, 16, high school junior — PROVISIONAL, pending Open Question 1
Takes notes in a physics class with lots of diagrams and formulas. Not highly technical, uses whatever app is fastest on his phone. Wants a PDF he can email to himself and print for review before a test. Primary use case: single-image upload right after class, minimal editing, export to PDF.

> **FIX APPLIED:** Daniel is a minor. Whether minors may legally use this product at all, and under what consent conditions, is unresolved (see Open Question 1, now marked BLOCKING). This persona cannot be treated as a confirmed MVP design target while that question is open. Do not build account, onboarding, or marketing flows against this persona until it is resolved.

### Persona 3: Priya, 22, grad student — Confirmed
Takes dense, fast handwritten notes in seminars, sometimes 10+ pages a week. Technically comfortable, uses Notion and Overleaf. Wants clean text output she can drop into her own note system, and cares about accuracy more than formatting fidelity. Primary use case: large batch upload weekly, careful review of flagged low-confidence sections, export to Word.

## 5. Functional Requirements

### Upload
1. User can upload a single image via file picker or drag-and-drop.
2. User can upload multiple images in one batch, up to the configured max batch size (20 pages, see Assumptions).
3. Accepted formats: JPG, JPEG, PNG, HEIC, WEBP. Any other format is rejected with a clear error message before upload starts.
4. Max file size per image is 15 MB. Files exceeding this are rejected client-side before upload.
5. In batch mode, user can reorder pages via drag-and-drop before submitting for processing.
6. User can remove an individual image from a batch before submitting.
7. Upload progress is shown per file and for the batch as a whole.
8. Batch uploads support resuming after an interrupted connection; pages already fully uploaded before a disconnect are not re-uploaded.

### Processing
9. A single image is processed synchronously by default, with a visible loading state and a target completion under 15 seconds. If the AI call exceeds the defined timeout budget (see Section 7), the image is automatically downgraded to the background queue rather than failing the request.
10. A batch is processed via a background job queue. User sees a per-page status (queued, processing, done, failed).
11. Each transcribed page is scored for confidence at the paragraph or line level.
12. Any line or paragraph below a defined confidence threshold is visually flagged in the review UI (see AI Processing Pipeline for threshold).
13. If a page fails processing entirely (unreadable image, corrupt file), the user sees a per-page failure state and can retry or remove that page without losing the rest of the batch.
14. User-initiated manual retries are capped at 3 per page per 24 hours. Beyond this, the page must be removed and re-uploaded.
15. Diagrams, tables, and non-text regions are detected and embedded into the output as images rather than transcribed as text.

### Editing
16. User can edit any transcribed text inline in a document editor view before export.
17. Flagged low-confidence sections are visually distinct (e.g. highlighted) until the user dismisses the flag or edits the text.
18. User can view the original image side by side with the transcribed text for a given page during review.
19. Edits are saved automatically as the user types, no manual save button required.

### Export
20. User can export the reviewed document as .docx if their plan includes it.
21. User can export the reviewed document as .pdf.
22. Exported documents preserve page breaks matching the original uploaded pages.
23. Exported documents preserve paragraph structure and detected headings, but not original layout, font, or spacing.
24. Embedded diagram/table images are placed inline in the export at the position they appeared in the source page, or the full page image is used as a fallback (see AI Processing Pipeline).

### Account
25. User must create an account (email/password or OAuth) to use the app. No guest mode.
26. User can view a history of previously processed documents.
27. User can rename, delete, or re-export a previously processed document.
28. User can delete their account, which triggers deletion of all associated images and documents per the retention policy and the cascade behavior defined in Section 8.

> **FIX APPLIED:** Added Requirement 8 (resumable batch uploads) and Requirement 14 (manual retry cap of 3 per page per 24 hours), since the prior version only capped automated transient-failure retries, leaving an open cost/abuse hole on user-triggered retries. Updated Requirement 9 to describe the sync-to-async fallback. Updated Export Requirement 24 to reference the new bounding-box fallback from the AI Processing Pipeline.

## 6. AI Processing Pipeline

1. **Upload intake**: Image file is uploaded from the client to the API, validated for format and size, scanned for basic file-content validity (not just extension checking), then resized/compressed server-side to a maximum dimension and file size appropriate for the vision model's input limits. The processed file is written to S3-compatible object storage. A `Page` record is created in PostgreSQL with status `queued`.
2. **Job dispatch**: For batch uploads, each page is pushed as an individual job onto the background job queue (pg-boss, see Section 7). Single-image uploads run the same pipeline synchronously in the request/response cycle, subject to the timeout-and-fallback behavior defined in Section 7.
3. **Preprocessing**: Before sending to the AI model, the image is checked for basic quality issues (extremely low resolution, all-black or all-white image) and rejected early if unusable, avoiding a wasted API call.
4. **Transcription call**: The image is sent to the Claude vision-capable model via API with a structured prompt instructing it to transcribe handwritten text, preserve paragraph and heading structure where visually evident, and identify (but not transcribe) diagram/table regions with bounding coordinates.
5. **Structured response parsing**: The model returns structured output: transcribed text broken into blocks (paragraph, heading, list item), a confidence indicator per block, and a list of non-text regions with approximate coordinates and a confidence score for each region.
6. **Confidence scoring**: Each text block's confidence is normalized to a 0 to 1 scale. Blocks scoring below 0.75 are marked `low_confidence` in the database and flagged in the UI. This threshold is configurable, not hardcoded, so it can be tuned post-launch.
7. **Non-text region handling**: If a detected region's bounding-box confidence is at or above threshold, coordinates are used to crop the region from the original image, saved as a `PageAsset`, and embedded in the export at the correct position. If bounding-box confidence is below threshold, the full page image is embedded instead of a crop, and the page is flagged for user review, to avoid a wrong or partial crop reaching the exported document.
8. **Persistence**: Parsed blocks, confidence scores, model version, and cropped image assets are written to PostgreSQL, linked to the `Page` record. Page status updates to `completed` or `failed`.
9. **Review handoff**: Once all pages in a document reach `completed` or `failed`, the document status updates to `ready_for_review` and the user is notified (in-app, and optionally email for large batches).
10. **Retry path**: A `failed` page can be manually re-queued by the user, up to the cap defined in Functional Requirement 14, which re-runs steps 3 through 8 for that page only.

> **FIX APPLIED:** Added file-content validation and server-side image compression to step 1. Rewrote step 7 to add an explicit fallback for low-confidence bounding boxes, since the diagram/table embedding feature previously depended entirely on an unverified capability of the vision model. Step 8 now persists model version alongside transcription data.

## 7. Technical Requirements

**Framework and language**
- Full application built on Next.js (App Router) with TypeScript throughout, frontend and API routes.
- Server-side logic uses Next.js API routes / route handlers, no separate backend service in v1.

**Hosting target**
- The application runs on a persistent Node.js server environment (for example, a containerized deployment or a Node server host), not an edge or short-timeout serverless function environment, because synchronous AI vision calls can exceed typical serverless execution limits.
- The synchronous single-image processing path (Functional Requirement 9) has a defined timeout budget of 20 seconds. If the AI call has not returned within that budget, the request is downgraded and the page is pushed onto the background queue instead of failing outright.

**Database and ORM**
- PostgreSQL as the sole relational data store.
- Prisma as the ORM, with schema-driven migrations checked into version control.

**File storage**
- Original images (post-compression) and cropped diagram/table assets are stored in S3-compatible object storage, not in PostgreSQL.
- PostgreSQL stores only metadata and object storage keys/URLs referencing those files.
- Signed URLs are used for client-side upload and download to avoid routing large files through the Next.js server.
- Uploaded files are validated for actual file content (magic-byte/type checking), not just file extension, before being accepted into storage.

**Background job processing**
- Batch page processing runs through pg-boss, a PostgreSQL-backed job queue, to remain consistent with the locked Postgres/Prisma stack rather than introducing a separate queue database.
- Job status is persisted in PostgreSQL so the frontend can poll or subscribe for per-page status updates.

**Authentication**
- Email/password and OAuth (Google) authentication.
- Session management via a standard Next.js-compatible auth library (e.g. NextAuth/Auth.js), backed by the Prisma adapter for session/user storage in PostgreSQL.

**AI integration**
- Transcription calls go to the Anthropic API using a Claude model with vision support.
- API calls are made server-side only, never from the client, to protect API credentials.
- Retry logic with exponential backoff for transient API failures, max 3 automated retries per page before marking `failed`. This is separate from, and does not extend, the user-initiated manual retry cap in Functional Requirement 14.
- Images are resized/compressed server-side to a maximum dimension and file size appropriate for the vision model's input limits before the transcription API call, to reduce cost and latency.

**Payment processing**
- Flutterwave handles subscription billing as the sole payment processor, since MVP scope includes a paid tier.
- Subscription state changes (new subscription, upgrade, downgrade, payment failure, cancellation) are received via webhook and reflected in the `User` model's `plan` and `pagesUsedThisPeriod` fields (see Section 8).
- Failed payments trigger a defined dunning flow: retry billing per the processor's standard retry schedule, then downgrade the account to Free tier if payment cannot be collected after the final retry.

**Document export**
- .docx generation via a server-side library capable of producing valid Word XML from structured block content.
- .pdf generation via a server-side rendering pipeline (e.g. HTML-to-PDF or a PDF generation library), applied to the same structured block content used for .docx, so both formats stay consistent.

**API structure**
- REST-style API routes under `/api/`, grouped by resource: `/api/documents`, `/api/pages`, `/api/uploads`, `/api/export`.
- The `/api/uploads` resource corresponds to the `Upload` model defined in Section 8.
- All endpoints require authentication except health checks.

> **FIX APPLIED:** Added a named hosting target and timeout/fallback budget for the sync path (previously undefined, a real risk on serverless hosts). Named the job queue technology explicitly (pg-boss) instead of "to be finalized at implementation time." Added file-content validation and image compression requirements. Added an entire Payment Processing subsection, since MVP includes paid tiers but previously had zero billing infrastructure defined. Clarified that `/api/uploads` now has a matching data model entity.

## 8. Data Model

Prisma schema, reflecting cascade delete behavior, the `Upload` model, ordering uniqueness constraints, model-version tracking, and subscription/plan fields added during review.

```prisma
model User {
  id                   String     @id @default(cuid())
  email                String     @unique
  passwordHash         String?
  authProvider         String?    // "credentials" | "google"
  plan                 PlanTier   @default(FREE)
  pagesUsedThisPeriod  Int        @default(0)
  billingPeriodStart   DateTime   @default(now())
  flutterwaveCustomerId String?
  createdAt            DateTime   @default(now())
  documents            Document[]
}

enum PlanTier {
  FREE
  PLUS
  UNLIMITED
}

model Document {
  id          String       @id @default(cuid())
  userId      String
  user        User         @relation(fields: [userId], references: [id], onDelete: Cascade)
  title       String
  status      DocStatus    @default(PROCESSING)
  pages       Page[]
  createdAt   DateTime     @default(now())
  updatedAt   DateTime     @updatedAt
}

enum DocStatus {
  PROCESSING
  READY_FOR_REVIEW
  EXPORTED
  FAILED
}

model Upload {
  id            String    @id @default(cuid())
  documentId    String
  document      Document  @relation(fields: [documentId], references: [id], onDelete: Cascade)
  originalName  String
  status        UploadStatus @default(PENDING)
  createdAt     DateTime  @default(now())
}

enum UploadStatus {
  PENDING
  COMPLETE
  FAILED
}

model Page {
  id             String       @id @default(cuid())
  documentId     String
  document       Document     @relation(fields: [documentId], references: [id], onDelete: Cascade)
  order          Int
  imageKey       String       // object storage key for original image
  status         PageStatus   @default(QUEUED)
  blocks         TextBlock[]
  assets         PageAsset[]
  createdAt      DateTime     @default(now())

  @@unique([documentId, order])
}

enum PageStatus {
  QUEUED
  PROCESSING
  COMPLETED
  FAILED
}

model TextBlock {
  id              String     @id @default(cuid())
  pageId          String
  page            Page       @relation(fields: [pageId], references: [id], onDelete: Cascade)
  order           Int
  type            BlockType
  content         String     @db.Text
  confidence      Float
  isLowConfidence Boolean    @default(false)
  editedByUser    Boolean    @default(false)
  modelVersion    String     // records which AI model/version produced this transcription

  @@unique([pageId, order])
}

enum BlockType {
  HEADING
  PARAGRAPH
  LIST_ITEM
}

model PageAsset {
  id           String   @id @default(cuid())
  pageId       String
  page         Page     @relation(fields: [pageId], references: [id], onDelete: Cascade)
  imageKey     String   // object storage key for cropped diagram/table image, or full-page fallback
  isFullPageFallback Boolean @default(false) // true when bounding-box confidence was too low to crop
  positionX    Float
  positionY    Float
  width        Float
  height       Float
  orderInPage  Int
}
```

> **FIX APPLIED:** Added `onDelete: Cascade` on every relevant relation, matching Functional Requirement 28 (account deletion removes all associated data), which the prior schema did not actually support. Added the missing `Upload` model so it matches the `/api/uploads` resource in Section 7. Added `@@unique([documentId, order])` and `@@unique([pageId, order])` to prevent silently scrambled document order. Added `modelVersion` to `TextBlock` for future accuracy debugging. Added `plan`, `pagesUsedThisPeriod`, `billingPeriodStart`, and `flutterwaveCustomerId` to `User` to support the payment processing requirements in Section 7. Added `isFullPageFallback` to `PageAsset` to support the new bounding-box confidence fallback from Section 6.

## 9. Business Model

Model: freemium with page-based limits. *[ILLUSTRATIVE, PENDING VALIDATION: the specific prices and page limits below have not been checked against actual Anthropic API cost per page. Treat this table as a placeholder for planning discussion, not a locked pricing decision, until the unit economics analysis in Open Question 6 is completed.]*

| Tier | Price | Page limit | Features |
|---|---|---|---|
| Free | $0/month | 20 pages/month | Single and batch upload, transcription, editing, PDF export only |
| Plus | $6.99/month* | 150 pages/month | All Free features, plus .docx export, priority processing queue |
| Unlimited | $12.99/month* | 1,000 pages/month soft cap* | All Plus features, plus extended document history retention |

*Prices and limits are illustrative pending unit economics validation. The "Unlimited" tier now carries a 1,000 page/month soft cap rather than a true unlimited count, to prevent a single high-volume user from generating AI processing cost disproportionate to their subscription revenue. Users who reach the soft cap are not blocked, but are flagged for manual review and possible plan renegotiation.*

Overage on the Free tier blocks further uploads until the next billing cycle or upgrade. Overage on Plus prompts an upsell to Unlimited rather than hard blocking.

> **FIX APPLIED:** Marked the pricing table illustrative rather than final, since it was previously presented as a locked decision while Open Questions simultaneously admitted the cost basis was unverified. Replaced the true "unlimited" page count with a 1,000 page/month soft cap plus manual review, since an uncapped tier is a direct cost-exposure risk without real per-page cost data.

## 10. Risks

| Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|
| AI API cost scales directly with usage; a viral spike in free-tier signups could create a cost spike disproportionate to revenue. | Medium | High | Hard page caps on Free tier (already in place). Add a cost-per-page monitoring dashboard and an alerting threshold before cost exceeds a defined percentage of revenue. |
| Handwriting transcription accuracy varies widely by individual handwriting quality; poor accuracy on first attempt could cause early churn. | High | High | Stratified accuracy benchmarking by handwriting difficulty (Section 3, Goal 2). Low-confidence flagging in the UI so users trust the product even when it isn't perfect. |
| Background job queue backlog during peak usage (e.g. end of semester) could delay processing beyond the target SLA. | Medium | Medium | Queue depth monitoring and alerting. Priority queue lane for paid tiers (already planned for Plus). |
| Handwritten class notes may contain personal information about the student or classmates. Storing this data creates a privacy obligation, and third-party AI APIs process the images. | Medium | High | Clear data processing disclosure in Terms of Service. Enforce the 30-day image retention/deletion policy (Section 12) with an automated purge job, not a manual process. |
| Minors (under 18) may be using the product without a resolved legal basis for doing so. | High | High | BLOCKING until Open Question 1 is answered. No further build or marketing work targeting this segment until legal review is complete. |
| Low willingness to pay in the student demographic could make the freemium conversion rate too low to sustain AI processing costs. | Medium | High | Validate pricing via a small paid pilot before wide launch, rather than committing to the illustrative price points in Section 9. |
| Competing free tools (built into note apps, or generic OCR apps) could erode differentiation if this product does not clearly outperform them on handwriting accuracy. | Medium | Medium | Track accuracy benchmarks publicly as a differentiator. Focus marketing on the specific bulk-conversion gap identified in Section 2. |

> **FIX APPLIED:** Restructured this entire section from a flat list of concerns into a Risk / Likelihood / Impact / Mitigation table. Every risk now has an assigned mitigation. Added the minors/legal risk explicitly and marked it BLOCKING, consistent with the change in Section 4 and Section 14.

## 11. Success Metrics

- Word-level transcription accuracy of at least 90 percent on a benchmark set of 100 sample pages, reported per handwriting difficulty tier, measured monthly.
- Median processing time under 10 seconds per page for batch jobs.
- 90th percentile page processing time under 25 seconds during peak load, to catch tail-latency problems the median alone would hide.
- At least 60 percent of new users who upload one document upload a second document within 14 days.
- Free-to-paid conversion rate of at least 4 percent within the first 30 days of account creation.
- Paid-tier 90-day retention rate of at least 60 percent, to confirm conversions translate into sustained revenue rather than one-time upgrades.
- Average edit rate (percentage of transcribed words manually corrected by users) trending downward release over release, as a proxy for improving model accuracy.
- Export completion rate (percentage of processed documents that get exported) of at least 70 percent, as a proxy for whether transcription quality is usable.

> **FIX APPLIED:** Added a 90th-percentile latency metric, since median latency alone hides tail-latency problems that would still produce a bad experience for a meaningful share of users. Added a paid-tier 90-day retention metric, since the prior metrics stopped at day 30 and could not tell whether conversions actually translate into a sustainable subscription business.

## 12. Assumptions

- Max batch size per upload is set to 20 pages. No limit was specified in the original brief; 20 is chosen as a reasonable balance between typical lecture length and processing/cost load. This should be confirmed or adjusted.
- Data retention policy: original images are deleted 30 days after processing completes; transcribed text and exported documents are retained indefinitely until the user deletes them. No retention period was specified originally. 30 days balances user ability to re-review the original image against storage cost and privacy exposure.
- Business model is freemium with page-based tiers as described in Section 9, marked illustrative pending unit economics validation.
- Target users are not tied to a specific school or institution; this is a consumer product, not a B2B/institutional sale in v1.
- English-only support for v1 is treated as fixed per the original confirmed assumptions.
- No native mobile app in v1; mobile use happens through the responsive web app, to keep v1 scope achievable with the locked web stack.
- This document assumes minors may use the product. This is unresolved per Open Question 1 (now marked BLOCKING) and may require revision to Section 4 (Personas), Section 7 (account/consent flow), and Section 9 (Business Model) if answered differently.

> **FIX APPLIED:** Added an explicit assumption entry cross-referencing the unresolved minors question, since it was previously only mentioned in Open Questions despite affecting Personas, account flow, and the business model.

## 13. Phased Roadmap

| Phase | Scope | Explicitly Excluded |
|---|---|---|
| MVP | Single and batch image upload, background job processing (pg-boss), AI transcription with confidence flagging and bounding-box fallback, inline text editing, .docx and .pdf export, account creation/auth, Free and Plus tiers with full payment processing (Flutterwave integration, subscription webhooks, plan tracking, dunning flow). | No collaboration, no diagram reconstruction, no language selection, no institutional accounts, no mobile app. |
| V2 | Improved diagram/table handling (better cropping and placement accuracy), document folders/organization, search across past documents, Unlimited tier (with soft cap), usage analytics dashboard for users. | No real-time/live transcription, no multi-user sharing, no non-English support. |
| V3 | Multi-language OCR support, shared/collaborative note folders, basic math formula rendering (LaTeX-style) instead of best-effort text, institutional/team accounts with admin controls. | No native mobile app (still web-only unless a separate decision is made after V3). |

> **FIX APPLIED:** MVP scope now explicitly includes the full payment processing stack (Flutterwave integration, webhooks, plan tracking, dunning) since a paid tier cannot ship without it. The prior version listed a paid tier in MVP scope with no corresponding technical plan anywhere in the document.

## 14. Open Questions

**Question 1 is listed first and marked BLOCKING because it affects Sections 4, 7, 9, 10, and 12, and must be resolved before further build work on those sections.**

1. **BLOCKING (affects Sections 4, 7, 9, 10, 12):** Should minors (under 18) be permitted to use the product at all, and if so, what parental consent or age-verification flow is required? This needs legal input, not a product assumption.
2. Is 20 pages the right batch limit, or should it scale by tier (e.g. higher limits for paid users even within a single batch)?
3. Should the 30-day image retention window be user-configurable, or fixed platform-wide?
4. Are the proposed price points ($6.99 / $12.99) and the new Unlimited soft cap (1,000 pages) validated against any willingness-to-pay research or real unit economics, or are they still placeholders?
5. Should there be an institutional/B2B offering (e.g. sold to schools) at any point, which would change the account model significantly?
6. What is the actual acceptable cost per page for AI processing, and does the Free-tier limit (20 pages/month) keep the business within a sustainable cost envelope? This requires a unit economics analysis using real Anthropic API pricing.
7. Should exported documents include a watermark or branding on the Free tier as an upsell lever?

> **FIX APPLIED:** Reordered so the minors/legal question leads the section and is explicitly marked BLOCKING, rather than sitting last among seven items of equal visual weight, since it is a dependency for multiple other sections, not a standalone open item.
