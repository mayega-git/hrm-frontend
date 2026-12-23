import "server-only";

import { NextRequest } from "next/server";
import { requirePermissionRoute } from "@ksm/shared/server/handlers";
import {
  cancelInvitationRequest,
  getEmployeeInvitationRequest,
} from "@ksm/shared/server/ksm/modules/employees";
import { hasPermission } from "@ksm/shared/server/permissions";

type Context = { params: Promise<{ requestId: string }> };

export async function DELETE(_request: NextRequest, { params }: Context) {
  const { requestId } = await params;
  return requirePermissionRoute(
    ["hrm:employee:create", "hrm:recruitment:create", "tenant:admin"],
    async (session) => {
      const existing = await getEmployeeInvitationRequest(requestId, session);
      const isRequester = existing.requestedByUserId === session.user.userId;
      const isAdmin = hasPermission(session, "tenant:admin");
      if (!isRequester && !isAdmin) {
        return Response.json(
          {
            ok: false,
            status: 403,
            errorCode: "FORBIDDEN",
            message: "Only the requester or an administrator can cancel this invitation request.",
          },
          { status: 403 },
        );
      }
      const cancelled = await cancelInvitationRequest(requestId, session);
      return Response.json({ ok: true, data: cancelled });
    },
  );
}
