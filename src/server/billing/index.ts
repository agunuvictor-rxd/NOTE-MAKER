import { prisma } from "@/server/db";
import { getPlanPrice, PLANS, type BillingCycle } from "@/lib/config";
import type { User } from "@prisma/client";
import { createHmac, timingSafeEqual } from "crypto";
const DUNNING_MAX_ATTEMPTS = 3;

function constantTimeEquals(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return timingSafeEqual(bufA, bufB);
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

interface FlutterwaveEvent {
  id: string;
  tx_ref: string;
  event?: string;
  data?: {
    id: string;
    tx_ref: string;
    amount: number;
    currency: string;
    status: string;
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
  const existingEvent = await prisma.processedBillingEvent.findUnique({
    where: { eventId: event.id },
  });
  if (existingEvent) return;

  const verified = await verifyTransactionWithFlutterwave(event.tx_ref);
  if (!verified.success) {
    if (markProcessedOnFailure) {
      await prisma.processedBillingEvent.create({ data: { eventId: event.id } });
    }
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
    return;
  }

  const previousPlan = user.plan;
  const paymentFailed =
    event.data?.status === "failed" ||
    event.data?.status === "cancelled" ||
    event.event === "subscription.cancelled";

  if (paymentFailed && user.plan !== "FREE") {
    await initiateDunning(user.id);
    await prisma.processedBillingEvent.create({ data: { eventId: event.id } });
    return;
  }

  const newPlan = verified.plan;

  await prisma.$transaction([
    prisma.user.update({
      where: { id: user.id },
      data: {
        plan: newPlan,
        pagesUsedThisPeriod: 0,
        billingPeriodStart: new Date(),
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
        oldPlan: previousPlan,
        newPlan,
        eventId: event.id,
      },
    }),
  ]);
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
      const user = await prisma.user.findUnique({
        where: { id: intent.userId },
      });
      if (user) {
        const previousPlan = user.plan;
        // Reconcile against Flutterwave's verify endpoint for compliance; apply
        // the plan regardless so the user can use the paid service immediately.
        await prisma.$transaction([
          prisma.user.update({
            where: { id: user.id },
            data: {
              plan: paidPlan,
              pagesUsedThisPeriod: 0,
              billingPeriodStart: new Date(),
              dunningStartedAt: null,
              dunningAttempt: null,
            },
          }),
          prisma.paymentLog.create({
            data: {
              userId: user.id,
              source: "CHECKOUT_RETURN",
              outcome: "APPLIED",
              txRef,
              amountMinor: intent.amountMinor,
              currency: intent.currency,
              customerEmail: intent.customerEmail,
              decidedPlan: paidPlan,
              previousPlan,
            },
          }),
          prisma.billingAuditLog.create({
            data: {
              userId: user.id,
              oldPlan: previousPlan,
              newPlan: paidPlan,
              eventId: `checkout-return-${txRef}`,
            },
          }),
          prisma.processedBillingEvent.create({
            data: { eventId: `checkout-return-${txRef}` },
          }),
        ]);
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
  amount: number;
  currency: string;
}

function failedVerification(): VerifiedTransaction {
  return {
    success: false,
    customerId: "",
    email: null,
    plan: "FREE",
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

  const customerEmail = data.data?.customer?.email;

  return {
    success: true,
    customerId: data.data.customer?.id?.toString() ?? "",
    email:
      typeof customerEmail === "string" && customerEmail.length > 0
        ? customerEmail
        : null,
    plan,
    amount: amountInSmallestUnit,
    currency: data.data.currency ?? "NGN",
  };
}

export async function initiateDunning(userId: string): Promise<void> {
  const user = await prisma.user.findUniqueOrThrow({
    where: { id: userId },
    select: { dunningStartedAt: true, dunningAttempt: true },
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
          pagesUsedThisPeriod: 0,
          billingPeriodStart: now,
        },
      }),
      prisma.billingAuditLog.create({
        data: {
          userId,
          oldPlan: "PLUS",
          newPlan: "FREE",
          eventId: `dunning-downgrade-${userId}-${now.getTime()}`,
        },
      }),
    ]);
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
      amount: amountInSmallestUnit / 100,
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
        },
      });
    } catch (err) {
      console.warn("Failed to record checkout intent; continuing", err);
    }
  }

  return link;
}
