# AGENTS.md — NoteScan Build Agent Instructions

This file governs how you, the coding agent, behave while building this project. It does not describe the product — that is the PRD's job. This file gives orders. Where this file and the PRD disagree, this file wins on *how* to build; the PRD wins on *what* to build. If you find a genuine conflict between the two, stop and flag it — do not silently pick one.

---

## 1. What is this project?

NoteScan is a web application that lets students upload photos of handwritten notes (single image or bulk) and get back an editable, typed document exportable as `.docx` and/or `.pdf`. Target users are high school and college students. You are building **MVP scope only**, as defined in the PRD's Phased Roadmap (Section 13) — nothing from V2 or V3.

**Source of truth:** `NoteScan-PRD-v2.docx` ("the PRD"), Revision 2. Every functional requirement (FR) number, section number, and risk referenced below traces back to that document. If this file cites "FR 14" or "Section 8," go read that section before implementing the related feature. Do not implement a feature described only in your own inference — if it isn't in the PRD, it isn't in scope (see Section 7 of this file).

One persona in the PRD (Daniel, Persona 2, age 16) is marked **provisional**, not confirmed, pending an unresolved legal question (PRD Open Question 1). Do not build onboarding, consent, or account flows specifically targeting this persona. Build the general student flow; do not special-case a minor-specific path unless explicitly instructed later.

---

## 2. What is locked?

Do not swap, replace, "improve," or introduce alternatives to any of the following. These are committed decisions, not suggestions.

**Stack**
- Next.js, App Router, TypeScript throughout (frontend and API routes). No separate backend service.
- Prisma as the ORM. PostgreSQL as the only relational database.
- Authentication: NextAuth/Auth.js (or equivalent Next.js-native library) with the Prisma adapter. Email/password + Google OAuth. No guest mode, ever (FR 25).
- Background job queue: **pg-boss**, Postgres-backed. Do not introduce Redis, SQS, BullMQ, or any queue system that requires a second data store. The PRD locks this specifically to stay consistent with the Postgres/Prisma stack (Section 7).
- File storage: S3-compatible object storage for original images and cropped assets. Postgres stores only metadata and storage keys/URLs — never binary file content (Section 7).
- AI transcription: Anthropic API, Claude model with vision support, called server-side only.
- Payment processor: **Flutterwave**, server-side integration with webhook-driven state sync. The PRD (Section 7) names Stripe as the illustrative processor; this is a confirmed deviation from the PRD text — Flutterwave replaces Stripe everywhere the PRD says "Stripe." Do not implement both, and do not treat the PRD's Stripe references as still valid once you see them.
- Hosting target: a persistent Node.js server environment (container or Node host). Do not deploy the synchronous processing path to an edge/short-timeout serverless function — the 20-second timeout budget (Section 7) assumes a persistent runtime.

**Data model**
- The Prisma schema in PRD Section 8 is the locked schema: `User`, `Document`, `Upload`, `Page`, `TextBlock`, `PageAsset`, and their enums (`PlanTier`, `DocStatus`, `UploadStatus`, `PageStatus`, `BlockType`). Implement it as written, including every `onDelete: Cascade` and every `@@unique` constraint. Do not simplify, flatten, or merge these models to save time. If you believe a change is needed, flag it — do not silently redesign it.
- **One confirmed exception:** the PRD's `User` model includes a field named `stripeCustomerId`, written when Stripe was still the assumed processor. Since the processor is now Flutterwave, rename this field to `flutterwaveCustomerId` (or the closest equivalent identifier Flutterwave's API returns, e.g. a customer/contract reference) and store whatever ID Flutterwave uses to look up a customer's billing state. This is the one place you are authorized to deviate from the PRD's literal schema text, because the field name itself is processor-specific, not a business rule. Do not use this as license to change any other field.

---

## 3. What must never happen

Every rule below is a hard failure condition. **If you break any rule on this list, the task has failed, even if the code compiles, the feature demos successfully, and no test catches it.** Do not treat these as best-effort guidance.

1. **Never allow unauthenticated (guest) use of the app.** Account creation is mandatory before any upload, processing, or export action. (FR 25)
2. **Never let account deletion leave orphaned data.** Deleting a `User` must cascade-delete all their `Document`, `Page`, `Upload`, `TextBlock`, and `PageAsset` records, exactly per the `onDelete: Cascade` relations in the PRD Section 8 schema. Do not implement account deletion as a soft flag unless the cascade is also implemented underneath it. (FR 28, Section 8)
3. **Never exceed the user-initiated manual retry cap.** A user may retry a failed page a maximum of 3 times per 24 hours. After that, the page must be removed and re-uploaded, not retried again. (FR 14)
4. **Never conflate the manual retry cap with the automated retry cap.** These are two separate counters. Automated transient-failure retries (exponential backoff, max 3, in the AI integration layer) do not extend, share, or reset the user-initiated manual retry cap, and vice versa. (Section 7, FR 14)
5. **Never call the Anthropic API, or any AI vision endpoint, from client-side code.** All transcription calls happen server-side only. API keys/credentials must never be sent to, embedded in, or reachable from the client bundle. (Section 7)
6. **Never expose payment credentials or Flutterwave secret/encryption keys to the client.** All Flutterwave API calls that use the secret key or encryption key happen server-side only. Only the public key and hosted-checkout/redirect links may touch the client.
7. **Never store monetary amounts as decimals or floats.** Store every amount in the smallest currency unit as a whole integer (e.g., kobo for NGN, cents for USD), never as a decimal, anywhere in the schema or business logic. Flutterwave's API may expect the amount in major currency units (e.g., naira, not kobo) on the request itself — convert at the integration boundary in `src/server/billing/`, and never let a major-unit float leak back into internal storage or calculations.
8. **Never hardcode pricing or page-limit values as literal constants in business logic.** The PRD explicitly marks the pricing table (Section 9: $6.99, $12.99, 20/150/1,000 page limits) as illustrative and pending unit economics validation. These values must live in a single, easily-changed configuration location (e.g., a config file or database-backed plan table) using environment variables or placeholders, not scattered as inline literals across the codebase. No dollar amounts or page limits are written as literal constants during MVP development — they remain configurable and tunable without code changes.
9. **Never implement the "Unlimited" tier as a literal unlimited page count.** It has a 1,000 page/month soft cap. On reaching the cap, flag the account for manual review — do not hard-block the user, and do not remove the cap entirely. (Section 9)
10. **Never let the synchronous single-image processing path block indefinitely.** Enforce the 20-second timeout budget. If the AI call has not returned within that budget, downgrade the page to the background queue instead of letting the HTTP request hang or fail outright. (Section 7, FR 9)
11. **Never accept an uploaded file based on its extension alone.** Validate actual file content (e.g., magic-byte/type checking) before writing anything to object storage. (Section 7)
12. **Never send an uncompressed original image directly to the AI vision API.** Resize/compress server-side to a size appropriate for the model's input limits before every transcription call. (Section 6, Section 7)
13. **Never crop a diagram/table region when its bounding-box confidence is below the configured threshold.** Fall back to embedding the full page image instead, and flag that page for user review. Do not guess a crop location when confidence is low. (Section 6, step 7)
14. **Never hardcode the transcription confidence threshold (0.75) as an unchangeable constant.** It must be stored as a configurable value so it can be tuned post-launch without a code change. (Section 6, step 6)
15. **Never persist a transcribed `TextBlock` without recording which AI model/version produced it.** Every `TextBlock` write must include `modelVersion`. (Section 6, step 8; Section 8)
16. **Never let Flutterwave webhook events go unreflected in the database.** Every subscription state change (new subscription, upgrade, downgrade, payment failure, cancellation) received via webhook must update the `User.plan` and `User.pagesUsedThisPeriod` fields. A failed payment must trigger the defined dunning flow (retry, then downgrade to Free after the final retry) — do not leave a lapsed subscription silently active. (Section 7)
17. **Never trust a Flutterwave webhook payload without verifying it.** Verify the `verif-hash` header against your configured secret hash before acting on any webhook event. A request without a valid hash must be rejected, not processed "just in case." Flutterwave webhooks alone are not sufficient confirmation of payment — reconcile subscription/payment status against a server-side call to Flutterwave's verify-transaction endpoint before marking a payment successful.
18. **Never build a feature that belongs to V2 or V3 of the roadmap while working on MVP.** This explicitly includes: multi-user collaboration/sharing, native diagram/table reconstruction (beyond image embedding), non-English language support, institutional/B2B accounts, native mobile apps, document folders/organization, cross-document search, and math formula (LaTeX-style) rendering. If a ticket implies any of these, stop and flag it as out of MVP scope rather than building it. (Section 13)
19. **Never treat Persona 2 (a named minor) as a confirmed design target**, and never build a flow (onboarding, consent, marketing, or otherwise) specifically shaped around under-18 users. This is a BLOCKING open item (PRD Open Question 1) — do not resolve it yourself by writing code that assumes an answer either way. The only permitted age-related mechanism is the pass/fail age gate at sign-up (security.md), which is a compliance check, not a minor-specific UX flow.

---

## 4. How is the work arranged?

Use this folder structure. Keep heavy/AI/payment logic out of client-reachable code paths at every layer, not just at the API boundary.

```
/
├── prisma/
│   ├── schema.prisma              # exact schema from PRD Section 8 — do not diverge
│   └── migrations/
├── src/
│   ├── app/                       # Next.js App Router
│   │   ├── (marketing)/           # public pages, no auth required
│   │   ├── (app)/                 # authenticated app shell
│   │   │   ├── documents/
│   │   │   ├── upload/
│   │   │   └── account/
│   │   └── api/
│   │       ├── documents/
│   │       ├── pages/
│   │       ├── uploads/
│   │       ├── export/
│   │       ├── auth/              # NextAuth handlers
│   │       └── webhooks/
│   │           └── flutterwave/    # Flutterwave webhook receiver, server-only
│   ├── server/
│   │   ├── ai/                    # Anthropic API client — server-only, never imported by client components
│   │   ├── jobs/                  # pg-boss job definitions and workers
│   │   │   ├── transcribe-page.ts
│   │   │   └── export-document.ts
│   │   ├── storage/                # S3-compatible client, signed URL generation
│   │   ├── billing/                # Flutterwave server-side integration, webhook verification, plan sync logic
│   │   └── export/                 # .docx / .pdf generation from structured blocks
│   ├── lib/                        # shared utilities, config, constants (pricing/threshold config lives here)
│   ├── components/                 # UI components
│   └── types/                      # shared TypeScript types
├── tests/
├── AGENTS.md                       # this file
└── package.json
```

Rules for this layout:
- Anything under `src/server/` must never be imported from a file under `src/components/` or any client component. If you need server data on the client, pass it through a server action or API route, not a direct import.
- `src/server/ai/` and `src/server/billing/` are the only places API keys and secret credentials may be read from environment variables.
- Background work (transcription, export generation) is defined as a pg-boss job in `src/server/jobs/`, not inline in an API route handler, once it exceeds the synchronous timeout budget.

---

## 5. How should the code look?

- TypeScript in strict mode. No `any` unless justified with a comment explaining why a stricter type isn't feasible.
- Prefer explicit, readable code over clever one-liners. A future maintainer with no context should be able to follow the logic without re-deriving your intent.
- Use Prisma's generated types end-to-end; do not hand-roll parallel type definitions for database entities.
- Server actions and API route handlers should be thin: validate input, call a function in `src/server/`, return a response. Business logic belongs in `src/server/`, not inline in route handlers.
- Handle errors explicitly at every I/O boundary (AI API calls, Flutterwave calls, storage calls, database calls). Do not let an unhandled rejection silently fail a job.
- Name things for what they do, not for how they're implemented (`transcribePage`, not `callClaudeApi1`).
- Every new feature that touches money, auth, or deletion needs at least one test. Do not skip tests for these paths to save time.
- No commented-out code left in commits. No TODO without a linked reason.

---

## 6. What counts as done?

At the end of every task, produce a checklist covering:

- [ ] Which PRD functional requirement(s) or section(s) this task implements (cite the number, e.g. "FR 9, FR 14").
- [ ] Confirmation that no rule in Section 3 of this file was violated by the change.
- [ ] Confirmation that no V2/V3 roadmap feature was pulled forward (Rule 18).
- [ ] The project builds with zero TypeScript errors and zero build errors (`next build` succeeds).
- [ ] Prisma schema changes (if any) have a corresponding migration file, and match the PRD Section 8 schema exactly, with no undocumented divergence.
- [ ] Any new environment variable or secret is documented and confirmed server-side-only if it involves AI or payment credentials.
- [ ] Tests pass, and new tests were added for any money, auth, or deletion logic touched.

If any box cannot be checked, say so explicitly in the summary — do not mark it done anyway.

---

## 7. What do you do when unsure?

- **Never invent new features or expand scope on your own judgment.** If a task seems to need something the PRD doesn't specify, stop and ask, or implement the narrowest interpretation that satisfies the literal requirement — do not add "nice to have" functionality unprompted.
- **Never write spaghetti code to get something working "for now."** If you don't have enough information to implement something cleanly, implement less of it cleanly rather than all of it messily. A smaller, correct, well-structured piece of work is always preferred over a larger, tangled one.
- If you hit a genuine conflict between the PRD and this file, or between two PRD sections, stop and surface the conflict explicitly rather than silently choosing one interpretation.
- If a requirement references a business decision marked "illustrative," "pending validation," or "BLOCKING" in the PRD (pricing, minors/legal, unit economics), do not resolve that ambiguity yourself in code. Build the mechanism to be configurable/adjustable, and flag the open decision rather than picking a permanent answer.