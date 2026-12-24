import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@ksm/shared/server/ksm/modules/admin", () => ({
  listRoles: vi.fn(),
  listUserRoles: vi.fn(),
  revokeRole: vi.fn(),
  assignRole: vi.fn(),
}));

import {
  assertBatchRoleCumulation,
  assertNoRoleCumulation,
  checkBatchRoleCumulation,
  checkRoleCumulation,
  ROLE_CUMULATION_ERROR_CODE,
} from "@ksm/shared/server/admin/exclusive-roles";
import type { AppSession } from "@ksm/shared/lib/types/auth";
import type {
  AdministrationRole,
  AdministrationUserRoleAssignment,
} from "@ksm/shared/server/ksm/modules/admin";

function makeRole(code: string, name = code): AdministrationRole {
  return {
    id: `role-${code}`,
    tenantId: "tenant-1",
    code,
    name,
    scopeType: "ORGANIZATION",
    permissions: [],
  };
}

const dummySession = {
  accessToken: "token",
  expiresAt: 9999999999,
  user: {
    userId: "u-admin",
    actorId: "a-admin",
    tenantId: "tenant-1",
    email: "admin@example.com",
    fullName: "Admin",
    permissions: [],
    roles: ["SUPER_ADMIN#TENANT"],
  },
} satisfies AppSession;

describe("checkRoleCumulation", () => {
  it("accepts EMPLOYEE followed by HR_ADMIN", () => {
    expect(checkRoleCumulation(["EMPLOYEE#ORGANIZATION:org-1"], "HR_ADMIN")).toEqual({
      allowed: true,
    });
  });

  it("refuses HR_DIRECTOR when the account already holds HR_ADMIN", () => {
    expect(
      checkRoleCumulation(["EMPLOYEE#ORGANIZATION:org-1", "HR_ADMIN#ORGANIZATION:org-1"], "HR_DIRECTOR"),
    ).toEqual({
      allowed: false,
      existingFunctionCode: "HR_ADMIN",
      candidateCode: "HR_DIRECTOR",
    });
  });

  it("accepts SUPER_ADMIN plus one management function", () => {
    expect(checkRoleCumulation(["SUPER_ADMIN#TENANT"], "HR_ADMIN")).toEqual({
      allowed: true,
    });
    expect(checkRoleCumulation(["HR_ADMIN#ORGANIZATION:org-1"], "SUPER_ADMIN")).toEqual({
      allowed: true,
    });
  });

  it("refuses a second management function on SUPER_ADMIN", () => {
    expect(
      checkRoleCumulation(["SUPER_ADMIN#TENANT", "HR_ADMIN#ORGANIZATION:org-1"], "HR_DIRECTOR"),
    ).toEqual({
      allowed: false,
      existingFunctionCode: "HR_ADMIN",
      candidateCode: "HR_DIRECTOR",
    });
  });

  it("is idempotent when the same management function is already held", () => {
    expect(checkRoleCumulation(["EMPLOYEE", "HR_ADMIN"], "HR_ADMIN#ORGANIZATION:org-1")).toEqual({
      allowed: true,
    });
  });

  it("always allows EMPLOYEE even alongside an existing management function", () => {
    expect(checkRoleCumulation(["HR_DIRECTOR"], "EMPLOYEE")).toEqual({
      allowed: true,
    });
  });
});

describe("checkBatchRoleCumulation & assertNoRoleCumulation", () => {
  it("rejects batches containing two distinct management functions", () => {
    expect(checkBatchRoleCumulation(["EMPLOYEE", "HR_ADMIN"]).allowed).toBe(true);
    expect(checkBatchRoleCumulation(["SUPER_ADMIN", "HR_ADMIN"]).allowed).toBe(true);
    expect(checkBatchRoleCumulation(["HR_ADMIN", "HR_DIRECTOR"]).allowed).toBe(false);

    const conflict = assertBatchRoleCumulation([makeRole("HR_ADMIN"), makeRole("HR_DIRECTOR")]);
    expect(conflict?.status).toBe(409);
  });

  it("returns 409 ROLE_CUMULATION_FORBIDDEN on conflict and null when allowed", async () => {
    const roles = [makeRole("EMPLOYEE"), makeRole("HR_ADMIN", "Administrateur des Ressources Humaines"), makeRole("HR_DIRECTOR", "Directeur des Ressources Humaines")];
    const assignments: AdministrationUserRoleAssignment[] = [
      {
        id: "assign-1",
        tenantId: "tenant-1",
        userId: "user-1",
        roleId: "role-EMPLOYEE",
        scopeType: "ORGANIZATION",
        scope: "ORGANIZATION:org-1",
      },
      {
        id: "assign-2",
        tenantId: "tenant-1",
        userId: "user-1",
        roleId: "role-HR_ADMIN",
        scopeType: "ORGANIZATION",
        scope: "ORGANIZATION:org-1",
      },
    ];

    const idempotent = await assertNoRoleCumulation({
      userId: "user-1",
      targetRole: roles[1]!,
      session: dummySession,
      roles,
      userAssignments: assignments,
    });
    expect(idempotent).toBeNull();

    const conflict = await assertNoRoleCumulation({
      userId: "user-1",
      targetRole: roles[2]!,
      session: dummySession,
      roles,
      userAssignments: assignments,
    });
    expect(conflict).not.toBeNull();
    expect(conflict!.status).toBe(409);
    const body = (await conflict!.json()) as { errorCode: string; ok: boolean; status: number };
    expect(body.ok).toBe(false);
    expect(body.status).toBe(409);
    expect(body.errorCode).toBe(ROLE_CUMULATION_ERROR_CODE);
  });
});
