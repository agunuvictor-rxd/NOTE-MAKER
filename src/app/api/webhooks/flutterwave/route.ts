import { NextRequest, NextResponse } from "next/server";
import { verifyWebhookRequest, reconcileAndApply } from "@/server/billing";

export async function POST(req: NextRequest) {
  const verifHash = req.headers.get("verif-hash");
  const signature = req.headers.get("flutterwave-signature");
  const rawBody = await req.text();

  if (!verifyWebhookRequest(verifHash, signature, rawBody)) {
    console.warn("Rejected Flutterwave webhook: invalid webhook signature");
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
