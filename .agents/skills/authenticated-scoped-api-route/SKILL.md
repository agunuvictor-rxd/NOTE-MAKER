---
name: authenticated-scoped-api-route
description: Use when creating or modifying a route under src/app/api/ — documents, pages, uploads, export, or any new endpoint. Triggers on tasks involving API routes, route handlers, server actions, or endpoint creation.
---

# Authenticated, Scoped API Route

Builds every protected route with the same session-check, per-user-scoping, and thin-handler shape. Laws come from `security.md`, `coding-standards.md`, and AGENTS.md Rules 1 and 2.

## Steps

1. Confirm the route needs authentication. Every route touching `Document`, `Page`, `Upload`, `TextBlock`, or `PageAsset` data requires a session; there is no guest mode (`security.md`, Authentication and access; AGENTS.md Rule 1).
2. At the top of the handler, resolve the session. If there is no valid session, return an authentication error immediately, before touching any other logic.
3. Keep the handler thin: validate input, call one function in `src/server/`, return the response. Do not write multi-step business logic directly inside the route handler (`coding-standards.md`, Structure).
4. Every Prisma query the called function makes on `Document`, `Page`, `TextBlock`, or `PageAsset` must filter by the authenticated user's ID at the database level — never filter only in application code after fetching broader data (`security.md`, Authentication and access).
5. If the route triggers an AI transcription call or account creation, apply rate limiting per user/IP (`security.md`, Rate limiting).
6. On any error, return a generic, safe message to the client. Never include stack traces, raw database errors, or third-party API error bodies in the response. Log the full detail server-side only (`coding-standards.md`, Error handling; `security.md`, Data exposure).
7. Never return another user's data, even partially, in a list or aggregate response (`security.md`, Data exposure).
8. If the route is a webhook receiver (e.g. Flutterwave), do not apply this session-based pattern — use the `flutterwave-billing-integration` skill instead, since webhook trust is verified differently.

## Code skeleton

```typescript
// src/app/api/documents/[id]/route.ts
import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "@/server/auth";
import { getDocumentForUser } from "@/server/documents";

export async function GET(req: NextRequest, { params }: { params: { id: string } }) {
  const session = await getServerSession();
  if (!session?.userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const document = await getDocumentForUser(params.id, session.userId);
    if (!document) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }
    return NextResponse.json(document);
  } catch (err) {
    console.error("GET /api/documents/[id] failed", err); // full detail server-side only
    return NextResponse.json({ error: "Something went wrong" }, { status: 500 });
  }
}

// src/server/documents.ts — business logic lives here, not in the route handler
import { prisma } from "@/server/db";

export async function getDocumentForUser(documentId: string, userId: string) {
  return prisma.document.findFirst({
    where: { id: documentId, userId }, // scoped at the database level, not filtered after fetch
    include: { pages: { include: { blocks: true, assets: true } } },
  });
}
```

## Traps

- Fetching a document by ID alone, then checking `document.userId === session.userId` in application code afterward instead of scoping the query itself.
- Writing the Prisma query and business rules directly inside the route handler instead of in `src/server/`.
- Returning a caught error's raw message or stack trace to the client.
- Forgetting rate limiting on an AI-triggering or account-creation route.
- Applying this pattern to a webhook route, which needs signature verification instead of session checks.

## Verify before done

- [ ] The route rejects requests with no valid session before any other logic runs.
- [ ] Every database query scoped to a user filters by `userId` in the `where` clause itself.
- [ ] The route handler only validates input and calls a `src/server/` function.
- [ ] Errors returned to the client contain no internal detail; full detail is logged server-side.
- [ ] Rate limiting is applied if the route triggers an AI call or creates an account.
- [ ] Tests written: request with no session returns 401; request for another user's document returns not-found (not the other user's data); a valid request returns only the requesting user's data.