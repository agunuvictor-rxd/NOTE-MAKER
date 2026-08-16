import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "@/server/auth";
import { prisma } from "@/server/db";
import { getFlutterwaveCheckoutUrl } from "@/server/billing";
import type { BillingCycle } from "@/lib/config";

const ALLOWED_PLANS = ["PLUS", "UNLIMITED"] as const;
const ALLOWED_CYCLES: BillingCycle[] = ["MONTHLY", "YEARLY"];

export async function POST(req: NextRequest) {
  const session = await getServerSession();
  if (!session?.userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let plan: string;
  let cycle: BillingCycle;
  try {
    const body = (await req.json()) as { plan?: string; cycle?: string };
    plan = body.plan ?? "";
    cycle = (body.cycle ?? "") as BillingCycle;
  } catch {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }

  if (!ALLOWED_PLANS.includes(plan as (typeof ALLOWED_PLANS)[number])) {
    return NextResponse.json({ error: "Invalid plan" }, { status: 400 });
  }
  if (!ALLOWED_CYCLES.includes(cycle)) {
    return NextResponse.json({ error: "Invalid billing cycle" }, { status: 400 });
  }

  try {
    const user = await prisma.user.findUniqueOrThrow({
      where: { id: session.userId },
      select: { id: true, email: true },
    });

    const checkoutUrl = await getFlutterwaveCheckoutUrl(
      user.id,
      plan,
      user.email,
      cycle
    );

    if (!checkoutUrl) {
      return NextResponse.json(
        { error: "Checkout is unavailable right now. Please try again." },
        { status: 502 }
      );
    }

    return NextResponse.json({ url: checkoutUrl });
  } catch (err) {
    console.error("POST /api/billing/checkout failed", err);
    return NextResponse.json(
      { error: "Something went wrong" },
      { status: 500 }
    );
  }
}
