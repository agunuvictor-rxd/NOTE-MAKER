import { prisma } from "@/server/db";
import {
  getPlanPrice,
  getPagesLimit,
  PLANS,
  addBillingPeriod,
  CACHE_ENTITLEMENT_TTL_MS,
  type BillingCycle,
} from "@/lib/config";
import { getOrSet, invalidateUserCaches, cacheKeys } from "@/server/cache";
import type {
  Prisma,
  User,
  PlanTier,
  PendingPlanChange,
  PaymentLogSource,
  PaymentLogOutcome,
  PaymentVerificationStatus,
} from "@prisma/client";
import { createHmac, timingSafeEqual } from "crypto";
const DUNNING_MAX_ATTEMPTS = 3;

function constantTimeEquals(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return timingSafeEqual(bufA, bufB);
}

/**
 * Converts a Flutterwave major-unit amount into the internal smallest-unit
 * integer. This is the single conversion boundary for webhook-reported amounts;
 * verified amounts are already converted in verifyTransactionWithFlutterwave.
 */
function toMinorUnit(amount: number): number {
  return Math.round(amount * 100);
}

function eventCustomerEmail(event: FlutterwaveEvent): string | null {
  const email = event.data?.customer?.email;
  return typeof email === "string" && email.length > 0 ? email : null;
}

function eventCustomerId(event: FlutterwaveEvent): string | null {
  const id = event.data?.customer?.id;
  return id === undefined || id === null ? null : String(id);
}

/**
 * Best-effort payment logging for non-critical outcomes (duplicates, unknown
 * users, verification failures, dunning triggers). A logging failure must never
 * break webhook idempotency or state changes.
 */
async function recordPaymentLogBestEffort(
  data: Prisma.PaymentLogUncheckedCreateInput
): Promise<void> {
  try {
    await prisma.paymentLog.create({ data });
  } catch (err) {
    console.warn("Failed to record payment log", err);
  }
}

function flutterwaveApiBaseUrl(): string {
  return (
    process.env.FLUTTERWAVE_API_BASE_URL ??
    "https://api.flutterwave.com"
  ).replace(/\/+$/, "");
}

export function verifyWebhookRequest(
  verifHash: string | null,
  flutterwaveSignature: string | null,
  rawBody: string
): boolean {
  const secretHash = process.env.FLUTTERWAVE_SECRET_HASH;
  if (!secretHash) {
    console.warn("FLUTTERWAVE_SECRET_HASH not configured");
    return false;
  }

  if (verifHash) {
    return constantTimeEquals(verifHash, secretHash);
  }

  if (flutterwaveSignature) {
    const expected = createHmac("sha256", secretHash)
      .update(rawBody)
      .digest("base64");
    return constantTimeEquals(flutterwaveSignature, expected);
  }

  return false;
}

function getPaymentPlanId(
  tier: "PLUS" | "UNLIMITED",
  cycle: BillingCycle
): number | null {
  const raw = process.env[`FLUTTERWAVE_PLAN_${tier}_${cycle}`];
  if (!raw) return null;
  const parsed = Number.parseInt(raw, 10);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : null;
}

export function resolvePlanFromAmount(
  amountInSmallestUnit: number
): "FREE" | "PLUS" | "UNLIMITED" {
  for (const tier of ["PLUS", "UNLIMITED"] as const) {
    if (
      amountInSmallestUnit === getPlanPrice(tier, "MONTHLY") ||
      amountInSmallestUnit === getPlanPrice(tier, "YEARLY")
    ) {
      return tier;
    }
  }
  return "FREE";
}

export function resolveBillingCycleFromAmount(
  amountInSmallestUnit: number
): BillingCycle {
  for (const tier of ["PLUS", "UNLIMITED"] as const) {
    if (amountInSmallestUnit === getPlanPrice(tier, "MONTHLY")) {
      return "MONTHLY";
    }
    if (amountInSmallestUnit === getPlanPrice(tier, "YEARLY")) {
      return "YEARLY";
    }
  }
  return "MONTHLY";
}

/**
 * True when the user is mid-way through a paid period that is still live, i.e.
 * their plan is paid and has a recorded expiry in the future. Upgrades bought
 * during an active paid period are queued as a PendingPlanChange and only
 * apply once the current plan's allowance (pages or time) is exhausted.
 */
function hasActivePaidPeriod(user: {
  plan: PlanTier;
  subscriptionExpiresAt: Date | null;
}): boolean {
  return (
    user.plan !== "FREE" &&
    !!user.subscriptionExpiresAt &&
    user.subscriptionExpiresAt.getTime() > Date.now()
  );
}

/**
 * Applies a queued plan change: the pending plan becomes the user's active
 * plan, the billing period restarts from now at the pending cycle, pages used
 * reset, and the pending record is consumed. Called whenever the current
 * plan's allowance is exhausted (page limit or time expiry), whichever first.
 */
async function activatePendingPlanChange(
  pending: PendingPlanChange,
  currentPlan: PlanTier
): Promise<void> {
  const now = new Date();
  await prisma.$transaction([
    prisma.user.update({
      where: { id: pending.userId },
      data: planLifecycleUpdate(pending.plan, pending.billingCycle),
    }),
    prisma.pendingPlanChange.delete({
      where: { id: pending.id },
    }),
    prisma.billingAuditLog.create({
      data: {
        userId: pending.userId,
        oldPlan: currentPlan,
        newPlan: pending.plan,
        eventId: `pending-plan-activated-${pending.userId}-${now.getTime()}`,
      },
    }),
  ]);
  await invalidateUserCaches(pending.userId);
}

function planLifecycleUpdate(
  plan: PlanTier,
  cycle: BillingCycle
): {
  plan: PlanTier;
  pagesUsedThisPeriod: number;
  billingPeriodStart: Date;
  billingCycle: BillingCycle;
  subscriptionExpiresAt: Date;
  subscriptionCancelledAt: null;
  dunningStartedAt: null;
  dunningAttempt: null;
} {
  const now = new Date();
  return {
    plan,
    pagesUsedThisPeriod: 0,
    billingPeriodStart: now,
    billingCycle: cycle,
    subscriptionExpiresAt: addBillingPeriod(cycle, now),
    subscriptionCancelledAt: null,
    dunningStartedAt: null,
    dunningAttempt: null,
  };
}

interface PlanApplication {
  userId: string;
  paidPlan: PlanTier;
  cycle: BillingCycle;
  previousPlan: PlanTier;
  chargeAmountMinor: number;
  currency: string | null;
  txRef: string | null;
  eventId: string;
  source: PaymentLogSource;
  outcome: PaymentLogOutcome;
  deferActivation: boolean;
  flutterwaveEventId?: string | null;
  flutterwaveTransactionId?: string | null;
  reportedStatus?: string | null;
  verificationStatus?: PaymentVerificationStatus | null;
  customerEmail?: string | null;
  flutterwaveCustomerId?: string | null;
  rawPayload?: Prisma.InputJsonValue | null;
}

/**
 * Builds the atomic set of writes that apply a paid plan purchase. Two modes:
 *
 * - deferActivation = false (fresh purchase, renewal, or the current period is
 *   lapsed): the plan applies immediately and the full period lifecycle
 *   restarts from now.
 * - deferActivation = true (upgrade bought mid-way through a live paid
 *   period): the current plan stays untouched and the purchase is queued as a
 *   PendingPlanChange, which activates only when the current allowance (pages
 *   or time) is exhausted. The user paid the full price and never loses the
 *   remaining value of the current plan.
 */
function buildPlanApplication({
  userId,
  paidPlan,
  cycle,
  previousPlan,
  chargeAmountMinor,
  currency,
  txRef,
  eventId,
  source,
  outcome,
  deferActivation,
  flutterwaveEventId = null,
  flutterwaveTransactionId = null,
  reportedStatus = null,
  verificationStatus = null,
  customerEmail = null,
  flutterwaveCustomerId = null,
  rawPayload = null,
}: PlanApplication): Prisma.PrismaPromise<unknown>[] {
  const paymentLogData: Prisma.PaymentLogUncheckedCreateInput = {
    userId,
    source,
    outcome,
    txRef,
    reportedStatus,
    verificationStatus,
    amountMinor: chargeAmountMinor,
    currency,
    customerEmail,
    flutterwaveCustomerId,
    decidedPlan: paidPlan,
    billingCycle: cycle,
    previousPlan,
    flutterwaveEventId,
    flutterwaveTransactionId,
  };
  if (rawPayload !== null) {
    paymentLogData.rawPayload = rawPayload;
  }

  const transactions: Prisma.PrismaPromise<unknown>[] = [
    prisma.processedBillingEvent.create({
      data: { eventId },
    }),
    prisma.billingAuditLog.create({
      data: { userId, oldPlan: previousPlan, newPlan: paidPlan, eventId },
    }),
    prisma.paymentLog.create({ data: paymentLogData }),
  ];

  if (deferActivation) {
    transactions.push(
      prisma.pendingPlanChange.upsert({
        where: { userId },
        create: {
          userId,
          plan: paidPlan,
          billingCycle: cycle,
          amountMinor: chargeAmountMinor,
          currency: currency ?? "NGN",
          txRef: txRef ?? eventId,
        },
        update: {
          plan: paidPlan,
          billingCycle: cycle,
          amountMinor: chargeAmountMinor,
          currency: currency ?? "NGN",
          txRef: txRef ?? eventId,
        },
      })
    );
  } else {
    transactions.unshift(
      prisma.user.update({
        where: { id: userId },
        data: planLifecycleUpdate(paidPlan, cycle),
      })
    );
  }

  return transactions;
}

interface FlutterwaveEvent {
  id: string;
  tx_ref: string;
  event?: string;
  data?: {
    id: string;
    tx_ref?: string;
    amount?: number;
    currency?: string;
    status?: string;
    meta?: { plan?: string; cycle?: string };
    customer?: { id?: string | number; email?: string };
  };
}

export interface ReconcileOptions {
  markProcessedOnFailure?: boolean;
}

export async function reconcileAndApply(
  event: FlutterwaveEvent,
  options: ReconcileOptions = {}
): Promise<void> {
  const { markProcessedOnFailure = true } = options;

  if (event.event === "subscription.cancelled") {
    await handleSubscriptionCancelledEvent(event);
    return;
  }

  const existingEvent = await prisma.processedBillingEvent.findUnique({
    where: { eventId: event.id },
  });
  if (existingEvent) {
    await recordPaymentLogBestEffort({
      source: "WEBHOOK",
      outcome: "DUPLICATE",
      flutterwaveEventId: event.id,
      txRef: event.tx_ref ?? null,
      reportedStatus: event.data?.status ?? null,
      amountMinor:
        event.data?.amount !== undefined && event.data?.amount !== null
          ? toMinorUnit(event.data.amount)
          : null,
      currency: event.data?.currency ?? null,
      customerEmail: eventCustomerEmail(event),
      flutterwaveCustomerId: eventCustomerId(event),
      rawPayload: event as unknown as Prisma.InputJsonValue,
    });
    return;
  }

  const verified = await verifyTransactionWithFlutterwave(event.tx_ref);
  if (!verified.success) {
    if (markProcessedOnFailure) {
      await prisma.processedBillingEvent.create({ data: { eventId: event.id } });
    }
    await recordPaymentLogBestEffort({
      source: "WEBHOOK",
      outcome: "VERIFICATION_FAILED",
      flutterwaveEventId: event.id,
      txRef: event.tx_ref ?? null,
      reportedStatus: event.data?.status ?? null,
      verificationStatus: "VERIFY_FAILED",
      amountMinor:
        event.data?.amount !== undefined && event.data?.amount !== null
          ? toMinorUnit(event.data.amount)
          : null,
      currency: event.data?.currency ?? null,
      customerEmail: eventCustomerEmail(event),
      flutterwaveCustomerId: eventCustomerId(event),
      rawPayload: event as unknown as Prisma.InputJsonValue,
    });
    return;
  }

  let user: User | null = verified.customerId
    ? await prisma.user.findFirst({
        where: { flutterwaveCustomerId: verified.customerId },
      })
    : null;

  if (!user && verified.email) {
    const byEmail = await prisma.user.findUnique({
      where: { email: verified.email },
    });
    if (byEmail) {
      user = verified.customerId
        ? await prisma.user.update({
            where: { id: byEmail.id },
            data: { flutterwaveCustomerId: verified.customerId },
          })
        : byEmail;
    }
  }

  if (!user) {
    await prisma.processedBillingEvent.create({ data: { eventId: event.id } });
    await recordPaymentLogBestEffort({
      source: "WEBHOOK",
      outcome: "USER_NOT_FOUND",
      flutterwaveEventId: event.id,
      txRef: event.tx_ref ?? null,
      reportedStatus: event.data?.status ?? null,
      verificationStatus: "VERIFIED",
      amountMinor: verified.amount,
      currency: verified.currency,
      customerEmail: verified.email,
      flutterwaveCustomerId: verified.customerId || null,
      rawPayload: event as unknown as Prisma.InputJsonValue,
    });
    return;
  }

  const previousPlan = user.plan;
  const chargedFailed =
    event.data?.status === "failed" || event.data?.status === "cancelled";

  if (chargedFailed && user.plan !== "FREE" && !user.subscriptionCancelledAt) {
    await initiateDunning(user.id);
    await prisma.processedBillingEvent.create({ data: { eventId: event.id } });
    await recordPaymentLogBestEffort({
      userId: user.id,
      source: "WEBHOOK",
      outcome: "DUNNING_TRIGGERED",
      flutterwaveEventId: event.id,
      txRef: event.tx_ref ?? null,
      flutterwaveTransactionId: event.data?.id?.toString() ?? null,
      reportedStatus: event.data?.status ?? null,
      verificationStatus: "VERIFIED",
      amountMinor: verified.amount,
      currency: verified.currency,
      customerEmail: verified.email ?? undefined,
      flutterwaveCustomerId: verified.customerId || null,
      decidedPlan: user.plan,
      billingCycle: user.billingCycle,
      previousPlan,
      rawPayload: event as unknown as Prisma.InputJsonValue,
    });
    return;
  }

  const newPlan = verified.plan;
  const cycle = verified.billingCycle;
  const deferActivation = hasActivePaidPeriod(user) && newPlan !== user.plan;

  await prisma.$transaction(
    buildPlanApplication({
      userId: user.id,
      paidPlan: newPlan,
      cycle,
      previousPlan,
      chargeAmountMinor: verified.amount,
      currency: verified.currency,
      txRef: event.tx_ref ?? null,
      eventId: event.id,
      source: "WEBHOOK",
      outcome: "APPLIED",
      deferActivation,
      flutterwaveEventId: event.id,
      flutterwaveTransactionId: event.data?.id?.toString() ?? null,
      reportedStatus: event.data?.status ?? null,
      verificationStatus: "VERIFIED",
      customerEmail: verified.email ?? null,
      flutterwaveCustomerId: verified.customerId || null,
      rawPayload: event as unknown as Prisma.InputJsonValue,
    })
  );
  await invalidateUserCaches(user.id);
}

/**
 * Confirms a user-requested subscription cancellation reported by
 * Flutterwave's `subscription.cancelled` webhook. The user keeps their paid
 * plan until the end of the billing period (User.subscriptionExpiresAt); this
 * event only records that no further renewals will be charged. It must never
 * trigger dunning or an immediate downgrade.
 */
async function handleSubscriptionCancelledEvent(
  event: FlutterwaveEvent
): Promise<void> {
  const existingEvent = await prisma.processedBillingEvent.findUnique({
    where: { eventId: event.id },
  });
  if (existingEvent) {
    await recordPaymentLogBestEffort({
      source: "WEBHOOK",
      outcome: "DUPLICATE",
      flutterwaveEventId: event.id,
      txRef: event.tx_ref ?? null,
      reportedStatus: event.data?.status ?? null,
      customerEmail: eventCustomerEmail(event),
      flutterwaveCustomerId: eventCustomerId(event),
      rawPayload: event as unknown as Prisma.InputJsonValue,
    });
    return;
  }

  let user: User | null = null;
  const customerId = event.data?.customer?.id?.toString();
  const email =
    typeof event.data?.customer?.email === "string" &&
    event.data.customer.email.length > 0
      ? event.data.customer.email
      : null;

  if (customerId) {
    user = await prisma.user.findFirst({
      where: { flutterwaveCustomerId: customerId },
    });
  }
  if (!user && email) {
    user = await prisma.user.findUnique({ where: { email } });
  }

  if (!user) {
    await prisma.processedBillingEvent.create({ data: { eventId: event.id } });
    await recordPaymentLogBestEffort({
      source: "WEBHOOK",
      outcome: "USER_NOT_FOUND",
      flutterwaveEventId: event.id,
      txRef: event.tx_ref ?? null,
      reportedStatus: event.data?.status ?? null,
      customerEmail: email ?? eventCustomerEmail(event),
      flutterwaveCustomerId: customerId ?? eventCustomerId(event),
      rawPayload: event as unknown as Prisma.InputJsonValue,
    });
    return;
  }

  if (user.plan === "FREE") {
    await prisma.processedBillingEvent.create({ data: { eventId: event.id } });
    return;
  }

  const now = new Date();
  await prisma.$transaction([
    prisma.user.update({
      where: { id: user.id },
      data: {
        subscriptionCancelledAt: user.subscriptionCancelledAt ?? now,
        dunningStartedAt: null,
        dunningAttempt: null,
      },
    }),
    prisma.processedBillingEvent.create({
      data: { eventId: event.id },
    }),
    prisma.billingAuditLog.create({
      data: {
        userId: user.id,
        oldPlan: user.plan,
        newPlan: user.plan,
        eventId: event.id,
      },
    }),
    prisma.paymentLog.create({
      data: {
        userId: user.id,
        source: "WEBHOOK",
        outcome: "CANCELLED",
        flutterwaveEventId: event.id,
        txRef: event.tx_ref ?? null,
        reportedStatus: event.data?.status ?? "cancelled",
        verificationStatus: "NOT_VERIFIED",
        amountMinor:
          event.data?.amount !== undefined && event.data?.amount !== null
            ? toMinorUnit(event.data.amount)
            : null,
        currency: event.data?.currency ?? null,
        customerEmail: email,
        flutterwaveCustomerId: customerId,
        decidedPlan: user.plan,
        billingCycle: user.billingCycle,
        previousPlan: user.plan,
        rawPayload: event as unknown as Prisma.InputJsonValue,
      },
    }),
  ]);
  await invalidateUserCaches(user.id);
}

/**
 * Applies the paid plan when the user returns from Flutterwave's hosted
 * checkout (the browser redirect, not the webhook). The checkout intent is
 * resolved from the tx_ref and the plan is applied immediately so the new
 * plan reflects as soon as the user lands back in the app.
 */
export async function reconcileCheckoutReturn(
  txRef: string,
  status: string
): Promise<"success" | "failed" | "pending"> {
  if (status === "successful" && txRef) {
    const intent = await prisma.paymentLog.findFirst({
      where: { txRef, outcome: "INITIATED" },
      orderBy: { createdAt: "desc" },
    });
    if (intent?.userId) {
      const paidPlan = intent.decidedPlan ?? "PLUS";
      const cycle = intent.billingCycle ?? "MONTHLY";
      const user = await prisma.user.findUnique({
        where: { id: intent.userId },
      });
      if (user) {
        const previousPlan = user.plan;
        const deferActivation =
          hasActivePaidPeriod(user) && paidPlan !== user.plan;
        await prisma.$transaction(
          buildPlanApplication({
            userId: user.id,
            paidPlan,
            cycle,
            previousPlan,
            chargeAmountMinor: intent.amountMinor ?? getPlanPrice(paidPlan, cycle),
            currency: intent.currency ?? null,
            txRef,
            eventId: `checkout-return-${txRef}`,
            source: "CHECKOUT_RETURN",
            outcome: "APPLIED",
            deferActivation,
            customerEmail: intent.customerEmail ?? null,
            flutterwaveCustomerId: user.flutterwaveCustomerId ?? null,
          })
        );
        await invalidateUserCaches(user.id);
        return "success";
      }
    }
    return "pending";
  }
  return status === "successful" ? "pending" : "failed";
}

interface VerifiedTransaction {
  success: boolean;
  customerId: string;
  email: string | null;
  plan: "FREE" | "PLUS" | "UNLIMITED";
  billingCycle: BillingCycle;
  amount: number;
  currency: string;
}

function failedVerification(): VerifiedTransaction {
  return {
    success: false,
    customerId: "",
    email: null,
    plan: "FREE",
    billingCycle: "MONTHLY",
    amount: 0,
    currency: "NGN",
  };
}

async function verifyTransactionWithFlutterwave(
  txRef: string
): Promise<VerifiedTransaction> {
  const secretKey = process.env.FLUTTERWAVE_SECRET_KEY;
  if (!secretKey) {
    console.warn("FLUTTERWAVE_SECRET_KEY not configured");
    return failedVerification();
  }

  const response = await fetch(
    `${flutterwaveApiBaseUrl()}/v3/transactions/verify_by_reference?tx_ref=${txRef}`,
    {
      headers: {
        Authorization: `Bearer ${secretKey}`,
      },
    }
  );

  if (!response.ok) {
    console.error("Flutterwave verification failed:", response.status);
    return failedVerification();
  }

  const data = await response.json();
  if (data.status !== "success") {
    return failedVerification();
  }

  const amountInSmallestUnit = Math.round(data.data.amount * 100);

  const metaPlan = data.data?.meta?.plan as string | undefined;
  const plan: "FREE" | "PLUS" | "UNLIMITED" =
    metaPlan === "PLUS" || metaPlan === "UNLIMITED"
      ? metaPlan
      : resolvePlanFromAmount(amountInSmallestUnit);

  const metaCycle = data.data?.meta?.cycle as string | undefined;
  const billingCycle: BillingCycle =
    metaCycle === "YEARLY" || metaCycle === "MONTHLY"
      ? metaCycle
      : resolveBillingCycleFromAmount(amountInSmallestUnit);

  const customerEmail = data.data?.customer?.email;

  return {
    success: true,
    customerId: data.data.customer?.id?.toString() ?? "",
    email:
      typeof customerEmail === "string" && customerEmail.length > 0
        ? customerEmail
        : null,
    plan,
    billingCycle,
    amount: amountInSmallestUnit,
    currency: data.data.currency ?? "NGN",
  };
}

export async function initiateDunning(userId: string): Promise<void> {
  const user = await prisma.user.findUniqueOrThrow({
    where: { id: userId },
    select: {
      plan: true,
      dunningStartedAt: true,
      dunningAttempt: true,
    },
  });

  const now = new Date();
  const attempt = (user.dunningAttempt ?? 0) + 1;

  if (attempt > DUNNING_MAX_ATTEMPTS) {
    await prisma.$transaction([
      prisma.user.update({
        where: { id: userId },
        data: {
          plan: "FREE",
          dunningStartedAt: null,
          dunningAttempt: null,
          billingCycle: null,
          subscriptionExpiresAt: null,
          pagesUsedThisPeriod: 0,
          billingPeriodStart: now,
        },
      }),
      prisma.billingAuditLog.create({
        data: {
          userId,
          oldPlan: user.plan,
          newPlan: "FREE",
          eventId: `dunning-downgrade-${userId}-${now.getTime()}`,
        },
      }),
    ]);
    await invalidateUserCaches(userId);
    return;
  }

  await prisma.user.update({
    where: { id: userId },
    data: {
      dunningStartedAt: user.dunningStartedAt ?? now,
      dunningAttempt: attempt,
    },
  });
}

export async function getFlutterwaveCheckoutUrl(
  userId: string,
  plan: string,
  email: string,
  cycle: BillingCycle
): Promise<string | null> {
  const publicKey = process.env.FLUTTERWAVE_PUBLIC_KEY;
  const secretKey = process.env.FLUTTERWAVE_SECRET_KEY;

  if (!publicKey || !secretKey) {
    console.warn("Flutterwave keys not configured");
    return null;
  }

  const tier = plan as keyof typeof PLANS;
  if (tier !== "PLUS" && tier !== "UNLIMITED") return null;

  const amountInSmallestUnit = getPlanPrice(tier, cycle);
  if (amountInSmallestUnit <= 0) return null;

  const paymentPlanId = getPaymentPlanId(tier, cycle);
  if (!paymentPlanId) {
    console.warn(
      `FLUTTERWAVE_PLAN_${tier}_${cycle} is not configured; creating a one-time charge instead of an auto-renewing subscription. Run npm run billing:provision-plans to set up plans.`
    );
  }

  const txRef = `notescan-${userId}-${cycle}-${Date.now()}`;

  const response = await fetch(`${flutterwaveApiBaseUrl()}/v3/payments`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${secretKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      tx_ref: txRef,
      amount: Number((amountInSmallestUnit / 100).toFixed(2)),
      currency: PLANS[tier].currency,
      payment_plan: paymentPlanId ?? undefined,
      redirect_url: `${process.env.NEXT_PUBLIC_APP_URL}/api/billing/callback`,
      customer: { email },
      meta: { userId, plan: tier, cycle },
    }),
  });

  const data = await response.json();
  const link = data.data?.link ?? null;

  // Persist the checkout intent so the redirect callback can resolve the
  // paid plan and apply it immediately when the user returns to the app.
  // Best-effort: a logging/audit failure must never block checkout.
  if (link) {
    try {
      await prisma.paymentLog.create({
        data: {
          userId,
          source: "CHECKOUT_CREATED",
          outcome: "INITIATED",
          txRef,
          amountMinor: amountInSmallestUnit,
          currency: PLANS[tier].currency,
          customerEmail: email,
          decidedPlan: tier,
          billingCycle: cycle,
        },
      });
    } catch (err) {
      console.warn("Failed to record checkout intent; continuing", err);
    }
  }

  return link;
}

/**
 * Ends a user's current paid period. If the user has a queued plan change, the
 * pending plan activates now (fresh full period); otherwise the user is
 * downgraded to FREE. Downgrades never delete any documents or data; they only
 * restrict future usage to Free-tier limits (AGENTS.md Rule 16).
 */
async function downgradeExpiredSubscription(
  userId: string,
  oldPlan: PlanTier
): Promise<void> {
  const pending = await prisma.pendingPlanChange.findUnique({
    where: { userId },
  });
  if (pending) {
    await activatePendingPlanChange(pending, oldPlan);
    return;
  }

  const now = new Date();
  await prisma.$transaction([
    prisma.user.update({
      where: { id: userId },
      data: {
        plan: "FREE",
        pagesUsedThisPeriod: 0,
        billingPeriodStart: now,
        billingCycle: null,
        subscriptionExpiresAt: null,
        subscriptionCancelledAt: null,
        dunningStartedAt: null,
        dunningAttempt: null,
      },
    }),
    prisma.billingAuditLog.create({
      data: {
        userId,
        oldPlan,
        newPlan: "FREE",
        eventId: `subscription-expired-${userId}-${now.getTime()}`,
      },
    }),
  ]);
  await invalidateUserCaches(userId);
}

/**
 * Read-only snapshot of a user's entitlement for display and non-destructive
 * checks. Cached (CACHE_ENTITLEMENT_TTL_MS) and read-through; invalidated by
 * every entitlement-mutating path via invalidateUserCaches. Never used to
 * drive write side effects — enforcePlanExpiry and page-limit enforcement keep
 * their own DB reads. Dates are returned as ISO strings (JSON-serializable).
 */
export interface EntitlementSnapshot {
  plan: PlanTier;
  pagesUsedThisPeriod: number;
  billingPeriodStart: string;
  billingCycle: BillingCycle | null;
  subscriptionExpiresAt: string | null;
  subscriptionCancelledAt: string | null;
}

export async function getEntitlementSnapshot(
  userId: string
): Promise<EntitlementSnapshot> {
  return getOrSet(
    cacheKeys.entitlement(userId),
    CACHE_ENTITLEMENT_TTL_MS,
    async () => {
      const user = await prisma.user.findUniqueOrThrow({
        where: { id: userId },
        select: {
          plan: true,
          pagesUsedThisPeriod: true,
          billingPeriodStart: true,
          billingCycle: true,
          subscriptionExpiresAt: true,
          subscriptionCancelledAt: true,
        },
      });
      return {
        plan: user.plan,
        pagesUsedThisPeriod: user.pagesUsedThisPeriod,
        billingPeriodStart: user.billingPeriodStart.toISOString(),
        billingCycle: user.billingCycle,
        subscriptionExpiresAt: user.subscriptionExpiresAt?.toISOString() ?? null,
        subscriptionCancelledAt:
          user.subscriptionCancelledAt?.toISOString() ?? null,
      };
    }
  );
}

/**
 * Enforces the end-of-billing-period downgrade lazily. Call this wherever a
 * user's current plan is about to be used for entitlement checks (page limits,
 * DOCX export). If the user's paid plan has expired and no dunning retry is in
 * flight, the user is downgraded to FREE on the spot and FREE is returned.
 * A cancelled subscription therefore keeps working until its expiry date.
 */
export async function enforcePlanExpiry(userId: string): Promise<PlanTier> {
  const user = await prisma.user.findUniqueOrThrow({
    where: { id: userId },
    select: {
      plan: true,
      subscriptionExpiresAt: true,
      dunningStartedAt: true,
    },
  });

  if (user.plan === "FREE") return "FREE";
  if (!user.subscriptionExpiresAt) return user.plan;
  if (user.subscriptionExpiresAt <= new Date() && !user.dunningStartedAt) {
    await downgradeExpiredSubscription(userId, user.plan);
    return (await prisma.user.findUniqueOrThrow({
      where: { id: userId },
      select: { plan: true },
    })).plan;
  }
  return user.plan;
}

/**
 * Activates a queued plan change once the current plan's remaining page
 * allowance is about to be exhausted. Called on every upload: if a pending
 * plan exists and this upload would push the user past the current plan's page
 * limit, the pending plan becomes active (fresh period, counter reset) and the
 * upload proceeds under the new plan's limit. Otherwise nothing changes.
 * Returns the effective plan the caller should use for limit checks.
 */
export async function activatePendingPlanAtUsageLimit(
  userId: string,
  incomingCount: number
): Promise<PlanTier> {
  const pending = await prisma.pendingPlanChange.findUnique({
    where: { userId },
  });
  if (!pending) {
    const user = await prisma.user.findUniqueOrThrow({
      where: { id: userId },
      select: { plan: true },
    });
    return user.plan;
  }

  const user = await prisma.user.findUniqueOrThrow({
    where: { id: userId },
    select: { plan: true, pagesUsedThisPeriod: true },
  });

  if (user.pagesUsedThisPeriod + incomingCount <= getPagesLimit(user.plan)) {
    return user.plan;
  }

  await activatePendingPlanChange(pending, user.plan);
  return pending.plan;
}

/**
 * Batch downgrade used by the `expire-subscriptions` background job. Finds
 * every paid plan whose subscription expiry has passed (excluding users still
 * being retried by dunning) and downgrades them to FREE. Returns the number of
 * subscriptions expired.
 */
export async function expireSubscriptions(): Promise<number> {
  const now = new Date();
  const expired = await prisma.user.findMany({
    where: {
      plan: { in: ["PLUS", "UNLIMITED"] },
      subscriptionExpiresAt: { not: null, lte: now },
      dunningStartedAt: null,
    },
    select: { id: true, plan: true },
  });

  for (const user of expired) {
    await downgradeExpiredSubscription(user.id, user.plan);
  }
  return expired.length;
}

export interface CancelSubscriptionResult {
  cancelled: boolean;
  plan: PlanTier;
  expiresAt: Date | null;
}

/**
 * Cancels a user's Flutterwave subscription and marks the local subscription as
 * cancelled. Cancellation is "end of period": the user keeps their paid plan
 * until User.subscriptionExpiresAt, then downgrades to FREE. The Flutterwave
 * recurring charge is cancelled first so the user is never charged again; if
 * that server-side call fails, the cancellation is aborted so the user can
 * retry rather than silently remaining on auto-renewal.
 */
export async function cancelSubscription(
  userId: string
): Promise<CancelSubscriptionResult> {
  const user = await prisma.user.findUniqueOrThrow({
    where: { id: userId },
    select: {
      id: true,
      email: true,
      plan: true,
      billingCycle: true,
      billingPeriodStart: true,
      subscriptionExpiresAt: true,
      subscriptionCancelledAt: true,
      dunningStartedAt: true,
      flutterwaveCustomerId: true,
    },
  });

  if (user.plan === "FREE") {
    return { cancelled: false, plan: "FREE", expiresAt: null };
  }

  const now = new Date();
  if (
    user.subscriptionExpiresAt &&
    user.subscriptionExpiresAt <= now &&
    !user.dunningStartedAt
  ) {
    await downgradeExpiredSubscription(user.id, user.plan);
    return { cancelled: false, plan: "FREE", expiresAt: null };
  }

  if (user.subscriptionCancelledAt) {
    return {
      cancelled: true,
      plan: user.plan,
      expiresAt: user.subscriptionExpiresAt,
    };
  }

  await cancelFlutterwaveSubscriptions(user.email);

  const cycle = user.billingCycle ?? "MONTHLY";
  const expiresAt =
    user.subscriptionExpiresAt ?? addBillingPeriod(cycle, user.billingPeriodStart);

  await prisma.$transaction([
    prisma.user.update({
      where: { id: userId },
      data: {
        subscriptionCancelledAt: now,
        subscriptionExpiresAt: expiresAt,
        dunningStartedAt: null,
        dunningAttempt: null,
      },
    }),
    prisma.billingAuditLog.create({
      data: {
        userId,
        oldPlan: user.plan,
        newPlan: user.plan,
        eventId: `subscription-cancelled-${userId}-${now.getTime()}`,
      },
    }),
    prisma.paymentLog.create({
      data: {
        userId,
        source: "LOCAL_CANCEL",
        outcome: "CANCELLED",
        flutterwaveEventId: `subscription-cancelled-${userId}-${now.getTime()}`,
        reportedStatus: "cancelled",
        customerEmail: user.email,
        flutterwaveCustomerId: user.flutterwaveCustomerId ?? null,
        decidedPlan: user.plan,
        billingCycle: cycle,
        previousPlan: user.plan,
        rawPayload: {
          expiresAt: expiresAt.toISOString(),
          cancelledAt: now.toISOString(),
          initiatedBy: "user",
        },
      },
    }),
  ]);
  await invalidateUserCaches(userId);

  return { cancelled: true, plan: user.plan, expiresAt };
}

/**
 * Cancels every active recurring subscription Flutterwave holds for the user's
 * email so no further renewals are charged. Throws if Flutterwave is
 * unreachable or rejects the call; the caller must not apply the local
 * cancellation when this fails. When Flutterwave has no active subscription for
 * the email (e.g. the original purchase was a one-time charge), cancellation
 * proceeds with nothing to stop.
 */
async function cancelFlutterwaveSubscriptions(
  email: string | null
): Promise<void> {
  const secretKey = process.env.FLUTTERWAVE_SECRET_KEY;
  if (!secretKey) {
    throw new Error("FLUTTERWAVE_SECRET_KEY not configured");
  }
  if (!email) return;

  const listResponse = await fetch(
    `${flutterwaveApiBaseUrl()}/v3/subscriptions?email=${encodeURIComponent(
      email
    )}&status=active`,
    { headers: { Authorization: `Bearer ${secretKey}` } }
  );

  if (!listResponse.ok) {
    throw new Error(
      `Flutterwave subscription lookup failed (HTTP ${listResponse.status})`
    );
  }

  const list = (await listResponse.json()) as {
    status?: string;
    data?: Array<{ id: number; status: string }>;
  };
  if (list.status !== "success") {
    throw new Error("Flutterwave subscription lookup failed");
  }

  const active = (list.data ?? []).filter((s) => s.status !== "cancelled");
  for (const subscription of active) {
    const cancelResponse = await fetch(
      `${flutterwaveApiBaseUrl()}/v3/subscriptions/${subscription.id}/cancel`,
      {
        method: "PUT",
        headers: {
          Authorization: `Bearer ${secretKey}`,
          "Content-Type": "application/json",
        },
      }
    );

    if (!cancelResponse.ok) {
      throw new Error(
        `Flutterwave failed to cancel subscription ${subscription.id} (HTTP ${cancelResponse.status})`
      );
    }
  }
}
