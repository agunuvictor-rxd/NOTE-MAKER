import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { prisma } from "@/server/db";
import { createVerificationForUser } from "@/server/verification/verification";

export async function POST(req: NextRequest) {
  try {
    const { name, email, password } = await req.json();

    if (!name || !email || !password) {
      return NextResponse.json(
        { error: "Name, email, and password are required" },
        { status: 400 }
      );
    }

    if (typeof name !== "string" || typeof email !== "string" || typeof password !== "string") {
      return NextResponse.json({ error: "Invalid input" }, { status: 400 });
    }

    const normalizedEmail = email.trim().toLowerCase();

    const existing = await prisma.user.findUnique({ where: { email: normalizedEmail } });
    if (existing) {
      return NextResponse.json(
        { error: "An account with this email already exists" },
        { status: 409 }
      );
    }

    const passwordHash = await bcrypt.hash(password, 12);

    const user = await prisma.user.create({
      data: {
        name: name.trim(),
        email: normalizedEmail,
        passwordHash,
        authProvider: "credentials",
      },
    });

    try {
      const verificationCode = await createVerificationForUser(user.id);

      try {
        const { getBoss, ensureWorkers } = await import("@/server/jobs/queue");
        const { enqueueVerificationEmail } = await import(
          "@/server/jobs/send-verification-email"
        );
        await ensureWorkers();
        await enqueueVerificationEmail(
          getBoss(),
          user.id,
          user.email,
          verificationCode
        );
      } catch (queueErr) {
        console.error(
          "Failed to enqueue verification email on register, attempting direct send",
          queueErr
        );
        const { sendVerificationEmail } = await import(
          "@/server/jobs/send-verification-email"
        );
        await sendVerificationEmail(user.id, user.email, verificationCode);
      }
    } catch (verifyErr) {
      console.error(
        "Failed to create or send verification for newly registered user",
        verifyErr
      );
    }

    return NextResponse.json({ ok: true }, { status: 201 });
  } catch (err) {
    console.error("POST /api/auth/register failed", err);
    return NextResponse.json(
      { error: "Something went wrong" },
      { status: 500 }
    );
  }
}
