import { describe, it, expect, beforeEach, vi } from "vitest";
import { NextRequest } from "next/server";
import { prisma } from "@/server/db";
import { cleanDatabase } from "./helpers";

vi.mock("@/server/jobs/queue", () => ({
  getBoss: vi.fn(() => ({ send: vi.fn() })),
  ensureWorkers: vi.fn(async () => {}),
}));

vi.mock("@/server/jobs/send-verification-email", () => ({
  enqueueVerificationEmail: vi.fn(async () => {}),
  sendVerificationEmail: vi.fn(async () => {}),
}));

import {
  generateVerificationCode,
  hashVerificationCode,
  createVerificationForUser,
  verifyEmailCode,
} from "@/server/verification/verification";
import { POST as register } from "@/app/api/auth/register/route";

async function postRegister(body: unknown) {
  return register(
    new NextRequest("http://localhost/api/auth/register", {
      method: "POST",
      body: JSON.stringify(body),
      headers: { "content-type": "application/json" },
    })
  );
}

beforeEach(async () => {
  await cleanDatabase(prisma);
});

describe("verification codes", () => {
  it("generates 6-digit codes", () => {
    expect(generateVerificationCode()).toMatch(/^\d{6}$/);
  });

  it("hashes deterministically and differs across inputs", () => {
    expect(hashVerificationCode("123456")).toBe(hashVerificationCode("123456"));
    expect(hashVerificationCode("123456")).not.toBe(
      hashVerificationCode("654321")
    );
  });

  it("verifies a valid code and marks the email verified", async () => {
    const user = await prisma.user.create({
      data: { email: "auth-ok@test.dev", authProvider: "credentials", passwordHash: "x" },
    });

    const code = await createVerificationForUser(user.id);
    const result = await verifyEmailCode(user.id, code);

    expect(result).toEqual({ ok: true });
    const updated = await prisma.user.findUniqueOrThrow({ where: { id: user.id } });
    expect(updated.emailVerified).toBeInstanceOf(Date);
  });

  it("rejects an incorrect code", async () => {
    const user = await prisma.user.create({
      data: { email: "auth-bad@test.dev", authProvider: "credentials", passwordHash: "x" },
    });

    await createVerificationForUser(user.id);
    const result = await verifyEmailCode(user.id, "000000");

    expect(result).toEqual({ ok: false, reason: "INVALID_CODE" });
  });

  it("rejects an expired code", async () => {
    const user = await prisma.user.create({
      data: { email: "auth-exp@test.dev", authProvider: "credentials", passwordHash: "x" },
    });

    await prisma.emailVerification.create({
      data: {
        userId: user.id,
        codeHash: hashVerificationCode("123456"),
        expiresAt: new Date(Date.now() - 1000),
      },
    });

    const result = await verifyEmailCode(user.id, "123456");
    expect(result).toEqual({ ok: false, reason: "EXPIRED" });
  });

  it("cannot reuse a consumed code", async () => {
    const user = await prisma.user.create({
      data: { email: "auth-reuse@test.dev", authProvider: "credentials", passwordHash: "x" },
    });

    const code = await createVerificationForUser(user.id);
    await verifyEmailCode(user.id, code);

    const second = await verifyEmailCode(user.id, code);
    expect(second.ok).toBe(false);
  });
});

describe("POST /api/auth/register", () => {
  it("creates a user and returns 201", async () => {
    const res = await postRegister({
      name: "Test User",
      email: "register@test.dev",
      password: "password123",
    });

    expect(res.status).toBe(201);
    expect(await res.json()).toEqual({ ok: true });
    const user = await prisma.user.findUnique({
      where: { email: "register@test.dev" },
    });
    expect(user).not.toBeNull();
    expect(user?.passwordHash).not.toBe("password123");
  });

  it("returns 409 for a duplicate email (case-insensitive)", async () => {
    await prisma.user.create({
      data: { email: "dup@test.dev", authProvider: "credentials", passwordHash: "x" },
    });

    const res = await postRegister({
      name: "Other",
      email: "DUP@test.dev",
      password: "password123",
    });

    expect(res.status).toBe(409);
  });

  it("returns 400 when required fields are missing", async () => {
    const res = await postRegister({ name: "NoPass" });
    expect(res.status).toBe(400);
  });

  it("normalizes email to lowercase", async () => {
    await postRegister({
      name: "Case",
      email: "MixedCase@test.dev",
      password: "password123",
    });
    const user = await prisma.user.findUnique({
      where: { email: "mixedcase@test.dev" },
    });
    expect(user).not.toBeNull();
  });
});
