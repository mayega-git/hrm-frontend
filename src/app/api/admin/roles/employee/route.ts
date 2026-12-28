import "server-only";

import { requirePermissionRoute } from "@ksm/shared/server/handlers";
import { ensureEmployeeRole } from "@ksm/shared/server/orchestration/employee-role";

/**
 * TEMPORAIRE : appelee par le bouton « Creer le role EMPLOYEE » de Roles & acces, pour savoir si le
 * noyau accepte la creation avant de gaspiller un compte de test. Un refus du noyau remonte avec son
 * message. A retirer avec le bouton quand la creation automatique est validee.
 */
export async function POST() {
  return requirePermissionRoute("administration:roles:write", async (session) => {
    const { role, created } = await ensureEmployeeRole(session);
    return Response.json(
      { ok: true, data: { status: created ? "CREATED" : "EXISTS", roleId: role.id, code: role.code } },
      { status: created ? 201 : 200 },
    );
  });
}
