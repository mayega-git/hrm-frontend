import "server-only";

import { NextRequest } from "next/server";
import { requirePermissionRoute } from "@ksm/shared/server/handlers";
import { rejectInvitationRequest } from "@ksm/shared/server/ksm/modules/employees";

type Context = { params: Promise<{ requestId: string }> };

export async function POST(request: NextRequest, { params }: Context) {
  const { requestId } = await params;
  return requirePermissionRoute("tenant:admin", async (session) => {
    const body = (await request.json().catch(() => ({}))) as { reason?: string };
    const updated = await rejectInvitationRequest(requestId, body.reason, session);
    return Response.json({ ok: true, data: updated });
  });
}
