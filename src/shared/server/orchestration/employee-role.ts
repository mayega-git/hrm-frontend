import "server-only";

import { normalizeRoleCode } from "@ksm/shared/lib/roles";
import type { AppSession } from "@ksm/shared/lib/types/auth";
import {
  createRole,
  listRoles,
  type AdministrationRole,
} from "@ksm/shared/server/ksm/modules/admin";

export const EMPLOYEE_ROLE_CODE = "EMPLOYEE";

/**
 * Droits de self-service du role EMPLOYEE : ceux de la migration de reference du noyau (V68) et de
 * ses complements (V72 missions, V75 onboarding, V93 formations). Lecture de son propre dossier et
 * creation de ses propres demandes, jamais de validation.
 */
export const EMPLOYEE_ROLE_PERMISSIONS = [
  "hrm:employee:read",
  "hrm:contract:read",
  "hrm:dependent:read",
  "hrm:leave:create",
  "hrm:leave:read",
  "hrm:loan:create",
  "hrm:loan:read",
  "hrm:expense:create",
  "hrm:expense:read",
  "hrm:timesheet:create",
  "hrm:timesheet:read",
  "hrm:mission:read",
  "hrm:mission:accept",
  "hrm:training:read",
  "hrm:training:request",
  "hrm:review:read",
  "hrm:medical:read",
  "hrm:payroll:read",
  "hrm:skill:read",
  "hrm:onboarding:read",
];

export function findEmployeeRole(roles: AdministrationRole[]): AdministrationRole | undefined {
  return roles.find((role) => normalizeRoleCode(role.code) === EMPLOYEE_ROLE_CODE);
}

/** Cree le role EMPLOYEE de l'organisation de la session. Propage l'erreur du noyau telle quelle. */
export function createEmployeeRole(session: AppSession): Promise<AdministrationRole> {
  return createRole(
    {
      code: EMPLOYEE_ROLE_CODE,
      name: "Employee",
      scopeType: "ORGANIZATION",
      permissions: EMPLOYEE_ROLE_PERMISSIONS,
    },
    session,
  );
}

/** Le role EMPLOYEE de l'organisation, cree s'il manque. `created` dit si cet appel l'a cree. */
export async function ensureEmployeeRole(
  session: AppSession,
): Promise<{ role: AdministrationRole; created: boolean }> {
  const existing = findEmployeeRole(await listRoles(session));
  if (existing) return { role: existing, created: false };
  return { role: await createEmployeeRole(session), created: true };
}
