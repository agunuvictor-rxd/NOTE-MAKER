import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/server/auth";
import { verifyEmailCode } from "@/server/verification/verification";

export async function POST(req: NextRequest) {
  const session = await auth();
  if (!session?.userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const { code } = await req.json();

    if (typeof code !== "string" || !code.trim()) {
      return NextResponse.json(
        { error: "Verification code is required" },
        { status: 400 }
      );
    }

    const result = await verifyEmailCode(session.userId, code);

    if (!result.ok) {
      const message =
        result.reason === "EXPIRED"
          ? "This code has expired. A new code is required."
          : "That code is incorrect. Please try again.";
      return NextResponse.json({ error: message }, { status: 400 });
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("POST /api/auth/verify-email failed", err);
    return NextResponse.json(
      { error: "Something went wrong" },
      { status: 500 }
    );
  }
}
