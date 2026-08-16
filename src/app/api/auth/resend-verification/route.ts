import { NextResponse } from "next/server";
import { auth } from "@/server/auth";
import { prisma } from "@/server/db";
import { createVerificationForUser } from "@/server/verification/verification";

const MAX_RESENDS_PER_HOUR = 10;

export async function POST() {
  const session = await auth();
  if (!session?.userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const user = await prisma.user.findUnique({
      where: { id: session.userId },
      select: { email: true, emailVerified: true },
    });

    if (!user) {
      return NextResponse.json({ error: "User not found" }, { status: 404 });
    }

    if (user.emailVerified) {
      return NextResponse.json(
        { error: "Email is already verified" },
        { status: 400 }
      );
    }

    // Rate-limit: count verification records created in the last hour
    const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000);
    const recentCount = await prisma.emailVerification.count({
      where: {
        userId: session.userId,
        createdAt: { gte: oneHourAgo },
      },
    });

    if (recentCount >= MAX_RESENDS_PER_HOUR) {
      return NextResponse.json(
        { error: "Too many verification requests. Please try again later." },
        { status: 429 }
      );
    }

    const verificationCode = await createVerificationForUser(session.userId);

    // Try pg-boss queue first, fall back to direct send
    try {
      const { getBoss, ensureWorkers } = await import("@/server/jobs/queue");
      const { enqueueVerificationEmail } = await import(
        "@/server/jobs/send-verification-email"
      );
      await ensureWorkers();
      await enqueueVerificationEmail(
        getBoss(),
        session.userId,
        user.email,
        verificationCode
      );
    } catch (queueErr) {
      console.error(
        "Failed to enqueue resend verification email, attempting direct send",
        queueErr
      );
      try {
        const { sendVerificationEmail } = await import(
          "@/server/jobs/send-verification-email"
        );
        await sendVerificationEmail(
          session.userId,
          user.email,
          verificationCode
        );
      } catch (sendErr) {
        console.error("Direct email send also failed on resend", sendErr);
        return NextResponse.json(
          { error: "Failed to send verification email. Please try again." },
          { status: 500 }
        );
      }
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("POST /api/auth/resend-verification failed", err);
    return NextResponse.json(
      { error: "Something went wrong" },
      { status: 500 }
    );
  }
}
