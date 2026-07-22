---
name: flutterwave-billing-integration
description: Use for any task touching payments, subscriptions, plan upgrades/downgrades, or webhook handling. Triggers on tasks touching src/server/billing/, src/app/api/webhooks/flutterwave/, Flutterwave, subscription state, or dunning/failed-payment flows.
---

# Flutterwave Billing Integration

Builds the verify → reconcile → apply-once sequence required before any plan or payment state changes. Laws come from `money-and-billing.md`, `security.md`, and AGENTS.md Rules 6, 7, 16, 19.

## Steps

1. Receive the webhook at `src/app/api/webhooks/flutterwave/route.ts`. Do not process the payload yet.
2. Verify the `verif-hash` header against the configured secret hash. If verification fails, reject the request and log it. Do not process an unverified payload "to be safe" (`security.md`, Webhooks; AGENTS.md Rule 19).
3. Do not trust the verified webhook alone as proof of payment. Call Flutterwave's transaction-verification endpoint server-side to reconcile the event before applying any state change (`money-and-billing.md`, Webhook-driven state; AGENTS.md Rule 19).
4. Check the event's transaction/event ID against a record of already-processed events. If it has already been processed, stop — do not reapply it (`money-and-billing.md`, Webhook-driven state; `security.md`, Webhooks: idempotency).
5. Convert any amount Flutterwave returns in major currency units into the internal smallest-unit integer only inside `src/server/billing/`, at this boundary. Never let a converted float leak into `User.pagesUsedThisPeriod`, `plan`, or any other internal field (`money-and-billing.md`, Currency handling; AGENTS.md Rule 7).
6. Apply the plan change to `User.plan` and `User.pagesUsedThisPeriod` only after steps 2–4 pass (`money-and-billing.md`, Webhook-driven state).
7. If the event is a payment failure, do not downgrade immediately. Follow the dunning flow: retry per Flutterwave's standard retry schedule, then downgrade to Free tier only after the final retry fails (`money-and-billing.md`, Failed payments; AGENTS.md Rule 16).
8. A downgrade must never delete any of the user's existing documents or data — it only restricts future usage to Free-tier limits (`money-and-billing.md`, Failed payments).
9. Never hardcode price or page-limit values inside this billing logic. Read them from the single configuration source (`money-and-billing.md`, Pricing and limits; AGENTS.md Rule 8).
10. Implement the Unlimited tier's 1,000-page/month soft cap as a flag-for-review action, not a hard block and not a true unlimited count (`money-and-billing.md`, Pricing and limits; AGENTS.md Rule 9).
11. Log every plan change with user ID, old plan, new plan, triggering event ID, and timestamp (`money-and-billing.md`, Auditability).
12. Never read or use the Flutterwave secret key or encryption key outside `src/server/billing/`. Only the public key and hosted-checkout/redirect links may appear in client code (`security.md`, Credentials; AGENTS.md Rule 6).

## Code skeleton

```typescript
// src/app/api/webhooks/flutterwave/route.ts
import { NextRequest, NextResponse } from "next/server";
import { verifyWebhookHash, reconcileAndApply } from "@/server/billing";

export async function POST(req: NextRequest) {
  const hashHeader = req.headers.get("verif-hash");
  const rawBody = await req.text();

  if (!verifyWebhookHash(hashHeader)) {
    console.warn("Rejected Flutterwave webhook: invalid verif-hash");
    return NextResponse.json({ error: "Invalid signature" }, { status: 401 });
  }

  const event = JSON.parse(rawBody);
  await reconcileAndApply(event); // handles verify-endpoint call, idempotency, plan update
  return NextResponse.json({ received: true });
}

// src/server/billing/index.ts
import { prisma } from "@/server/db";

const secretHash = process.env.FLUTTERWAVE_SECRET_HASH; // server-only

export function verifyWebhookHash(header: string | null): boolean {
  return !!header && header === secretHash;
}

export async function reconcileAndApply(event: { id: string; tx_ref: string }) {
  const alreadyProcessed = await prisma.processedBillingEvent.findUnique({ where: { eventId: event.id } });
  if (alreadyProcessed) return; // idempotent skip

  const verified = await verifyTransactionWithFlutterwave(event.tx_ref); // server-side call, never trust webhook alone
  if (!verified.success) return;

  const amountInSmallestUnit = toSmallestUnit(verified.amount, verified.currency); // conversion boundary

  await prisma.$transaction([
    prisma.user.update({
      where: { id: verified.userId },
      data: { plan: verified.plan, pagesUsedThisPeriod: 0 },
    }),
    prisma.processedBillingEvent.create({ data: { eventId: event.id } }),
    prisma.billingAuditLog.create({
      data: { userId: verified.userId, oldPlan: verified.previousPlan, newPlan: verified.plan, eventId: event.id },
    }),
  ]);
}

function toSmallestUnit(amount: number, currency: string): number {
  // convert Flutterwave's major-unit amount into the internal integer smallest-unit
  return Math.round(amount * 100);
}

async function verifyTransactionWithFlutterwave(txRef: string) {
  // server-side call to Flutterwave's verify-transaction endpoint using the secret key
  throw new Error("not implemented");
}

// src/server/billing/dunning.ts
import { prisma } from "@/server/db";
import PgBoss from "pg-boss";

export const DUNNING_JOB_NAME = "payment-retry";

export interface DunningPayload {
  userId: string;
  attempt: number;
  maxAttempts: number;
}

// Dunning retry schedule: immediate, 24h, 48h, 72h after initial failure
const RETRY_DELAYS_HOURS = [0, 24, 48, 72];

export async function initiateDunning(boss: PgBoss, userId: string): Promise<void> {
  const firstRetryDelay = RETRY_DELAYS_HOURS[0];
  
  await boss.send(DUNNING_JOB_NAME, {
    userId,
    attempt: 1,
    maxAttempts: RETRY_DELAYS_HOURS.length,
  }, { 
    startAfter: firstRetryDelay * 60 * 60 * 1000, // convert hours to ms
    retryLimit: 0, // we handle retries manually via the schedule
  });

  await prisma.user.update({
    where: { id: userId },
    data: { 
      dunningStartedAt: new Date(),
      dunningAttempt: 1,
    },
  });
}

export async function registerDunningWorker(boss: PgBoss): Promise<void> {
  await boss.work<DunningPayload>(DUNNING_JOB_NAME, async (job) => {
    const { userId, attempt, maxAttempts } = job.data;

    const user = await prisma.user.findUniqueOrThrow({ where: { id: userId } });
    
    // If user already downgraded or paid, stop dunning
    if (user.plan === "FREE" || !user.dunningStartedAt) return;

    try {
      // Attempt to retry payment via Flutterwave
      const paymentSuccess = await retryPaymentWithFlutterwave(userId);
      
      if (paymentSuccess) {
        // Payment succeeded - clear dunning state and reset period
        await prisma.$transaction([
          prisma.user.update({
            where: { id: userId },
            data: { 
              dunningStartedAt: null,
              dunningAttempt: null,
              pagesUsedThisPeriod: 0,
            },
          }),
          prisma.billingAuditLog.create({
            data: { 
              userId, 
              oldPlan: user.plan, 
              newPlan: user.plan, // same plan, just cleared dunning
              eventId: `dunning-success-${attempt}`,
              metadata: { attempt, action: "payment-retry-success" },
            },
          }),
        ]);
        return; // done, no more retries needed
      }

      // Payment failed
      if (attempt >= maxAttempts) {
        // Final attempt failed - downgrade to Free tier
        await prisma.$transaction([
          prisma.user.update({
            where: { id: userId },
            data: { 
              plan: "FREE",
              dunningStartedAt: null,
              dunningAttempt: null,
            },
          }),
          prisma.billingAuditLog.create({
            data: { 
              userId, 
              oldPlan: user.plan, 
              newPlan: "FREE", 
              eventId: `dunning-final-failure-${attempt}`,
              metadata: { attempt, action: "downgrade-to-free" },
            },
          }),
        ]);
      } else {
        // Schedule next retry
        const nextDelayHours = RETRY_DELAYS_HOURS[attempt] || RETRY_DELAYS_HOURS[RETRY_DELAYS_HOURS.length - 1];
        
        await boss.send(DUNNING_JOB_NAME, {
          userId,
          attempt: attempt + 1,
          maxAttempts,
        }, { 
          startAfter: nextDelayHours * 60 * 60 * 1000,
          retryLimit: 0,
        });

        await prisma.user.update({
          where: { id: userId },
          data: { dunningAttempt: attempt + 1 },
        });
      }
    } catch (err) {
      // Log error but don't rethrow - we handle scheduling manually
      console.error(`Dunning attempt ${attempt} failed for user ${userId}:`, err);
      
      // Schedule next retry even on error (unless it's the final attempt)
      if (attempt < maxAttempts) {
        const nextDelayHours = RETRY_DELAYS_HOURS[attempt] || RETRY_DELAYS_HOURS[RETRY_DELAYS_HOURS.length - 1];
        await boss.send(DUNNING_JOB_NAME, {
          userId,
          attempt: attempt + 1,
          maxAttempts,
        }, { 
          startAfter: nextDelayHours * 60 * 60 * 1000,
          retryLimit: 0,
        });
      }
    }
  });
}

async function retryPaymentWithFlutterwave(userId: string): Promise<boolean> {
  // Server-side call to Flutterwave to retry the subscription payment
  // This would use Flutterwave's subscription/resume endpoint or similar
  // Returns true if payment succeeded, false if it failed
  throw new Error("not implemented");
}
```

## Traps

- Applying a plan change directly from the webhook payload without calling the verify-transaction endpoint first.
- Skipping the idempotency check and double-crediting pages on a retried webhook delivery.
- Letting a converted major-unit float leak into `pagesUsedThisPeriod` or any stored field.
- Downgrading a user's plan on the very first failed payment instead of following the retry schedule.
- Deleting a user's documents as part of a downgrade.
- Hardcoding `$6.99` or `150` anywhere in this logic instead of reading from config.
- Implementing "Unlimited" as a literal uncapped loop with no soft-cap check.
- Reading `FLUTTERWAVE_SECRET_HASH` or the secret key from a file outside `src/server/billing/`.

## Verify before done

- [ ] Webhook requests without a valid `verif-hash` are rejected and logged.
- [ ] No plan change happens without a server-side call to Flutterwave's verify-transaction endpoint.
- [ ] A repeated event ID is not reapplied.
- [ ] All monetary values inside internal logic are whole-number smallest-unit integers.
- [ ] A failed payment triggers retries before any downgrade, and downgrade never deletes user data.
- [ ] Unlimited tier enforces the 1,000-page soft cap with a review flag, not a hard block or true unlimited.
- [ ] Every plan change is logged with user ID, old plan, new plan, event ID, timestamp.
- [ ] Tests written: unverified webhook is rejected; duplicate event ID is not reapplied twice; a failed payment does not downgrade before the final retry; downgrade preserves existing documents.