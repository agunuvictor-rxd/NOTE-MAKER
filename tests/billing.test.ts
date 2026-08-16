import { describe, it, expect, beforeEach, vi } from "vitest";
import { prisma } from "@/server/db";
import { cleanDatabase } from "./helpers";
import { TEST_FLUTTERWAVE_SECRET_HASH } from "./test-env";

import {
  verifyWebhookHash,
  reconcileAndApply,
  initiateDunning,
} from "@/server/billing";
import { PLANS, getPagesLimit, getPlanPrice } from "@/lib/config";

beforeEach(async () => {
  await cleanDatabase(prisma);
});

describe("Flutterwave webhook hash verification", () => {
  it("accepts a matching verif-hash", () => {
    expect(verifyWebhookHash(TEST_FLUTTERWAVE_SECRET_HASH)).toBe(true);
  });

  it("rejects a mismatched verif-hash", () => {
    expect(verifyWebhookHash("attacker-hash")).toBe(false);
  });

  it("rejects a missing verif-hash", () => {
    expect(verifyWebhookHash(null)).toBe(false);
  });

  it("returns false when no hash is configured", async () => {
    vi.resetModules();
    delete process.env.FLUTTERWAVE_SECRET_HASH;
    const { verifyWebhookHash: verifyWithoutConfig } = await import(
      "@/server/billing"
    );
    expect(verifyWithoutConfig("anything")).toBe(false);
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
    expect(getPlanPrice("PLUS", "MONTHLY")).toBe(699);
    expect(getPlanPrice("PLUS", "YEARLY")).toBe(5999);
    expect(getPlanPrice("UNLIMITED", "MONTHLY")).toBe(1299);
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
    data: { id: "100", tx_ref: "tx-100", amount: 6.99, currency: "USD", status: "successful" },
  };

  it("records an event and is idempotent when verification is unavailable", async () => {
    delete process.env.FLUTTERWAVE_SECRET_KEY;

    await reconcileAndApply(baseEvent);
    await reconcileAndApply(baseEvent);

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
              amount: 6.99,
              currency: "USD",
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
              amount: 6.99,
              currency: "USD",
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
      data: { id: "101", tx_ref: "tx-101", amount: 6.99, currency: "USD", status: "failed" },
    });

    const updated = await prisma.user.findUniqueOrThrow({ where: { id: user.id } });
    expect(updated.plan).toBe("PLUS");
    expect(updated.dunningAttempt).toBe(1);
    vi.unstubAllGlobals();
  });
});
