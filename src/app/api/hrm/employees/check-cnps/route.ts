import "server-only";

import type { NextRequest } from "next/server";

import { requirePermissionRoute } from "@ksm/shared/server/handlers";
import { checkCnpsAvailability } from "@ksm/shared/server/ksm/modules/employees";

export async function GET(request: NextRequest) {
  // tenant:admin : l'administrateur système invite sans avoir de droit d'écriture hrm (lecture seule).
  return requirePermissionRoute(["hrm:employee:create", "tenant:admin"], async (session) => {
    const value = request.nextUrl.searchParams.get("value") ?? "";
    if (!value.trim()) {
      return Response.json({ ok: true, data: true });
    }
    const available = await checkCnpsAvailability(value, session);
    return Response.json({ ok: true, data: available });
  });
}
