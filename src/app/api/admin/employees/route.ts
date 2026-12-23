import "server-only";

import { NextRequest } from "next/server";
import { requirePermissionRoute } from "@ksm/shared/server/handlers";
import {
  listEmployeeInvitationRequests,
  listEmployees,
  listOrganizationMemberships,
} from "@ksm/shared/server/ksm/modules/employees";
import {
  executeValidatedEmployeeInvite,
  type CreateEmployeeOrchestratedInput,
} from "@ksm/shared/server/orchestration/create-employee";

export async function GET() {
  return requirePermissionRoute("tenant:admin", async (session) => {
    const organizationId = session.workspace?.organizationId;
    const [requests, memberships, employees] = await Promise.all([
      listEmployeeInvitationRequests(session),
      organizationId ? listOrganizationMemberships(organizationId, session) : Promise.resolve([]),
      listEmployees(session),
    ]);
    return Response.json({
      ok: true,
      data: { requests, memberships, employees },
    });
  });
}

export async function POST(request: NextRequest) {
  return requirePermissionRoute("tenant:admin", async (session) => {
    const body = (await request.json()) as CreateEmployeeOrchestratedInput;
    const result = await executeValidatedEmployeeInvite(body, session);
    return Response.json({ ok: true, data: result }, { status: 201 });
  });
}
