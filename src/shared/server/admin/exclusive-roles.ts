import "server-only";

import {
  isManagementFunctionCode,
  normalizeRoleCode,
  SINGLE_HOLDER_FUNCTION_CODES,
} from "@ksm/shared/lib/roles";
import type { AppSession } from "@ksm/shared/lib/types/auth";
import * as adminApi from "@ksm/shared/server/ksm/modules/admin";
import type {
  AdministrationRole,
  AdministrationUser,
  AdministrationUserRoleAssignment,
} from "@ksm/shared/server/ksm/modules/admin";

/**
 * Management functions ("comptes de gestion") that may be held by exactly ONE
 * account at a time. Per the canonical role model the organisation has a single
 * Administrateur des Ressources Humaines and a single Gestionnaire de paie — both non-employee accounts whose
 * credentials the super admin provisions and transmits manually.
 *
 * Plain employees and the SUPER_ADMIN account itself are excluded — the employee
 * role is not exclusive, and the super admin is the org owner (self-assigned at
 * bootstrap), not a function assigned from this screen.
 *
 * Single source of truth, shared by:
 *   - the role-assignments management screen (`/api/admin/role-assignments`)
 *   - the user-creation flow (`/api/admin/users`), which must refuse to assign a
 *     function role that is already held.
 */
export const EXCLUSIVE_FUNCTION_CODES: readonly string[] = SINGLE_HOLDER_FUNCTION_CODES;

export const ROLE_CUMULATION_ERROR_CODE = "ROLE_CUMULATION_FORBIDDEN";

export function isExclusiveFunctionCode(code: string): boolean {
  return EXCLUSIVE_FUNCTION_CODES.includes(normalizeRoleCode(code));
}

export type RoleCumulationCheckResult =
  | { allowed: true }
  | {
      allowed: false;
      existingFunctionCode: string;
      candidateCode: string;
    };

/**
 * Enforce the HRM single-function rule: an account may carry EMPLOYEE (and/or
 * the SUPER_ADMIN platform meta-role) plus AT MOST ONE HRM business function
 * from {@link MANAGEMENT_FUNCTION_CODES}.
 *
 * - Non-function roles (`EMPLOYEE`, `SUPER_ADMIN`, `OWNER`, ...) are always permitted.
 * - Assigning the same management function the user already holds is idempotent (allowed).
 * - Assigning a different management function when the user already holds one is forbidden.
 */
export function checkRoleCumulation(
  existingRoleCodes: readonly string[],
  candidateRoleCode: string,
): RoleCumulationCheckResult {
  const candidateCode = normalizeRoleCode(candidateRoleCode);
  if (!isManagementFunctionCode(candidateCode)) {
    return { allowed: true };
  }

  const existingFunctions = existingRoleCodes
    .map(normalizeRoleCode)
    .filter(isManagementFunctionCode);

  if (existingFunctions.includes(candidateCode)) {
    return { allowed: true };
  }

  const conflict = existingFunctions.find((code) => code !== candidateCode);
  if (conflict) {
    return {
      allowed: false,
      existingFunctionCode: conflict,
      candidateCode,
    };
  }

  return { allowed: true };
}

/**
 * Check a batch of roles being assigned at account creation so at most one
 * distinct management function can be requested at once.
 */
export function checkBatchRoleCumulation(roleCodes: readonly string[]): RoleCumulationCheckResult {
  const seen: string[] = [];
  for (const raw of roleCodes) {
    const check = checkRoleCumulation(seen, raw);
    if (!check.allowed) return check;
    const code = normalizeRoleCode(raw);
    if (isManagementFunctionCode(code) && !seen.includes(code)) {
      seen.push(code);
    }
  }
  return { allowed: true };
}

function cumulationConflictResponse(
  message: string,
  details: Record<string, unknown>,
): Response {
  return Response.json(
    {
      ok: false,
      status: 409,
      errorCode: ROLE_CUMULATION_ERROR_CODE,
      message,
      details,
    },
    { status: 409 },
  );
}

/**
 * Server-side guard verifying that assigning `targetRole` to `userId` does not
 * violate the single-function-per-account rule. Returns a 409 Response when
 * forbidden, or `null` when permitted.
 */
export async function assertNoRoleCumulation(params: {
  userId: string;
  targetRole: AdministrationRole;
  session: AppSession;
  roles?: AdministrationRole[];
  userAssignments?: AdministrationUserRoleAssignment[];
}): Promise<Response | null> {
  const { userId, targetRole, session } = params;
  const candidateCode = normalizeRoleCode(targetRole.code);
  if (!isManagementFunctionCode(candidateCode)) {
    return null;
  }

  const [roles, assignments] = await Promise.all([
    params.roles ? Promise.resolve(params.roles) : adminApi.listRoles(session),
    params.userAssignments
      ? Promise.resolve(params.userAssignments)
      : adminApi.listUserRoles(userId, session),
  ]);

  const roleById = new Map(roles.map((r) => [r.id, r]));
  const existingRoles = assignments
    .map((a) => roleById.get(a.roleId))
    .filter((r): r is AdministrationRole => Boolean(r));

  const check = checkRoleCumulation(
    existingRoles.map((r) => r.code),
    candidateCode,
  );
  if (check.allowed) {
    return null;
  }

  const existingRole = existingRoles.find(
    (r) => normalizeRoleCode(r.code) === check.existingFunctionCode,
  );
  const existingLabel = existingRole?.name ?? check.existingFunctionCode;

  return cumulationConflictResponse(
    `Impossible d'attribuer "${targetRole.name}" : ce compte occupe déjà la fonction "${existingLabel}".`,
    {
      userId,
      targetRoleId: targetRole.id,
      targetRoleCode: check.candidateCode,
      existingFunctionCode: check.existingFunctionCode,
    },
  );
}

/**
 * Server-side guard for account-creation batches (`assignments`). Returns a 409
 * Response if more than one distinct management function is requested.
 */
export function assertBatchRoleCumulation(requestedRoles: readonly AdministrationRole[]): Response | null {
  const check = checkBatchRoleCumulation(requestedRoles.map((r) => r.code));
  if (check.allowed) {
    return null;
  }

  const firstRole = requestedRoles.find(
    (r) => normalizeRoleCode(r.code) === check.existingFunctionCode,
  );
  const secondRole = requestedRoles.find(
    (r) => normalizeRoleCode(r.code) === check.candidateCode,
  );
  const firstLabel = firstRole?.name ?? check.existingFunctionCode;
  const secondLabel = secondRole?.name ?? check.candidateCode;

  return cumulationConflictResponse(
    `Un compte ne peut pas cumuler plusieurs fonctions métier ("${firstLabel}" et "${secondLabel}").`,
    {
      existingFunctionCode: check.existingFunctionCode,
      targetRoleCode: check.candidateCode,
    },
  );
}

export type RoleHolder = {
  userId: string;
  username: string;
  email: string;
  assignmentId: string;
};

/**
 * Scan every tenant account for assignments of the given role ids. There is no
 * KSM endpoint to list holders by role, so we fan out over the user list. The
 * function set is small and held by few people, so the result map stays tiny.
 */
export async function holdersByRole(
  users: AdministrationUser[],
  roleIds: Set<string>,
  session: AppSession,
): Promise<Map<string, RoleHolder[]>> {
  const byRole = new Map<string, RoleHolder[]>();
  if (roleIds.size === 0) return byRole;
  const perUser = await Promise.all(
    users.map(async (u) => {
      try {
        const assignments = await adminApi.listUserRoles(u.id, session);
        return { user: u, assignments };
      } catch {
        return { user: u, assignments: [] };
      }
    }),
  );
  for (const { user, assignments } of perUser) {
    for (const a of assignments) {
      if (!roleIds.has(a.roleId)) continue;
      const list = byRole.get(a.roleId) ?? [];
      list.push({
        userId: user.id,
        username: user.username,
        email: user.email,
        assignmentId: a.id,
      });
      byRole.set(a.roleId, list);
    }
  }
  return byRole;
}
