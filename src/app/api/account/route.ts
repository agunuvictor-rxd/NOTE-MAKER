import { NextResponse } from "next/server";
import { auth } from "@/server/auth";
import { deleteUserAccount } from "@/server/account/delete-account";

export async function DELETE() {
  const session = await auth();
  if (!session?.userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    await deleteUserAccount(session.userId);
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("DELETE /api/account failed", err);
    return NextResponse.json(
      { error: "Something went wrong" },
      { status: 500 }
    );
  }
}
