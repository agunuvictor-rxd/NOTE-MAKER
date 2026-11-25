import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { createHmac } from "crypto";
import { prisma } from "@/server/db";
import { cleanDatabase } from "./helpers";
import { TEST_FLUTTERWAVE_SECRET_HASH } from "./test-env";

import {
  verifyWebhookRequest,
  reconcileAndApply,
  reconcileCheckoutReturn,
  initiateDunning,
  getFlutterwaveCheckoutUrl,
  resolvePlanFromAmount,
  activatePendingPlanAtUsageLimit,
  enforcePlanExpiry,
  getEntitlementSnapshot,
} from "@/server/billing";
import { resetCacheState } from "@/server/cache";
import { PLANS, getPagesLimit, getPlanPrice, formatPrice } from "@/lib/config";

beforeEach(async () => {
  await cleanDatabase(prisma);
  await resetCacheState();
});

describe("Flutterwave webhook signature verification", () => {
  const rawBody = JSON.stringify({ event: "charge.completed", data: {} });

  it("accepts a matching verif-hash (v3 scheme)", () => {
    expect(
      verifyWebhookRequest(TEST_FLUTTERWAVE_SECRET_HASH, null, rawBody)
    ).toBe(true);
  });

  it("rejects a mismatched verif-hash", () => {
    expect(verifyWebhookRequest("attacker-hash", null, rawBody)).toBe(false);
  });

  it("accepts a valid flutterwave-signature HMAC (v4 scheme)", () => {
    const signature = createHmac("sha256", TEST_FLUTTERWAVE_SECRET_HASH)
      .update(rawBody)
      .digest("base64");
    expect(verifyWebhookRequest(null, signature, rawBody)).toBe(true);
  });

  it("rejects an invalid flutterwave-signature HMAC", () => {
    expect(verifyWebhookRequest(null, "bm90LXZhbGlkLWhtYWM=", rawBody)).toBe(
      false
    );
  });

  it("rejects a request with no signature header at all", () => {
    expect(verifyWebhookRequest(null, null, rawBody)).toBe(false);
  });

  it("rejects when no hash is configured", async () => {
    vi.resetModules();
    delete process.env.FLUTTERWAVE_SECRET_HASH;
    const { verifyWebhookRequest: verifyWithoutConfig } = await import(
      "@/server/billing"
    );
    expect(verifyWithoutConfig("anything", null, rawBody)).toBe(false);
    process.env.FLUTTERWAVE_SECRET_HASH = TEST_FLUTTERWAVE_SECRET_HASH;
  });
});

describe("plan pricing integrity (no decimal money)", () => {
  it("stores every amount as a whole integer in the smallest currency unit", () => {
    for (const plan of Object.values(PLANS)) {
      expect(Number.isInteger(plan.monthlyPrice)).toBe(true);
      expect(Number.isInteger(plan.yearlyPrice)).toBe(true);
      expect(plan.monthlyPrice).toBeGreaterThanOrEqual(0);
      expect(plan.yearlyPrice).toBeGreaterThanOrEqual(0);
    }
  });

  it("returns integer prices per cycle", () => {
    expect(getPlanPrice("PLUS", "MONTHLY")).toBe(950000);
    expect(getPlanPrice("PLUS", "YEARLY")).toBe(8000000);
    expect(getPlanPrice("UNLIMITED", "MONTHLY")).toBe(1750000);
  });

  it("enforces the unlimited soft cap as a finite number, not infinity", () => {
    expect(Number.isFinite(PLANS.UNLIMITED.pagesPerMonth)).toBe(true);
    expect(PLANS.UNLIMITED.pagesPerMonth).toBe(1000);
    expect(PLANS.FREE.pagesPerMonth).toBe(20);
    expect(PLANS.PLUS.pagesPerMonth).toBe(150);
  });

  it("exposes page limits through getPagesLimit", () => {
    expect(getPagesLimit("FREE")).toBe(20);
    expect(getPagesLimit("PLUS")).toBe(150);
    expect(getPagesLimit("UNLIMITED")).toBe(1000);
  });

  it("formats prices in naira for display", () => {
    expect(formatPrice(950000)).toBe("₦9,500");
    expect(formatPrice(15000000)).toBe("₦150,000");
    expect(formatPrice(0)).toBe("Free");
  });
});

describe("checkout URL generation", () => {
  it("sends the amount in major currency units (naira) with NGN", async () => {
    process.env.FLUTTERWAVE_PUBLIC_KEY = "test-pub-key";
    process.env.FLUTTERWAVE_SECRET_KEY = "test-secret-key";
    process.env.NEXT_PUBLIC_APP_URL = "https://notescan.test";

    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({ status: "success", data: { link: "https://checkout.example/link" } })
        )
      )
    );

    const url = await getFlutterwaveCheckoutUrl(
      "user-1",
      "PLUS",
      "checkout@test.dev",
      "MONTHLY"
    );

    expect(url).toBe("https://checkout.example/link");

    const [requestUrl, init] = vi.mocked(fetch).mock.calls[0];
    expect(String(requestUrl)).toContain("/v3/payments");
    const body = JSON.parse(init?.body as string);
    expect(body.amount).toBe(9500);
    expect(body.currency).toBe("NGN");
    expect(body.redirect_url).toBe(
      "https://notescan.test/api/billing/callback"
    );

    vi.unstubAllGlobals();
    delete process.env.FLUTTERWAVE_PUBLIC_KEY;
    delete process.env.FLUTTERWAVE_SECRET_KEY;
    delete process.env.NEXT_PUBLIC_APP_URL;
  });

  it("returns null when keys are not configured", async () => {
    delete process.env.FLUTTERWAVE_PUBLIC_KEY;
    delete process.env.FLUTTERWAVE_SECRET_KEY;
    await expect(
      getFlutterwaveCheckoutUrl("user-1", "PLUS", "checkout@test.dev", "MONTHLY")
    ).resolves.toBeNull();
  });
});

describe("dunning flow", () => {
  it(
    "increments attempts and downgrades to FREE after the final retry",
    async () => {
      const user = await prisma.user.create({
        data: { email: "dunning@test.dev", plan: "PLUS", authProvider: "credentials" },
      });
      await initiateDunning(user.id);
      await initiateDunning(user.id);
      await initiateDunning(user.id);

      let updated = await prisma.user.findUniqueOrThrow({ where: { id: user.id } });
      expect(updated.dunningAttempt).toBe(3);
      expect(updated.plan).toBe("PLUS");

      await initiateDunning(user.id);

      updated = await prisma.user.findUniqueOrThrow({ where: { id: user.id } });
      expect(updated.plan).toBe("FREE");
      expect(updated.dunningAttempt).toBeNull();
      expect(
        await prisma.billingAuditLog.count({
          where: { userId: user.id, newPlan: "FREE" },
        })
      ).toBe(1);
    },
    15_000
  );
});

describe("webhook reconciliation", () => {
  const baseEvent = {
    id: "evt-100",
    tx_ref: "tx-100",
    data: { id: "100", tx_ref: "tx-100", amount: 9500, currency: "NGN", status: "successful" },
  };

  it("records an event and is idempotent when verification is unavailable", async () => {
    delete process.env.FLUTTERWAVE_SECRET_KEY;

    await reconcileAndApply(baseEvent);
    await reconcileAndApply(baseEvent);

    expect(await prisma.processedBillingEvent.count()).toBe(1);
  });

  it("allows retries when verification fails and failure marking is disabled (checkout return flow)", async () => {
    delete process.env.FLUTTERWAVE_SECRET_KEY;
    const returnEvent = { id: "redirect-tx-400", tx_ref: "tx-400" };

    await reconcileAndApply(returnEvent, { markProcessedOnFailure: false });
    await reconcileAndApply(returnEvent, { markProcessedOnFailure: false });

    expect(await prisma.processedBillingEvent.count()).toBe(0);

    await reconcileAndApply(returnEvent);

    expect(await prisma.processedBillingEvent.count()).toBe(1);
  });

  it("applies a successful payment: updates plan and writes an audit log", async () => {
    process.env.FLUTTERWAVE_SECRET_KEY = "test-secret-key";
    const user = await prisma.user.create({
      data: {
        email: "pay@test.dev",
        plan: "FREE",
        flutterwaveCustomerId: "cus_1",
        authProvider: "credentials",
      },
    });

    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            status: "success",
            data: {
              amount: 9500,
              currency: "NGN",
              status: "successful",
              customer: { id: "cus_1" },
              meta: { plan: "PLUS" },
            },
          })
        )
      )
    );

    await reconcileAndApply(baseEvent);

    const updated = await prisma.user.findUniqueOrThrow({ where: { id: user.id } });
    expect(updated.plan).toBe("PLUS");
    expect(updated.pagesUsedThisPeriod).toBe(0);
    expect(
      await prisma.billingAuditLog.count({ where: { userId: user.id, newPlan: "PLUS" } })
    ).toBe(1);
    expect(await prisma.processedBillingEvent.count()).toBe(1);
    vi.unstubAllGlobals();
  });

  it("starts dunning when the payment failed", async () => {
    process.env.FLUTTERWAVE_SECRET_KEY = "test-secret-key";
    const user = await prisma.user.create({
      data: {
        email: "fail@test.dev",
        plan: "PLUS",
        flutterwaveCustomerId: "cus_2",
        authProvider: "credentials",
      },
    });

    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            status: "success",
            data: {
              amount: 9500,
              currency: "NGN",
              status: "successful",
              customer: { id: "cus_2" },
              meta: { plan: "PLUS" },
            },
          })
        )
      )
    );

    await reconcileAndApply({
      id: "evt-101",
      tx_ref: "tx-101",
      data: { id: "101", tx_ref: "tx-101", amount: 9500, currency: "NGN", status: "failed" },
    });

    const updated = await prisma.user.findUniqueOrThrow({ where: { id: user.id } });
    expect(updated.plan).toBe("PLUS");
    expect(updated.dunningAttempt).toBe(1);
    vi.unstubAllGlobals();
  });
});

describe("plan resolution from verified amounts", () => {
  it("maps exact configured prices to their tiers across both cycles", () => {
    expect(resolvePlanFromAmount(getPlanPrice("PLUS", "MONTHLY"))).toBe("PLUS");
    expect(resolvePlanFromAmount(getPlanPrice("PLUS", "YEARLY"))).toBe("PLUS");
    expect(resolvePlanFromAmount(getPlanPrice("UNLIMITED", "MONTHLY"))).toBe("UNLIMITED");
    expect(resolvePlanFromAmount(getPlanPrice("UNLIMITED", "YEARLY"))).toBe("UNLIMITED");
  });

  it("returns FREE for amounts that match no configured price", () => {
    expect(resolvePlanFromAmount(999999)).toBe("FREE");
    expect(resolvePlanFromAmount(0)).toBe("FREE");
  });
});

describe("subscription checkout", () => {
  beforeEach(() => {
    process.env.FLUTTERWAVE_PUBLIC_KEY = "test-pub-key";
    process.env.FLUTTERWAVE_SECRET_KEY = "test-secret-key";
    process.env.NEXT_PUBLIC_APP_URL = "https://notescan.test";
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    delete process.env.FLUTTERWAVE_PUBLIC_KEY;
    delete process.env.FLUTTERWAVE_SECRET_KEY;
    delete process.env.NEXT_PUBLIC_APP_URL;
    delete process.env.FLUTTERWAVE_PLAN_PLUS_MONTHLY;
  });

  function stubCheckoutLink() {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({ status: "success", data: { link: "https://checkout.example/sub" } })
        )
      )
    );
  }

  it("attaches the configured payment plan for auto-renewal", async () => {
    process.env.FLUTTERWAVE_PLAN_PLUS_MONTHLY = "4321";
    stubCheckoutLink();

    const url = await getFlutterwaveCheckoutUrl(
      "user-9",
      "PLUS",
      "sub@test.dev",
      "MONTHLY"
    );

    expect(url).toBe("https://checkout.example/sub");
    const [, init] = vi.mocked(fetch).mock.calls[0];
    const body = JSON.parse(init?.body as string);
    expect(body.payment_plan).toBe(4321);
    expect(body.amount).toBe(9500);
    expect(body.currency).toBe("NGN");
    expect(body.meta.plan).toBe("PLUS");
    expect(body.meta.cycle).toBe("MONTHLY");
  });

  it("falls back to a one-time charge when no payment plan is configured", async () => {
    delete process.env.FLUTTERWAVE_PLAN_PLUS_MONTHLY;
    stubCheckoutLink();

    const url = await getFlutterwaveCheckoutUrl(
      "user-9",
      "PLUS",
      "sub@test.dev",
      "MONTHLY"
    );

    expect(url).toBe("https://checkout.example/sub");
    const [, init] = vi.mocked(fetch).mock.calls[0];
    const body = JSON.parse(init?.body as string);
    expect(body.payment_plan).toBeUndefined();
  });

  it("targets the server-side v3 API host for checkout", async () => {
    process.env.FLUTTERWAVE_API_BASE_URL =
      "https://api.flutterwave.com";
    stubCheckoutLink();

    await getFlutterwaveCheckoutUrl(
      "user-10",
      "PLUS",
      "base@test.dev",
      "YEARLY"
    );

    const [requestUrl] = vi.mocked(fetch).mock.calls[0];
    expect(String(requestUrl)).toBe(
      "https://api.flutterwave.com/v3/payments"
    );
    delete process.env.FLUTTERWAVE_API_BASE_URL;
  });
});

describe("reconciliation customer linkage", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    delete process.env.FLUTTERWAVE_SECRET_KEY;
  });

  it("resolves the user by verified email and persists the flutterwave customer id on first payment", async () => {
    process.env.FLUTTERWAVE_SECRET_KEY = "test-secret-key";
    const user = await prisma.user.create({
      data: { email: "link@test.dev", plan: "FREE", authProvider: "credentials" },
    });

    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            status: "success",
            data: {
              amount: 9500,
              currency: "NGN",
              status: "successful",
              customer: { id: "cus_77", email: "link@test.dev" },
              meta: { plan: "PLUS" },
            },
          })
        )
      )
    );

    await reconcileAndApply({
      id: "evt-300",
      tx_ref: "tx-300",
      data: { id: "300", tx_ref: "tx-300", amount: 9500, currency: "NGN", status: "successful" },
    });

    const updated = await prisma.user.findUniqueOrThrow({ where: { id: user.id } });
    expect(updated.flutterwaveCustomerId).toBe("cus_77");
    expect(updated.plan).toBe("PLUS");
    expect(await prisma.processedBillingEvent.count()).toBe(1);
  });

  it("classifies a yearly Plus renewal as Plus even though it exceeds the Unlimited monthly price", async () => {
    process.env.FLUTTERWAVE_SECRET_KEY = "test-secret-key";
    const user = await prisma.user.create({
      data: {
        email: "yearly@test.dev",
        plan: "PLUS",
        flutterwaveCustomerId: "cus_88",
        authProvider: "credentials",
      },
    });

    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            status: "success",
            data: {
              amount: 80000,
              currency: "NGN",
              status: "successful",
              customer: { id: "cus_88", email: "yearly@test.dev" },
            },
          })
        )
      )
    );

    await reconcileAndApply({
      id: "evt-301",
      tx_ref: "tx-301",
      data: { id: "301", tx_ref: "tx-301", amount: 80000, currency: "NGN", status: "successful" },
    });

    const updated = await prisma.user.findUniqueOrThrow({ where: { id: user.id } });
    expect(updated.plan).toBe("PLUS");
    expect(updated.plan).not.toBe("UNLIMITED");
  });
});

describe("checkout intent + browser return reflection", () => {
  it("records a checkout intent so the redirect callback can apply the plan", async () => {
    process.env.FLUTTERWAVE_PUBLIC_KEY = "test-pub-key";
    process.env.FLUTTERWAVE_SECRET_KEY = "test-secret-key";
    process.env.NEXT_PUBLIC_APP_URL = "https://notescan.test";

    const user = await prisma.user.create({
      data: {
        email: "intent@test.dev",
        plan: "FREE",
        authProvider: "credentials",
      },
    });

    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            status: "success",
            data: { link: "https://checkout.example/intent" },
          })
        )
      )
    );

    await getFlutterwaveCheckoutUrl(user.id, "PLUS", user.email, "MONTHLY");

    const intents = await prisma.paymentLog.findMany({
      where: { userId: user.id, source: "CHECKOUT_CREATED" },
    });
    expect(intents.length).toBe(1);
    expect(intents[0].decidedPlan).toBe("PLUS");
    expect(intents[0].outcome).toBe("INITIATED");
    expect(intents[0].txRef).toMatch(/^notescan-/);

    vi.unstubAllGlobals();
    delete process.env.FLUTTERWAVE_PUBLIC_KEY;
    delete process.env.FLUTTERWAVE_SECRET_KEY;
    delete process.env.NEXT_PUBLIC_APP_URL;
  });

  it("applies the paid plan immediately when the user returns from checkout", async () => {
    const user = await prisma.user.create({
      data: {
        email: "return2@test.dev",
        plan: "FREE",
        authProvider: "credentials",
      },
    });

    const txRef = `notescan-return-${Date.now()}`;
    const intent = await prisma.paymentLog.create({
      data: {
        userId: user.id,
        source: "CHECKOUT_CREATED",
        outcome: "INITIATED",
        txRef,
        amountMinor: 950000,
        currency: "NGN",
        decidedPlan: "PLUS",
      },
    });

    const result = await reconcileCheckoutReturn(
      intent.txRef!,
      "successful"
    );

    expect(result).toBe("success");
    const updated = await prisma.user.findUniqueOrThrow({ where: { id: user.id } });
    expect(updated.plan).toBe("PLUS");
    expect(updated.pagesUsedThisPeriod).toBe(0);
    expect(
      await prisma.billingAuditLog.count({
        where: { userId: user.id, newPlan: "PLUS" },
      })
    ).toBe(1);
  });

  it("does not change the plan when the payment was not successful", async () => {
    const user = await prisma.user.create({
      data: {
        email: "failed-return@test.dev",
        plan: "FREE",
        authProvider: "credentials",
      },
    });

    const intent = await prisma.paymentLog.create({
      data: {
        userId: user.id,
        source: "CHECKOUT_CREATED",
        outcome: "INITIATED",
        txRef: "notescan-failed-1",
        decidedPlan: "PLUS",
      },
    });

    const result = await reconcileCheckoutReturn(intent.txRef!, "cancelled");

    expect(result).toBe("failed");
    const updated = await prisma.user.findUniqueOrThrow({ where: { id: user.id } });
    expect(updated.plan).toBe("FREE");
  });
});

describe("payment logging (webhook paths)", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    delete process.env.FLUTTERWAVE_SECRET_KEY;
  });

  it("logs an APPLIED payment with full details on a successful webhook", async () => {
    process.env.FLUTTERWAVE_SECRET_KEY = "test-secret-key";
    const user = await prisma.user.create({
      data: {
        email: "log-applied@test.dev",
        plan: "FREE",
        flutterwaveCustomerId: "cus_log_1",
        authProvider: "credentials",
      },
    });

    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            status: "success",
            data: {
              amount: 9500,
              currency: "NGN",
              status: "successful",
              customer: { id: "cus_log_1", email: "log-applied@test.dev" },
              meta: { plan: "PLUS", cycle: "MONTHLY" },
            },
          })
        )
      )
    );

    await reconcileAndApply({
      id: "evt-log-1",
      tx_ref: "tx-log-1",
      data: { id: "501", tx_ref: "tx-log-1", amount: 9500, currency: "NGN", status: "successful" },
    });

    const logs = await prisma.paymentLog.findMany({ where: { userId: user.id } });
    expect(logs.length).toBe(1);
    expect(logs[0].source).toBe("WEBHOOK");
    expect(logs[0].outcome).toBe("APPLIED");
    expect(logs[0].flutterwaveEventId).toBe("evt-log-1");
    expect(logs[0].txRef).toBe("tx-log-1");
    expect(logs[0].flutterwaveTransactionId).toBe("501");
    expect(logs[0].reportedStatus).toBe("successful");
    expect(logs[0].verificationStatus).toBe("VERIFIED");
    expect(logs[0].amountMinor).toBe(950000);
    expect(logs[0].currency).toBe("NGN");
    expect(logs[0].customerEmail).toBe("log-applied@test.dev");
    expect(logs[0].flutterwaveCustomerId).toBe("cus_log_1");
    expect(logs[0].decidedPlan).toBe("PLUS");
    expect(logs[0].billingCycle).toBe("MONTHLY");
    expect(logs[0].previousPlan).toBe("FREE");
    expect(logs[0].rawPayload).not.toBeNull();
  });

  it("logs a DUPLICATE outcome when the same event is replayed", async () => {
    process.env.FLUTTERWAVE_SECRET_KEY = "test-secret-key";
    await prisma.processedBillingEvent.create({ data: { eventId: "evt-dup-1" } });

    await reconcileAndApply({
      id: "evt-dup-1",
      tx_ref: "tx-dup-1",
      data: { id: "602", tx_ref: "tx-dup-1", amount: 17500, currency: "NGN", status: "successful" },
    });

    const log = await prisma.paymentLog.findFirstOrThrow({
      where: { outcome: "DUPLICATE" },
    });
    expect(log.source).toBe("WEBHOOK");
    expect(log.flutterwaveEventId).toBe("evt-dup-1");
    expect(log.amountMinor).toBe(1750000);
  });

  it("logs VERIFICATION_FAILED when the transaction cannot be verified", async () => {
    delete process.env.FLUTTERWAVE_SECRET_KEY;

    await reconcileAndApply({
      id: "evt-failv-1",
      tx_ref: "tx-failv-1",
      data: { id: "701", tx_ref: "tx-failv-1", amount: 9500, currency: "NGN", status: "successful" },
    });

    const log = await prisma.paymentLog.findFirstOrThrow({
      where: { outcome: "VERIFICATION_FAILED" },
    });
    expect(log.flutterwaveEventId).toBe("evt-failv-1");
    expect(log.verificationStatus).toBe("VERIFY_FAILED");
    expect(log.amountMinor).toBe(950000);
    expect(await prisma.processedBillingEvent.count()).toBe(1);
  });

  it("logs USER_NOT_FOUND when the verified customer matches no user", async () => {
    process.env.FLUTTERWAVE_SECRET_KEY = "test-secret-key";

    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            status: "success",
            data: {
              amount: 9500,
              currency: "NGN",
              status: "successful",
              customer: { id: "cus_ghost", email: "ghost@test.dev" },
              meta: { plan: "PLUS" },
            },
          })
        )
      )
    );

    await reconcileAndApply({
      id: "evt-ghost-1",
      tx_ref: "tx-ghost-1",
      data: { id: "801", tx_ref: "tx-ghost-1", amount: 9500, currency: "NGN", status: "successful" },
    });

    const log = await prisma.paymentLog.findFirstOrThrow({
      where: { outcome: "USER_NOT_FOUND" },
    });
    expect(log.customerEmail).toBe("ghost@test.dev");
    expect(log.flutterwaveCustomerId).toBe("cus_ghost");
    expect(log.amountMinor).toBe(950000);
  });

  it("logs DUNNING_TRIGGERED when a charging failure begins dunning", async () => {
    process.env.FLUTTERWAVE_SECRET_KEY = "test-secret-key";
    const user = await prisma.user.create({
      data: {
        email: "log-dunning@test.dev",
        plan: "PLUS",
        flutterwaveCustomerId: "cus_logdun",
        authProvider: "credentials",
      },
    });

    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            status: "success",
            data: {
              amount: 9500,
              currency: "NGN",
              status: "successful",
              customer: { id: "cus_logdun" },
              meta: { plan: "PLUS" },
            },
          })
        )
      )
    );

    await reconcileAndApply({
      id: "evt-dun-1",
      tx_ref: "tx-dun-1",
      data: { id: "901", tx_ref: "tx-dun-1", amount: 9500, currency: "NGN", status: "failed" },
    });

    const log = await prisma.paymentLog.findFirstOrThrow({
      where: { outcome: "DUNNING_TRIGGERED" },
    });
    expect(log.flutterwaveTransactionId).toBe("901");
    expect(log.reportedStatus).toBe("failed");
    expect(log.decidedPlan).toBe("PLUS");
    expect(log.previousPlan).toBe("PLUS");
    expect(log.amountMinor).toBe(950000);
    const updated = await prisma.user.findUniqueOrThrow({ where: { id: user.id } });
    expect(updated.dunningAttempt).toBe(1);
  });
});

describe("stacked plan upgrades", () => {
  const DAY_MS = 24 * 60 * 60 * 1000;

  afterEach(() => {
    vi.unstubAllGlobals();
    delete process.env.FLUTTERWAVE_SECRET_KEY;
    delete process.env.FLUTTERWAVE_PUBLIC_KEY;
    delete process.env.NEXT_PUBLIC_APP_URL;
    delete process.env.FLUTTERWAVE_SECRET_HASH;
  });

  describe("activating a pending plan change", () => {
    async function makeActivePaidUser(email: string, pagesUsed: number) {
      return prisma.user.create({
        data: {
          email,
          plan: "PLUS",
          billingCycle: "MONTHLY",
          billingPeriodStart: new Date(Date.now() - 15 * DAY_MS),
          subscriptionExpiresAt: new Date(Date.now() + 15 * DAY_MS),
          pagesUsedThisPeriod: pagesUsed,
          authProvider: "credentials",
        },
      });
    }

    it("activates the pending plan when an upload would exceed the current page limit", async () => {
      const user = await makeActivePaidUser(
        "stack-limit@test.dev",
        getPagesLimit("PLUS") - 10
      );
      await prisma.pendingPlanChange.create({
        data: {
          userId: user.id,
          plan: "UNLIMITED",
          billingCycle: "MONTHLY",
          amountMinor: 1750000,
          currency: "NGN",
          txRef: "tx-stack-limit",
        },
      });

      const stillPlus = await activatePendingPlanAtUsageLimit(user.id, 5);
      expect(stillPlus).toBe("PLUS");
      let updated = await prisma.user.findUniqueOrThrow({
        where: { id: user.id },
      });
      expect(updated.plan).toBe("PLUS");
      expect(updated.pagesUsedThisPeriod).toBe(getPagesLimit("PLUS") - 10);

      const activatedPlan = await activatePendingPlanAtUsageLimit(user.id, 15);
      expect(activatedPlan).toBe("UNLIMITED");
      updated = await prisma.user.findUniqueOrThrow({
        where: { id: user.id },
      });
      expect(updated.plan).toBe("UNLIMITED");
      expect(updated.pagesUsedThisPeriod).toBe(0);
      expect(updated.subscriptionExpiresAt).not.toBeNull();
      expect(
        await prisma.pendingPlanChange.count({ where: { userId: user.id } })
      ).toBe(0);
    });

    it("returns the current plan when there is no pending change", async () => {
      const user = await makeActivePaidUser("stack-nopending@test.dev", 5);
      const plan = await activatePendingPlanAtUsageLimit(user.id, 2);
      expect(plan).toBe("PLUS");
    });

    it("activates the pending plan at expiry instead of downgrading to FREE", async () => {
      const user = await prisma.user.create({
        data: {
          email: "stack-expire@test.dev",
          plan: "PLUS",
          billingCycle: "MONTHLY",
          billingPeriodStart: new Date(Date.now() - 30 * DAY_MS),
          subscriptionExpiresAt: new Date(Date.now() - 1 * DAY_MS),
          pagesUsedThisPeriod: 80,
          authProvider: "credentials",
        },
      });
      await prisma.pendingPlanChange.create({
        data: {
          userId: user.id,
          plan: "UNLIMITED",
          billingCycle: "YEARLY",
          amountMinor: 15000000,
          currency: "NGN",
          txRef: "tx-stack-expire",
        },
      });

      const plan = await enforcePlanExpiry(user.id);

      expect(plan).toBe("UNLIMITED");
      const updated = await prisma.user.findUniqueOrThrow({
        where: { id: user.id },
      });
      expect(updated.plan).toBe("UNLIMITED");
      expect(updated.billingCycle).toBe("YEARLY");
      expect(updated.pagesUsedThisPeriod).toBe(0);
      expect(
        await prisma.pendingPlanChange.count({ where: { userId: user.id } })
      ).toBe(0);
    });

    it("downgrades an expired subscription to FREE when no pending change exists", async () => {
      const user = await prisma.user.create({
        data: {
          email: "stack-expire-free@test.dev",
          plan: "PLUS",
          billingCycle: "MONTHLY",
          billingPeriodStart: new Date(Date.now() - 30 * DAY_MS),
          subscriptionExpiresAt: new Date(Date.now() - 1 * DAY_MS),
          pagesUsedThisPeriod: 80,
          authProvider: "credentials",
        },
      });

      const plan = await enforcePlanExpiry(user.id);

      expect(plan).toBe("FREE");
      const updated = await prisma.user.findUniqueOrThrow({
        where: { id: user.id },
      });
      expect(updated.plan).toBe("FREE");
      expect(updated.pagesUsedThisPeriod).toBe(0);
    });
  });

  describe("checkout amount for an upgrade during a live paid period", () => {
    beforeEach(() => {
      process.env.FLUTTERWAVE_PUBLIC_KEY = "test-pub-key";
      process.env.FLUTTERWAVE_SECRET_KEY = "test-secret-key";
      process.env.NEXT_PUBLIC_APP_URL = "https://notescan.test";
    });

    function stubCheckoutLink() {
      vi.stubGlobal(
        "fetch",
        vi.fn().mockResolvedValue(
          new Response(
            JSON.stringify({ status: "success", data: { link: "https://checkout.example/stack" } })
          )
        )
      );
    }

    it("charges the full new-plan price, never a prorated delta", async () => {
      const user = await prisma.user.create({
        data: {
          email: "stack-checkout@test.dev",
          plan: "PLUS",
          billingCycle: "MONTHLY",
          billingPeriodStart: new Date(Date.now() - 15 * DAY_MS),
          subscriptionExpiresAt: new Date(Date.now() + 15 * DAY_MS),
          authProvider: "credentials",
        },
      });
      stubCheckoutLink();

      await getFlutterwaveCheckoutUrl(user.id, "UNLIMITED", user.email, "MONTHLY");

      const [, init] = vi.mocked(fetch).mock.calls[0];
      const body = JSON.parse(init?.body as string);
      expect(body.amount).toBe(17500);

      const intent = await prisma.paymentLog.findFirstOrThrow({
        where: { userId: user.id, source: "CHECKOUT_CREATED" },
      });
      expect(intent.amountMinor).toBe(1750000);
      expect(intent.previousPlan).toBeNull();
      expect(intent.decidedPlan).toBe("UNLIMITED");
    });

    it("charges the full price when the cycle changes (monthly to yearly)", async () => {
      const user = await prisma.user.create({
        data: {
          email: "stack-cyclechange@test.dev",
          plan: "PLUS",
          billingCycle: "MONTHLY",
          billingPeriodStart: new Date(Date.now() - 15 * DAY_MS),
          subscriptionExpiresAt: new Date(Date.now() + 15 * DAY_MS),
          authProvider: "credentials",
        },
      });
      stubCheckoutLink();

      await getFlutterwaveCheckoutUrl(user.id, "UNLIMITED", user.email, "YEARLY");

      const [, init] = vi.mocked(fetch).mock.calls[0];
      const body = JSON.parse(init?.body as string);
      expect(body.amount).toBe(150000);
    });

    it("charges the full price when the current plan has no paid period in progress", async () => {
      const user = await prisma.user.create({
        data: {
          email: "stack-fresh@test.dev",
          plan: "FREE",
          authProvider: "credentials",
        },
      });
      stubCheckoutLink();

      await getFlutterwaveCheckoutUrl(user.id, "PLUS", user.email, "MONTHLY");

      const [, init] = vi.mocked(fetch).mock.calls[0];
      const body = JSON.parse(init?.body as string);
      expect(body.amount).toBe(9500);
    });
  });

  describe("queuing a plan change mid-period (deferred activation)", () => {
    it("queues a pending change instead of swapping plans via the checkout return", async () => {
      const started = new Date(Date.now() - 15 * DAY_MS);
      const expiresAt = new Date(Date.now() + 15 * DAY_MS);
      const user = await prisma.user.create({
        data: {
          email: "stack-return@test.dev",
          plan: "PLUS",
          billingCycle: "MONTHLY",
          billingPeriodStart: started,
          subscriptionExpiresAt: expiresAt,
          pagesUsedThisPeriod: 42,
          authProvider: "credentials",
        },
      });

      const txRef = `notescan-stack-${Date.now()}`;
      await prisma.paymentLog.create({
        data: {
          userId: user.id,
          source: "CHECKOUT_CREATED",
          outcome: "INITIATED",
          txRef,
          amountMinor: 1750000,
          decidedPlan: "UNLIMITED",
          billingCycle: "MONTHLY",
        },
      });

      const result = await reconcileCheckoutReturn(txRef, "successful");

      expect(result).toBe("success");
      const updated = await prisma.user.findUniqueOrThrow({
        where: { id: user.id },
      });
      expect(updated.plan).toBe("PLUS");
      expect(updated.billingPeriodStart.toISOString()).toBe(
        started.toISOString()
      );
      expect(updated.subscriptionExpiresAt?.toISOString()).toBe(
        expiresAt.toISOString()
      );
      expect(updated.pagesUsedThisPeriod).toBe(42);

      const pending = await prisma.pendingPlanChange.findUniqueOrThrow({
        where: { userId: user.id },
      });
      expect(pending.plan).toBe("UNLIMITED");
      expect(pending.billingCycle).toBe("MONTHLY");
      expect(pending.amountMinor).toBe(1750000);
      expect(pending.currency).toBe("NGN");
      expect(pending.txRef).toBe(txRef);

      const applied = await prisma.paymentLog.findFirstOrThrow({
        where: { userId: user.id, source: "CHECKOUT_RETURN" },
      });
      expect(applied.outcome).toBe("APPLIED");
      expect(applied.amountMinor).toBe(1750000);
      expect(applied.previousPlan).toBe("PLUS");
    });

    it("queues a pending change when applied via the webhook", async () => {
      process.env.FLUTTERWAVE_SECRET_KEY = "test-secret-key";
      const started = new Date(Date.now() - 15 * DAY_MS);
      const expiresAt = new Date(Date.now() + 15 * DAY_MS);
      const user = await prisma.user.create({
        data: {
          email: "stack-webhook@test.dev",
          plan: "PLUS",
          billingCycle: "MONTHLY",
          billingPeriodStart: started,
          subscriptionExpiresAt: expiresAt,
          pagesUsedThisPeriod: 7,
          flutterwaveCustomerId: "cus_stack_1",
          authProvider: "credentials",
        },
      });

      const txRef = `notescan-stack-web-${Date.now()}`;
      await prisma.paymentLog.create({
        data: {
          userId: user.id,
          source: "CHECKOUT_CREATED",
          outcome: "INITIATED",
          txRef,
          amountMinor: 1750000,
          decidedPlan: "UNLIMITED",
          billingCycle: "MONTHLY",
        },
      });

      vi.stubGlobal(
        "fetch",
        vi.fn().mockResolvedValue(
          new Response(
            JSON.stringify({
              status: "success",
              data: {
                amount: 17500,
                currency: "NGN",
                status: "successful",
                customer: { id: "cus_stack_1" },
                meta: { plan: "UNLIMITED", cycle: "MONTHLY" },
              },
            })
          )
        )
      );

      await reconcileAndApply({
        id: "evt-stack-1",
        tx_ref: txRef,
        data: {
          id: "982",
          tx_ref: txRef,
          amount: 17500,
          currency: "NGN",
          status: "successful",
        },
      });

      const updated = await prisma.user.findUniqueOrThrow({
        where: { id: user.id },
      });
      expect(updated.plan).toBe("PLUS");
      expect(updated.billingPeriodStart.toISOString()).toBe(
        started.toISOString()
      );
      expect(updated.subscriptionExpiresAt?.toISOString()).toBe(
        expiresAt.toISOString()
      );
      expect(updated.pagesUsedThisPeriod).toBe(7);

      const pending = await prisma.pendingPlanChange.findUniqueOrThrow({
        where: { userId: user.id },
      });
      expect(pending.plan).toBe("UNLIMITED");
      expect(pending.amountMinor).toBe(1750000);

      const applied = await prisma.paymentLog.findFirstOrThrow({
        where: { userId: user.id, source: "WEBHOOK" },
      });
      expect(applied.outcome).toBe("APPLIED");
      expect(applied.amountMinor).toBe(1750000);
      expect(applied.previousPlan).toBe("PLUS");
    });

    it("applies immediately for a FREE user (no active paid period)", async () => {
      const user = await prisma.user.create({
        data: {
          email: "stack-fresh-apply@test.dev",
          plan: "FREE",
          authProvider: "credentials",
        },
      });

      const txRef = `notescan-fresh-${Date.now()}`;
      await prisma.paymentLog.create({
        data: {
          userId: user.id,
          source: "CHECKOUT_CREATED",
          outcome: "INITIATED",
          txRef,
          amountMinor: 950000,
          decidedPlan: "PLUS",
          billingCycle: "MONTHLY",
        },
      });

      const result = await reconcileCheckoutReturn(txRef, "successful");

      expect(result).toBe("success");
      const updated = await prisma.user.findUniqueOrThrow({
        where: { id: user.id },
      });
      expect(updated.plan).toBe("PLUS");
      expect(updated.pagesUsedThisPeriod).toBe(0);
      expect(updated.subscriptionExpiresAt).not.toBeNull();
      const pending = await prisma.pendingPlanChange.count({
        where: { userId: user.id },
      });
      expect(pending).toBe(0);
    });
  });
});

describe("entitlement snapshot cache", () => {
  it("serves fresh entitlement after a webhook plan change (invalidation)", async () => {
    process.env.FLUTTERWAVE_SECRET_KEY = "test-secret-key";
    const user = await prisma.user.create({
      data: {
        email: "snapshot@test.dev",
        plan: "FREE",
        flutterwaveCustomerId: "cus_snap_1",
        authProvider: "credentials",
      },
    });

    const before = await getEntitlementSnapshot(user.id);
    expect(before.plan).toBe("FREE");

    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            status: "success",
            data: {
              amount: 9500,
              currency: "NGN",
              status: "successful",
              customer: { id: "cus_snap_1" },
              meta: { plan: "PLUS", cycle: "MONTHLY" },
            },
          })
        )
      )
    );

    await reconcileAndApply({
      id: "evt-snap-1",
      tx_ref: "tx-snap-1",
      data: {
        id: "111",
        tx_ref: "tx-snap-1",
        amount: 9500,
        currency: "NGN",
        status: "successful",
      },
    });

    const after = await getEntitlementSnapshot(user.id);
    expect(after.plan).toBe("PLUS");
    expect(after.pagesUsedThisPeriod).toBe(0);
    expect(after.subscriptionExpiresAt).not.toBeNull();

    vi.unstubAllGlobals();
    delete process.env.FLUTTERWAVE_SECRET_KEY;
  });

  it("reflects the dunning final downgrade instead of a stale cached plan", async () => {
    const user = await prisma.user.create({
      data: {
        email: "snapshot-dunn@test.dev",
        plan: "PLUS",
        authProvider: "credentials",
      },
    });

    expect((await getEntitlementSnapshot(user.id)).plan).toBe("PLUS");
    for (let i = 0; i < 4; i += 1) {
      await initiateDunning(user.id);
    }

    const after = await getEntitlementSnapshot(user.id);
    expect(after.plan).toBe("FREE");
    expect(after.pagesUsedThisPeriod).toBe(0);
  });
});
