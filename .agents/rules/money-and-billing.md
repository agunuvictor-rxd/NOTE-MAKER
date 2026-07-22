---
trigger: glob
---

# Money and Billing Rules

Violating a **MUST** below means the task failed, even if the payment "goes through" and the UI shows success.

## Currency handling

- **MUST**: Every monetary amount stored in the database, used in business logic, or passed between internal functions is a whole integer in the smallest currency unit (e.g., kobo for NGN, cents for USD). Never a float or decimal internally.
- **MUST**: Conversion between internal smallest-unit integers and whatever unit Flutterwave's API expects on a given endpoint happens only inside `src/server/billing/`, at the point of the API call. It never leaks into any other layer.

## Pricing and limits

- **MUST**: Prices and page limits (Free/Plus/Unlimited tiers) are read from a single configuration source (config file or database-backed plan table), never hardcoded as inline literals anywhere in business logic, UI copy generation, or billing calls. The PRD marks these values illustrative and pending validation (Section 9) — hardcoding them guarantees a future bug when they change.
- **MUST**: The centralized pricing configuration uses environment variables or a config file with placeholder values (e.g., `PRICE_PLUS_MONTHLY=0`, `PAGES_FREE_MONTHLY=0`) until final pricing is validated. No dollar amounts or page limits are written as literal constants in functional code during MVP development — they remain configurable and tunable without code changes.
- **MUST**: The "Unlimited" tier is implemented with its defined soft cap (1,000 pages/month per the PRD). On reaching the cap, the account is flagged for manual review. It is never implemented as a literal uncapped counter, and it is never hard-blocked either — both are contradictions of the stated business rule.
- **MUST**: Free-tier overage blocks further uploads until the next billing cycle or upgrade, exactly as specified. Plus-tier overage prompts an upsell to Unlimited; it does not hard-block.

## Webhook-driven state

- **MUST**: `User.plan` and `User.pagesUsedThisPeriod` are only ever updated as a result of a verified Flutterwave webhook event or an explicit server-side reconciliation call — never optimistically updated on the client's say-so (e.g., immediately after a client-side "payment complete" redirect, before the webhook/verification confirms it).
- **MUST**: Every webhook event is processed idempotently, keyed by Flutterwave's event/transaction ID. Reprocessing the same event must never double-credit pages, double-extend a billing period, or double-downgrade an account.
- **MUST**: A webhook event alone does not authorize a plan change. It must be reconciled with a server-side call to Flutterwave's transaction-verification endpoint before the plan is updated. This protects against forged or replayed webhook payloads.

## Failed payments

- **MUST**: A failed payment triggers the defined dunning flow: retry billing per the standard retry schedule, then downgrade the account to Free tier if payment cannot be collected after the final retry. An account is never left in a paid-plan state indefinitely after a payment has definitively failed.
- **MUST**: A downgrade due to failed payment does not delete any of the user's existing documents or data. It only restricts future usage to Free-tier limits.

## Auditability

- **MUST**: Every plan change (upgrade, downgrade, cap reached, manual review flag) is logged with enough detail (user ID, old plan, new plan, triggering event ID, timestamp) to reconstruct billing history without relying on Flutterwave's dashboard alone.