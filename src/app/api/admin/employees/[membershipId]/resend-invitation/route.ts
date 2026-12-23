import "server-only";

import { requirePermissionRoute } from "@ksm/shared/server/handlers";
import { resendEmployeeInvitation } from "@ksm/shared/server/ksm/modules/employees";

type Context = { params: Promise<{ membershipId: string }> };

export async function POST(_request: Request, { params }: Context) {
  const { membershipId } = await params;
  return requirePermissionRoute("tenant:admin", async (session) => {
    const updated = await resendEmployeeInvitation(membershipId, session);
    return Response.json({ ok: true, data: updated });
  });
}
