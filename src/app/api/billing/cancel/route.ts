import { NextResponse } from "next/server";
import { getServerSession } from "@/server/auth";
import { cancelSubscription } from "@/server/billing";

export async function POST() {
  const session = await getServerSession();
  if (!session?.userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const result = await cancelSubscription(session.userId);

    if (!result.cancelled) {
      return NextResponse.json(
        { error: "You don't have an active paid subscription to cancel." },
        { status: 409 }
      );
    }

    return NextResponse.json({
      cancelled: true,
      plan: result.plan,
      expiresAt: result.expiresAt?.toISOString() ?? null,
    });
  } catch (err) {
    console.error("POST /api/billing/cancel failed", err);
    return NextResponse.json(
      {
        error:
          "We couldn't cancel your subscription right now. Please try again in a moment.",
      },
      { status: 500 }
    );
  }
}