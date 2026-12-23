import { requirePermissionRoute } from "@ksm/shared/server/handlers";
import { listPayrollRuns } from "@ksm/shared/server/ksm/modules/payroll";

export async function GET() {
  return requirePermissionRoute("hrm:payroll:read", async (session) => {
    const runs = await listPayrollRuns(session, session.workspace?.organizationId ?? undefined);
    return Response.json({ ok: true, data: runs });
  });
}
