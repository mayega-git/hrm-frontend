import "server-only";

import { NextRequest } from "next/server";
import { requirePermissionRoute } from "@ksm/shared/server/handlers";
import {
  listEmployeeInvitationRequests,
  type EmployeeInvitationRequestStatus,
} from "@ksm/shared/server/ksm/modules/employees";

export async function GET(request: NextRequest) {
  return requirePermissionRoute(
    ["hrm:employee:create", "hrm:recruitment:create", "hrm:employee:read", "tenant:admin"],
    async (session) => {
      const rawStatus = request.nextUrl.searchParams.get("status");
      const status = rawStatus ? (rawStatus as EmployeeInvitationRequestStatus) : undefined;
      const requests = await listEmployeeInvitationRequests(session, status);
      return Response.json({ ok: true, data: requests });
    },
  );
}
