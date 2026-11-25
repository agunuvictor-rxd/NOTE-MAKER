import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { prisma } from "@/server/db";
import { cleanDatabase } from "./helpers";
import { addBillingPeriod } from "@/lib/config";

import {
  cancelSubscription,
  enforcePlanExpiry,
  expireSubscriptions,
  reconcileAndApply,
} from "@/server/billing";

beforeEach(async () => {
  await cleanDatabase(prisma);
  process.env.FLUTTERWAVE_SECRET_KEY = "test-secret-key";
});

afterEach(() => {
  vi.unstubAllGlobals();
  delete process.env.FLUTTERWAVE_SECRET_KEY;
});

const FUTURE = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
const PAST = new Date(Date.now() - 24 * 60 * 60 * 1000);

describe("subscription cancellation (access until plan expiry)", () => {
  it("cancels the Flutterwave subscription and keeps the plan until its expiry", async () => {
    const starter = Date.now();
    const user = await prisma.user.create({
      data: {
        email: `cancel@${starter}.test`,
        plan: "PLUS",
        billingCycle: "MONTHLY",
        billingPeriodStart: new Date(),
        subscriptionExpiresAt: FUTURE,
        authProvider: "credentials",
      },
    });

    vi.stubGlobal(
      "fetch",
      vi.fn((url: string) => {
        const path = String(url);
        if (path.includes("/v3/subscriptions?email=")) {
          return Promise.resolve(
            new Response(
              JSON.stringify({
                status: "success",
                data: [{ id: 4147, status: "active" }],
              })
            )
          );
        }
        if (path.includes("/v3/subscriptions/4147/cancel")) {
          return Promise.resolve(
            new Response(
              JSON.stringify({
                status: "success",
                message: "Subscription cancelled",
                data: { id: 4147, status: "cancelled" },
              })
            )
          );
        }
        return Promise.resolve(
          new Response(JSON.stringify({ status: "error" }), { status: 404 })
        );
      })
    );

    const result = await cancelSubscription(user.id);

    expect(result.cancelled).toBe(true);
    expect(result.plan).toBe("PLUS");
    expect(result.expiresAt?.toISOString()).toBe(FUTURE.toISOString());

    const calls = vi.mocked(fetch).mock.calls.map(([url]) => String(url));
    expect(calls.some((u) => u.includes("/v3/subscriptions?email="))).toBe(
      true
    );
    expect(
      calls.some((u) => u.includes("/v3/subscriptions/4147/cancel"))
    ).toBe(true);

    const updated = await prisma.user.findUniqueOrThrow({
      where: { id: user.id },
    });
    expect(updated.plan).toBe("PLUS");
    expect(updated.subscriptionExpiresAt?.toISOString()).toBe(
      FUTURE.toISOString()
    );
    expect(updated.subscriptionCancelledAt).not.toBeNull();
    expect(
      await prisma.billingAuditLog.count({
        where: { userId: user.id },
      })
    ).toBe(1);
  });

  it("does nothing to a FREE user and never calls Flutterwave", async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);

    const user = await prisma.user.create({
      data: { email: "free@test.dev", plan: "FREE", authProvider: "credentials" },
    });

    const result = await cancelSubscription(user.id);

    expect(result.cancelled).toBe(false);
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(
      await prisma.billingAuditLog.count({ where: { userId: user.id } })
    ).toBe(0);
  });

  it("aborts when Flutterwave rejects the cancellation and leaves the user untouched", async () => {
    const user = await prisma.user.create({
      data: {
        email: "reject@test.dev",
        plan: "UNLIMITED",
        billingPeriodStart: new Date(),
        subscriptionExpiresAt: FUTURE,
        authProvider: "credentials",
      },
    });

    vi.stubGlobal(
      "fetch",
      vi.fn((url: string) => {
        const path = String(url);
        if (path.includes("/v3/subscriptions?email=")) {
          return Promise.resolve(
            new Response(
              JSON.stringify({
                status: "success",
                data: [{ id: 9999, status: "active" }],
              })
            )
          );
        }
        if (path.includes("/v3/subscriptions/9999/cancel")) {
          return Promise.resolve(
            new Response(JSON.stringify({ status: "error" }), {
              status: 500,
            })
          );
        }
        return Promise.resolve(
          new Response(JSON.stringify({ status: "error" }), { status: 404 })
        );
      })
    );

    await expect(cancelSubscription(user.id)).rejects.toThrow();

    const updated = await prisma.user.findUniqueOrThrow({
      where: { id: user.id },
    });
    expect(updated.plan).toBe("UNLIMITED");
    expect(updated.subscriptionCancelledAt).toBeNull();
  });

  it("is idempotent: a second cancel does not touch Flutterwave again", async () => {
    const user = await prisma.user.create({
      data: {
        email: "twice@test.dev",
        plan: "PLUS",
        subscriptionExpiresAt: FUTURE,
        subscriptionCancelledAt: new Date(),
        authProvider: "credentials",
      },
    });

    const result = await cancelSubscription(user.id);

    expect(result.cancelled).toBe(true);
    expect(
      await prisma.billingAuditLog.count({ where: { userId: user.id } })
    ).toBe(0);
  });

  it("computes the expiry from the billing period when none is stored", async () => {
    const started = new Date();
    const user = await prisma.user.create({
      data: {
        email: "nofuture@test.dev",
        plan: "PLUS",
        billingCycle: "YEARLY",
        billingPeriodStart: started,
        authProvider: "credentials",
      },
    });

    vi.stubGlobal(
      "fetch",
      vi.fn((url: string) => {
        const path = String(url);
        if (path.includes("/v3/subscriptions?email=")) {
          return Promise.resolve(
            new Response(
              JSON.stringify({ status: "success", data: [] })
            )
          );
        }
        return Promise.resolve(
          new Response(JSON.stringify({ status: "error" }), { status: 404 })
        );
      })
    );

    const result = await cancelSubscription(user.id);

    expect(result.cancelled).toBe(true);
    expect(result.expiresAt?.getFullYear()).toBe(started.getFullYear() + 1);
  });
});

describe("end-of-period expiry enforcement", () => {
  it("keeps paid access after cancellation until the plan expiry date", async () => {
    const user = await prisma.user.create({
      data: {
        email: "stillactive@test.dev",
        plan: "PLUS",
        subscriptionExpiresAt: FUTURE,
        subscriptionCancelledAt: new Date(),
        authProvider: "credentials",
      },
    });

    const plan = await enforcePlanExpiry(user.id);

    expect(plan).toBe("PLUS");
    const updated = await prisma.user.findUniqueOrThrow({
      where: { id: user.id },
    });
    expect(updated.plan).toBe("PLUS");
    expect(
      await prisma.billingAuditLog.count({ where: { userId: user.id } })
    ).toBe(0);
  });

  it("downgrades to FREE once the cancelled plan expiry has passed", async () => {
    const user = await prisma.user.create({
      data: {
        email: "lapsed@test.dev",
        plan: "PLUS",
        subscriptionExpiresAt: PAST,
        subscriptionCancelledAt: new Date(Date.now() - 48 * 3600 * 1000),
        authProvider: "credentials",
      },
    });

    const plan = await enforcePlanExpiry(user.id);

    expect(plan).toBe("FREE");
    const updated = await prisma.user.findUniqueOrThrow({
      where: { id: user.id },
    });
    expect(updated.plan).toBe("FREE");
    expect(updated.subscriptionExpiresAt).toBeNull();
    expect(
      await prisma.billingAuditLog.count({
        where: { userId: user.id, newPlan: "FREE" },
      })
    ).toBe(1);
  });

  it("does not downgrade while a dunning retry is in flight", async () => {
    const user = await prisma.user.create({
      data: {
        email: "dunninggrace@test.dev",
        plan: "PLUS",
        subscriptionExpiresAt: PAST,
        dunningStartedAt: new Date(),
        authProvider: "credentials",
      },
    });

    const plan = await enforcePlanExpiry(user.id);

    expect(plan).toBe("PLUS");
  });

  it("batch-expires only plans past their expiry that are not mid-dunning", async () => {
    const gone = await prisma.user.create({
      data: {
        email: "gone@test.dev",
        plan: "PLUS",
        subscriptionExpiresAt: PAST,
        subscriptionCancelledAt: new Date(),
        authProvider: "credentials",
      },
    });
    await prisma.user.create({
      data: {
        email: "protected@test.dev",
        plan: "UNLIMITED",
        subscriptionExpiresAt: PAST,
        dunningStartedAt: new Date(),
        authProvider: "credentials",
      },
    });
    const notYet = await prisma.user.create({
      data: {
        email: "futuredate@test.dev",
        plan: "PLUS",
        subscriptionExpiresAt: FUTURE,
        authProvider: "credentials",
      },
    });

    const expired = await expireSubscriptions();

    expect(expired).toBe(1);
    expect(
      (await prisma.user.findUniqueOrThrow({ where: { id: gone.id } })).plan
    ).toBe("FREE");
    expect(
      (await prisma.user.findUniqueOrThrow({ where: { id: notYet.id } })).plan
    ).toBe("PLUS");
  });

  it("downgrading at expiry never deletes documents", async () => {
    const user = await prisma.user.create({
      data: {
        email: "keepsdocs@test.dev",
        plan: "PLUS",
        subscriptionExpiresAt: PAST,
        authProvider: "credentials",
        documents: {
          create: [{ title: "My notes" }],
        },
      },
    });

    await enforcePlanExpiry(user.id);

    const documents = await prisma.document.count({
      where: { userId: user.id },
    });
    expect(documents).toBe(1);
  });
});

describe("subscription.cancelled webhook", () => {
  it("records the cancellation without starting dunning or downgrading", async () => {
    const user = await prisma.user.create({
      data: {
        email: "webhookcancel@test.dev",
        plan: "PLUS",
        flutterwaveCustomerId: "cus_cancel_1",
        subscriptionExpiresAt: addBillingPeriod("MONTHLY", new Date()),
        authProvider: "credentials",
      },
    });

    await reconcileAndApply({
      id: "evt-cancel-1",
      tx_ref: "tx-cancel-1",
      event: "subscription.cancelled",
      data: {
        id: "sub-1",
        tx_ref: "tx-cancel-1",
        amount: 9500,
        currency: "NGN",
        status: "cancelled",
        customer: { id: "cus_cancel_1", email: user.email },
      },
    });

    const updated = await prisma.user.findUniqueOrThrow({
      where: { id: user.id },
    });
    expect(updated.plan).toBe("PLUS");
    expect(updated.subscriptionCancelledAt).not.toBeNull();
    expect(updated.dunningAttempt).toBeNull();
    expect(
      await prisma.billingAuditLog.count({ where: { userId: user.id } })
    ).toBe(1);
    expect(await prisma.processedBillingEvent.count()).toBe(1);
  });

  it("is idempotent for the same cancelled event", async () => {
    const user = await prisma.user.create({
      data: {
        email: "webhookcancel2@test.dev",
        plan: "PLUS",
        authProvider: "credentials",
      },
    });

    const event = {
      id: "evt-cancel-2",
      tx_ref: "tx-cancel-2",
      event: "subscription.cancelled" as const,
      data: { id: "sub-2", tx_ref: "tx-cancel-2", customer: { email: user.email } },
    };

    await reconcileAndApply(event);
    await reconcileAndApply(event);

    expect(await prisma.processedBillingEvent.count()).toBe(1);
    expect(
      await prisma.billingAuditLog.count({ where: { userId: user.id } })
    ).toBe(1);
  });
});

describe("payment logging (cancellation paths)", () => {
  it("logs a CANCELLED entry from the subscription.cancelled webhook", async () => {
    const user = await prisma.user.create({
      data: {
        email: "log-webcancel@test.dev",
        plan: "UNLIMITED",
        billingCycle: "MONTHLY",
        flutterwaveCustomerId: "cus_webcan",
        authProvider: "credentials",
      },
    });

    await reconcileAndApply({
      id: "evt-cancel-log-1",
      tx_ref: "tx-cancel-log-1",
      event: "subscription.cancelled",
      data: {
        id: "sub-log-1",
        tx_ref: "tx-cancel-log-1",
        amount: 175000,
        currency: "NGN",
        status: "cancelled",
        customer: { id: "cus_webcan", email: user.email },
      },
    });

    const log = await prisma.paymentLog.findFirstOrThrow({
      where: { userId: user.id },
    });
    expect(log.source).toBe("WEBHOOK");
    expect(log.outcome).toBe("CANCELLED");
    expect(log.flutterwaveEventId).toBe("evt-cancel-log-1");
    expect(log.txRef).toBe("tx-cancel-log-1");
    expect(log.reportedStatus).toBe("cancelled");
    expect(log.verificationStatus).toBe("NOT_VERIFIED");
    expect(log.amountMinor).toBe(17500000);
    expect(log.currency).toBe("NGN");
    expect(log.customerEmail).toBe("log-webcancel@test.dev");
    expect(log.flutterwaveCustomerId).toBe("cus_webcan");
    expect(log.decidedPlan).toBe("UNLIMITED");
    expect(log.billingCycle).toBe("MONTHLY");
    expect(log.rawPayload).toMatchObject({ event: "subscription.cancelled" });
  });

  it("logs a LOCAL_CANCEL entry when the user cancels from the account page", async () => {
    const user = await prisma.user.create({
      data: {
        email: "log-localcan@test.dev",
        plan: "PLUS",
        billingCycle: "MONTHLY",
        billingPeriodStart: new Date(),
        subscriptionExpiresAt: FUTURE,
        flutterwaveCustomerId: "cus_localcan",
        authProvider: "credentials",
      },
    });

    vi.stubGlobal(
      "fetch",
      vi.fn((url: string) => {
        const path = String(url);
        if (path.includes("/v3/subscriptions?email=")) {
          return Promise.resolve(
            new Response(
              JSON.stringify({
                status: "success",
                data: [{ id: 77, status: "active" }],
              })
            )
          );
        }
        if (path.includes("/v3/subscriptions/77/cancel")) {
          return Promise.resolve(
            new Response(
              JSON.stringify({
                status: "success",
                message: "Subscription cancelled",
                data: { id: 77, status: "cancelled" },
              })
            )
          );
        }
        return Promise.resolve(
          new Response(JSON.stringify({ status: "error" }), { status: 404 })
        );
      })
    );

    const result = await cancelSubscription(user.id);
    expect(result.cancelled).toBe(true);

    const log = await prisma.paymentLog.findFirstOrThrow({
      where: { userId: user.id },
    });
    expect(log.source).toBe("LOCAL_CANCEL");
    expect(log.outcome).toBe("CANCELLED");
    expect(log.customerEmail).toBe("log-localcan@test.dev");
    expect(log.flutterwaveCustomerId).toBe("cus_localcan");
    expect(log.decidedPlan).toBe("PLUS");
    expect(log.previousPlan).toBe("PLUS");
    expect(log.billingCycle).toBe("MONTHLY");
    expect(log.reportedStatus).toBe("cancelled");
    expect(log.flutterwaveEventId).toContain("subscription-cancelled-");
    expect(log.rawPayload).toEqual({
      expiresAt: expect.any(String),
      cancelledAt: expect.any(String),
      initiatedBy: "user",
    });
  });

  it("logs nothing for a FREE user who has no subscription to cancel", async () => {
    const user = await prisma.user.create({
      data: { email: "log-free@test.dev", plan: "FREE", authProvider: "credentials" },
    });

    const result = await cancelSubscription(user.id);

    expect(result.cancelled).toBe(false);
    expect(await prisma.paymentLog.count({ where: { userId: user.id } })).toBe(0);
  });
});