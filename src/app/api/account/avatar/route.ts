import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/server/auth";
import {
  uploadAvatar,
  removeAvatar,
  AvatarUploadRejectedError,
} from "@/server/account/avatar";

export async function POST(req: NextRequest) {
  const session = await auth();
  if (!session?.userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const form = await req.formData();
    const file = form.get("avatar");
    if (!(file instanceof File)) {
      return NextResponse.json({ error: "No file provided" }, { status: 400 });
    }

    await uploadAvatar(
      session.userId,
      file.name,
      Buffer.from(await file.arrayBuffer())
    );

    return NextResponse.json({ ok: true });
  } catch (err) {
    if (err instanceof AvatarUploadRejectedError) {
      return NextResponse.json({ error: err.message }, { status: 422 });
    }
    console.error("POST /api/account/avatar failed", err);
    return NextResponse.json(
      { error: "Something went wrong" },
      { status: 500 }
    );
  }
}

export async function DELETE() {
  const session = await auth();
  if (!session?.userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    await removeAvatar(session.userId);
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("DELETE /api/account/avatar failed", err);
    return NextResponse.json(
      { error: "Something went wrong" },
      { status: 500 }
    );
  }
}
