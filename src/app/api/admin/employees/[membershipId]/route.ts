import "server-only";

import { requirePermissionRoute } from "@ksm/shared/server/handlers";
import { cancelEmployeeInvitation } from "@ksm/shared/server/ksm/modules/employees";

type Context = { params: Promise<{ membershipId: string }> };

export async function DELETE(_request: Request, { params }: Context) {
  const { membershipId } = await params;
  return requirePermissionRoute("tenant:admin", async (session) => {
    await cancelEmployeeInvitation(membershipId, session);
    return Response.json({ ok: true });
  });
}
