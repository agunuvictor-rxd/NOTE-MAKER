---
trigger: always_on
---

# Security Rules

Violating a **MUST** below means the task failed, even if the feature works and no scanner flags it.

## Credentials

- **MUST**: The Anthropic API key is read only inside `src/server/ai/` and is never sent to, embedded in, or reachable from any client bundle.
- **MUST**: Flutterwave secret key and encryption key are read only inside `src/server/billing/` and never touch the client. Only the Flutterwave public key and hosted-checkout/redirect URLs may appear in client-side code.
- **MUST**: Object storage credentials (S3-compatible) are read only inside `src/server/storage/`. Client uploads/downloads use short-lived signed URLs, never direct credentials.
- **MUST**: No credential is ever logged, including in error logs, even at debug level.

## Authentication and access

- **MUST**: No route or server action that creates, reads, edits, or deletes a user's documents, pages, or account data is reachable without an authenticated session. There is no guest mode, per AGENTS.md and PRD FR 25.
- **MUST**: A user can only access, edit, or export documents/pages that belong to their own `userId`. Every query touching `Document`, `Page`, `TextBlock`, or `PageAsset` filters by the authenticated user's ID at the database level, not just at the UI level.
- **MUST**: Session tokens/cookies are set with `httpOnly` and `secure` flags in production. Never expose session tokens to client-side JavaScript.
- **MUST**: A strict age gate is enforced at sign-up: users must confirm they are 15 years of age or older. This is a pass/fail compliance check only — a simple age confirmation step, not a specialized UX flow, onboarding path, or feature set tailored to minors. Users under 15 are rejected at account creation with a clear error message. No additional minor-specific flows, consent screens, or age-branched experiences are built beyond this check.

## Webhooks

- **MUST**: Every Flutterwave webhook request is verified against the `verif-hash` header and the configured secret hash before any event is processed. A request that fails verification is rejected and logged, not processed "to be safe."
- **MUST**: A verified webhook event is not sufficient on its own to mark a payment successful. Reconcile against a server-side call to Flutterwave's transaction-verification endpoint before updating `User.plan`. See `money-and-billing.md`.
- **MUST**: Webhook handlers are idempotent — processing the same event ID twice (due to a retry from Flutterwave) must not double-apply a plan change or double-charge internal state.

## Uploads

- **MUST**: File-content validation (not extension-only checking) happens before any uploaded file reaches object storage. See `uploads-and-storage.md` for the full rule; this file only asserts that skipping it is a security failure, not just a data-quality one.

## Rate limiting

- **MUST**: Endpoints that trigger an AI transcription call, and the account-creation endpoint, have rate limiting per user/IP. This exists specifically to contain the AI-cost-spike risk named in the PRD's Risk register — it is not optional scope creep.

## Data exposure

- **MUST**: API responses never include another user's data, even partially, in list or aggregate endpoints (e.g., no endpoint returns global counts derived from other users' private documents without explicit aggregation designed for that purpose).
- **MUST**: Error responses returned to the client never include stack traces, raw database errors, or third-party API error bodies. Log full detail server-side only.