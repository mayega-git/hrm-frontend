import "server-only";

import { NextRequest } from "next/server";
import { requirePermissionRoute } from "@ksm/shared/server/handlers";
import {
  getEmployeeInvitationRequest,
  type MobileOperator,
  type PaymentChannel,
} from "@ksm/shared/server/ksm/modules/employees";
import { executeValidatedEmployeeInvite } from "@ksm/shared/server/orchestration/create-employee";

type Context = { params: Promise<{ requestId: string }> };

export async function POST(request: NextRequest, { params }: Context) {
  const { requestId } = await params;
  return requirePermissionRoute("tenant:admin", async (session) => {
    const req = await getEmployeeInvitationRequest(requestId, session);
    const body = (await request.json().catch(() => ({}))) as { requestedRoleCode?: string | null };
    const categoryNum = Number(req.category ?? "1");

    const result = await executeValidatedEmployeeInvite(
      {
        requestId: req.id,
        agencyId: req.agencyId,
        managerId: req.managerId ?? undefined,
        email: req.email,
        firstName: req.firstName ?? "",
        lastName: req.lastName ?? "",
        phoneNumber: req.phoneNumber ?? undefined,
        numCnps: req.cnpsNumber,
        matricule: req.matricule ?? undefined,
        requestedRoleCode:
          body.requestedRoleCode !== undefined ? body.requestedRoleCode : req.requestedRoleCode,
        categorie: Number.isFinite(categoryNum) && categoryNum > 0 ? categoryNum : 1,
        echelon: req.echelon ?? undefined,
        dateEmbauche: req.hireDate,
        departmentCode: req.department ?? undefined,
        modePaiement: (req.paymentChannel as PaymentChannel | null) ?? undefined,
        compteBancaire: req.iban ?? undefined,
        numMobileMoney: req.mobileNumber ?? undefined,
        operateurMm: (req.mobileOperator as MobileOperator | null) ?? undefined,
        contractType: req.contractType ?? undefined,
        jobTitle: req.jobTitle ?? undefined,
        salaireBase: req.baseSalary ?? undefined,
      },
      session,
    );

    return Response.json({ ok: true, data: result });
  });
}
