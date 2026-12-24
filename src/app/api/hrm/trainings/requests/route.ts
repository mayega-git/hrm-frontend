import "server-only";

import type { NextRequest } from "next/server";

import { requirePermissionRoute } from "@ksm/shared/server/handlers";
import * as trainingsApi from "@ksm/shared/server/ksm/modules/trainings";
import { findMyEmployee } from "@ksm/shared/server/orchestration/find-my-employee";

/** HR Admin: list all training requests (optionally filtered by status). */
export async function GET(request: NextRequest) {
  return requirePermissionRoute(["hrm:training:manage", "tenant:admin"], async (session) => {
    const { searchParams } = new URL(request.url);
    const status = searchParams.get("status") as trainingsApi.TrainingRequestStatus | null;
    const organizationId = searchParams.get("organizationId") ?? undefined;
    const data = await trainingsApi.listTrainingRequestsByOrganization(session, {
      organizationId,
      status: status ?? undefined,
    });
    return Response.json({ ok: true, data });
  });
}

/** Employee self-service: submit a training request for manager/Directeur des Ressources Humaines approval. */
export async function POST(request: NextRequest) {
  return requirePermissionRoute("hrm:training:request", async (session) => {
    const employee = await findMyEmployee(session);
    if (!employee) {
      return Response.json(
        {
          ok: false,
          status: 404,
          errorCode: "NO_EMPLOYEE",
          message: "No employee profile bound to this account.",
        },
        { status: 404 },
      );
    }
    const body = (await request.json()) as { trainingId: string; motivation?: string | null };
    const data = await trainingsApi.requestTraining(
      { trainingId: body.trainingId, employeeId: employee.id, motivation: body.motivation ?? null },
      session,
    );
    return Response.json({ ok: true, data }, { status: 201 });
  });
}
