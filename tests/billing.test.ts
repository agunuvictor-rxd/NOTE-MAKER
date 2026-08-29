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
} from "@/server/billing";
import { PLANS, getPagesLimit, getPlanPrice, formatPrice } from "@/lib/config";

beforeEach(async () => {
  await cleanDatabase(prisma);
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
  it("increments attempts and downgrades to FREE after the final retry", async () => {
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
  });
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
      intent.txRef,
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

    const result = await reconcileCheckoutReturn(intent.txRef, "cancelled");

    expect(result).toBe("failed");
    const updated = await prisma.user.findUniqueOrThrow({ where: { id: user.id } });
    expect(updated.plan).toBe("FREE");
  });
});
