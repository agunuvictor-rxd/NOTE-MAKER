import { createHash, randomInt } from "crypto";
import { prisma } from "@/server/db";
import { VERIFICATION_CODE_TTL_MS } from "@/lib/config";

export type VerifyEmailResult =
  | { ok: true }
  | { ok: false; reason: "INVALID_CODE" | "EXPIRED" };

export function generateVerificationCode(): string {
  return randomInt(0, 1_000_000).toString().padStart(6, "0");
}

export function hashVerificationCode(code: string): string {
  return createHash("sha256").update(code).digest("hex");
}

export async function createVerificationForUser(
  userId: string
): Promise<string> {
  const code = generateVerificationCode();
  await prisma.emailVerification.create({
    data: {
      userId,
      codeHash: hashVerificationCode(code),
      expiresAt: new Date(Date.now() + VERIFICATION_CODE_TTL_MS),
    },
  });
  return code;
}

export async function verifyEmailCode(
  userId: string,
  code: string
): Promise<VerifyEmailResult> {
  const submittedHash = hashVerificationCode(code.trim());

  const verification = await prisma.emailVerification.findFirst({
    where: {
      userId,
      consumedAt: null,
    },
    orderBy: { createdAt: "desc" },
  });

  if (!verification || verification.expiresAt.getTime() < Date.now()) {
    return { ok: false, reason: "EXPIRED" };
  }

  if (verification.codeHash !== submittedHash) {
    return { ok: false, reason: "INVALID_CODE" };
  }

  await prisma.$transaction([
    prisma.emailVerification.update({
      where: { id: verification.id },
      data: { consumedAt: new Date() },
    }),
    prisma.user.update({
      where: { id: userId },
      data: { emailVerified: new Date() },
    }),
  ]);

  return { ok: true };
}
