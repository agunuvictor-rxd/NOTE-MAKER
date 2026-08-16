import { NextRequest, NextResponse } from "next/server";
import { verifyWebhookHash, reconcileAndApply } from "@/server/billing";

export async function POST(req: NextRequest) {
  const hashHeader = req.headers.get("verif-hash");
  const rawBody = await req.text();

  if (!verifyWebhookHash(hashHeader)) {
    console.warn("Rejected Flutterwave webhook: invalid verif-hash");
    return NextResponse.json({ error: "Invalid signature" }, { status: 401 });
  }

  try {
    const event = JSON.parse(rawBody);
    await reconcileAndApply(event);
    return NextResponse.json({ received: true });
  } catch (err) {
    console.error("Flutterwave webhook processing failed", err);
    return NextResponse.json(
      { error: "Webhook processing failed" },
      { status: 500 }
    );
  }
}
