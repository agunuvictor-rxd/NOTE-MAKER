import { prisma } from "@/server/db";
import { getPlanPrice, PLANS, type BillingCycle } from "@/lib/config";

const secretHash = process.env.FLUTTERWAVE_SECRET_HASH;
const DUNNING_MAX_ATTEMPTS = 3;

export function verifyWebhookHash(header: string | null): boolean {
  if (!secretHash) {
    console.warn("FLUTTERWAVE_SECRET_HASH not configured");
    return false;
  }
  return !!header && header === secretHash;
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

export async function reconcileAndApply(event: FlutterwaveEvent): Promise<void> {
  const existingEvent = await prisma.processedBillingEvent.findUnique({
    where: { eventId: event.id },
  });
  if (existingEvent) return;

  const verified = await verifyTransactionWithFlutterwave(event.tx_ref);
  if (!verified.success) {
    await prisma.processedBillingEvent.create({ data: { eventId: event.id } });
    return;
  }

  const user = await prisma.user.findFirst({
    where: { flutterwaveCustomerId: verified.customerId },
  });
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

interface VerifiedTransaction {
  success: boolean;
  customerId: string;
  plan: "FREE" | "PLUS" | "UNLIMITED";
  amount: number;
  currency: string;
}

async function verifyTransactionWithFlutterwave(
  txRef: string
): Promise<VerifiedTransaction> {
  const secretKey = process.env.FLUTTERWAVE_SECRET_KEY;
  if (!secretKey) {
    console.warn("FLUTTERWAVE_SECRET_KEY not configured");
    return { success: false, customerId: "", plan: "FREE", amount: 0, currency: "USD" };
  }

  const response = await fetch(
    `https://api.flutterwave.com/v3/transactions/verify_by_reference?tx_ref=${txRef}`,
    {
      headers: {
        Authorization: `Bearer ${secretKey}`,
      },
    }
  );

  if (!response.ok) {
    console.error("Flutterwave verification failed:", response.status);
    return { success: false, customerId: "", plan: "FREE", amount: 0, currency: "USD" };
  }

  const data = await response.json();
  if (data.status !== "success") {
    return { success: false, customerId: "", plan: "FREE", amount: 0, currency: "USD" };
  }

  const amountInSmallestUnit = Math.round(data.data.amount * 100);

  let plan: "FREE" | "PLUS" | "UNLIMITED" = "FREE";
  const metaPlan = data.data?.meta?.plan as string | undefined;
  if (metaPlan && (metaPlan === "PLUS" || metaPlan === "UNLIMITED")) {
    plan = metaPlan;
  } else if (amountInSmallestUnit >= 1299) {
    plan = "UNLIMITED";
  } else if (amountInSmallestUnit >= 699) {
    plan = "PLUS";
  }

  return {
    success: true,
    customerId: data.data.customer?.id?.toString() ?? "",
    plan,
    amount: amountInSmallestUnit,
    currency: data.data.currency ?? "USD",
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

  const response = await fetch("https://api.flutterwave.com/v3/payments", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${secretKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      tx_ref: `notescan-${userId}-${cycle}-${Date.now()}`,
      amount: amountInSmallestUnit / 100,
      currency: "USD",
      redirect_url: `${process.env.NEXT_PUBLIC_APP_URL}/account`,
      customer: { email },
      meta: { userId, plan: tier, cycle },
    }),
  });

  const data = await response.json();
  return data.data?.link ?? null;
}
