import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/server/auth";
import { reconcileCheckoutReturn } from "@/server/billing";

function appUrl(): string {
  return process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";
}

export async function GET(req: NextRequest) {
  const session = await auth();
  if (!session?.userId) {
    return NextResponse.redirect(`${appUrl()}/login`);
  }

  const status = req.nextUrl.searchParams.get("status");
  const txRef = req.nextUrl.searchParams.get("tx_ref");

  let payment = "unknown";
  if (txRef) {
    try {
      payment = await reconcileCheckoutReturn(txRef ?? "", status ?? "");
    } catch (err) {
      console.error("Checkout return reconciliation failed", err);
    }
  }

  // Full redirect back into the authenticated app, with the payment outcome
  // surfaced on the account page so the active plan is reflected immediately.
  return NextResponse.redirect(
    `${appUrl()}/account?payment=${payment === "success" ? "success" : payment === "failed" ? "failed" : "unknown"}`
  );
}
