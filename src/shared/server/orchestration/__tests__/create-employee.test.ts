import { beforeEach, describe, expect, it, vi } from "vitest";
import type { AppSession } from "@ksm/shared/lib/types/auth";

vi.mock("server-only", () => ({}));

const mocks = vi.hoisted(() => ({
  checkCnpsAvailability: vi.fn(),
  inviteOrganizationEmployee: vi.fn(),
  cancelEmployeeInvitation: vi.fn(),
  createEmployee: vi.fn(),
  createEmployeeInvitationRequest: vi.fn(),
  markInvitationRequestInvited: vi.fn(),
  listDocumentSequences: vi.fn(),
  upsertDocumentSequence: vi.fn(),
  upsertPersonalInfo: vi.fn(),
  addDependent: vi.fn(),
  listRoles: vi.fn(),
  assignRole: vi.fn(),
  createRole: vi.fn(),
}));

vi.mock("@ksm/shared/server/ksm/modules/employees", () => ({
  checkCnpsAvailability: mocks.checkCnpsAvailability,
  inviteOrganizationEmployee: mocks.inviteOrganizationEmployee,
  cancelEmployeeInvitation: mocks.cancelEmployeeInvitation,
  createEmployee: mocks.createEmployee,
  createEmployeeInvitationRequest: mocks.createEmployeeInvitationRequest,
  markInvitationRequestInvited: mocks.markInvitationRequestInvited,
  addDependent: mocks.addDependent,
}));

vi.mock("@ksm/shared/server/ksm/modules/settings", () => ({
  listDocumentSequences: mocks.listDocumentSequences,
  upsertDocumentSequence: mocks.upsertDocumentSequence,
}));

vi.mock("@ksm/shared/server/ksm/modules/employee-profile", () => ({
  upsertPersonalInfo: mocks.upsertPersonalInfo,
}));

vi.mock("@ksm/shared/server/ksm/modules/admin", () => ({
  listRoles: mocks.listRoles,
  assignRole: mocks.assignRole,
  createRole: mocks.createRole,
}));

vi.mock("@ksm/shared/server/logger", () => ({
  logger: { info: vi.fn(), error: vi.fn(), warn: vi.fn() },
}));

import {
  executeValidatedEmployeeInvite,
  initiateEmployeeInvitationRequest,
} from "../create-employee";

const SESSION: AppSession = {
  accessToken: "tok",
  expiresAt: 9999999999,
  user: {
    userId: "u-admin",
    actorId: "a-admin",
    tenantId: "t-1",
    email: "admin@yowyob.com",
    fullName: "Admin",
    permissions: ["tenant:admin"],
    roles: ["OWNER"],
  },
  workspace: {
    tenantId: "t-1",
    organizationId: "org-1",
  },
};

const BASE_INPUT = {
  requestId: "req-1",
  firstName: "Alice",
  lastName: "Ngo",
  email: "alice@yowyob.com",
  numCnps: "CNPS-901",
  requestedRoleCode: "MANAGER",
  categorie: 7,
  dateEmbauche: "2026-05-01",
};

describe("create-employee invitation orchestration", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.listDocumentSequences.mockResolvedValue([{ documentType: "HRM_MATRICULE" }]);
    mocks.listRoles.mockResolvedValue([
      { id: "r-emp", code: "EMPLOYEE", name: "Employee" },
      { id: "r-mgr", code: "MANAGER", name: "Manager" },
    ]);
  });

  it("initiates pending invitation request for HR/Directeur des Ressources Humaines", async () => {
    mocks.createEmployeeInvitationRequest.mockResolvedValue({
      id: "req-1",
      status: "PENDING_ADMIN_VALIDATION",
    });

    const res = await initiateEmployeeInvitationRequest(BASE_INPUT, SESSION);
    expect(res.mode).toBe("PENDING_ADMIN_VALIDATION");
    expect(mocks.createEmployeeInvitationRequest).toHaveBeenCalledWith(
      expect.objectContaining({
        email: "alice@yowyob.com",
        cnpsNumber: "CNPS-901",
        requestedRoleCode: "MANAGER",
      }),
      SESSION,
    );
  });

  it("email sans compte Yowyob: signale ACCOUNT_NOT_FOUND sans erreur", async () => {
    mocks.createEmployeeInvitationRequest.mockResolvedValue({
      email: "inconnu@example.test",
      status: "ACCOUNT_NOT_FOUND",
    });

    const res = await initiateEmployeeInvitationRequest(
      { ...BASE_INPUT, email: " Inconnu@Example.test " },
      SESSION,
    );
    expect(res).toEqual({ mode: "ACCOUNT_NOT_FOUND", email: "inconnu@example.test" });
  });

  it("stops at step 1 when CNPS is duplicate without calling invite", async () => {
    mocks.checkCnpsAvailability.mockResolvedValue(false);

    await expect(executeValidatedEmployeeInvite(BASE_INPUT, SESSION)).rejects.toMatchObject({
      status: 409,
      errorCode: "DUPLICATE_CNPS",
    });
    expect(mocks.inviteOrganizationEmployee).not.toHaveBeenCalled();
  });

  it("runs 4-step validated invitation carrying the EMPLOYEE role + HRM creation", async () => {
    mocks.checkCnpsAvailability.mockResolvedValue(true);
    mocks.inviteOrganizationEmployee.mockResolvedValue({
      id: "mem-1",
      organizationId: "org-1",
      userId: "u-alice",
      actorId: "a-alice",
      status: "PENDING",
    });
    mocks.createEmployee.mockResolvedValue({
      id: "emp-1",
      matricule: "EMP000010",
      actorId: "a-alice",
      status: "ACTIVE",
    });
    mocks.markInvitationRequestInvited.mockResolvedValue({ id: "req-1", status: "INVITED" });
    mocks.assignRole.mockResolvedValue({});

    const res = await executeValidatedEmployeeInvite(BASE_INPUT, SESSION);
    expect(res.mode).toBe("INVITED");
    expect(res.membershipId).toBe("mem-1");
    expect(res.employeeId).toBe("emp-1");
    expect(res.invitationRoleId).toBe("r-emp");
    expect(mocks.inviteOrganizationEmployee).toHaveBeenCalledWith(
      "org-1",
      expect.objectContaining({ email: "alice@yowyob.com", roleId: "r-emp" }),
      SESSION,
    );
    // La fonction metier (MANAGER) reste attribuee directement, au mieux, apres l'invitation.
    expect(mocks.assignRole).toHaveBeenCalledTimes(1);
    expect(mocks.assignRole).toHaveBeenCalledWith(
      "u-alice",
      expect.objectContaining({ roleId: "r-mgr" }),
      SESSION,
    );
    expect(mocks.cancelEmployeeInvitation).not.toHaveBeenCalled();
    expect(mocks.markInvitationRequestInvited).toHaveBeenCalledWith(
      "req-1",
      { organizationMembershipId: "mem-1", hrmEmployeeId: "emp-1" },
      SESSION,
    );
  });

  it("transmits managerId when provided and omits it when absent on initiation", async () => {
    mocks.createEmployeeInvitationRequest.mockResolvedValue({
      id: "req-mgr",
      status: "PENDING_ADMIN_VALIDATION",
    });

    await initiateEmployeeInvitationRequest({ ...BASE_INPUT, managerId: "emp-mgr-1" }, SESSION);
    expect(mocks.createEmployeeInvitationRequest).toHaveBeenLastCalledWith(
      expect.objectContaining({ managerId: "emp-mgr-1" }),
      SESSION,
    );

    await initiateEmployeeInvitationRequest({ ...BASE_INPUT, managerId: "" }, SESSION);
    const secondCallBody = mocks.createEmployeeInvitationRequest.mock.calls.at(-1)?.[0] as Record<
      string,
      unknown
    >;
    expect("managerId" in secondCallBody).toBe(false);
  });

  it("forwards managerId to createEmployee during validated invitation", async () => {
    mocks.checkCnpsAvailability.mockResolvedValue(true);
    mocks.inviteOrganizationEmployee.mockResolvedValue({
      id: "mem-mgr",
      organizationId: "org-1",
      userId: "u-alice",
      actorId: "a-alice",
      status: "PENDING",
    });
    mocks.createEmployee.mockResolvedValue({
      id: "emp-1",
      matricule: "EMP000010",
      actorId: "a-alice",
      status: "ACTIVE",
    });
    mocks.markInvitationRequestInvited.mockResolvedValue({ id: "req-1", status: "INVITED" });
    mocks.assignRole.mockResolvedValue({});

    await executeValidatedEmployeeInvite({ ...BASE_INPUT, managerId: "emp-mgr-1" }, SESSION);
    expect(mocks.createEmployee).toHaveBeenCalledWith(
      expect.objectContaining({ managerId: "emp-mgr-1" }),
      SESSION,
      undefined,
    );
  });

  it("forwards the invitation request agency to createEmployee, and none when absent", async () => {
    mocks.checkCnpsAvailability.mockResolvedValue(true);
    mocks.inviteOrganizationEmployee.mockResolvedValue({
      id: "mem-ag",
      organizationId: "org-1",
      userId: "u-alice",
      actorId: "a-alice",
      status: "PENDING",
    });
    mocks.createEmployee.mockResolvedValue({
      id: "emp-ag",
      matricule: "EMP000014",
      actorId: "a-alice",
      status: "ACTIVE",
    });
    mocks.markInvitationRequestInvited.mockResolvedValue({ id: "req-1", status: "INVITED" });
    mocks.assignRole.mockResolvedValue({});

    await executeValidatedEmployeeInvite({ ...BASE_INPUT, agencyId: "ag-1" }, SESSION);
    expect(mocks.createEmployee).toHaveBeenLastCalledWith(expect.any(Object), SESSION, "ag-1");

    await executeValidatedEmployeeInvite({ ...BASE_INPUT, agencyId: null }, SESSION);
    expect(mocks.createEmployee).toHaveBeenLastCalledWith(expect.any(Object), SESSION, undefined);
  });

  it("finds the EMPLOYEE role even when its code carries a scope suffix", async () => {
    mocks.listRoles.mockResolvedValue([{ id: "r-emp-org", code: "EMPLOYEE#ORGANIZATION:org-1", name: "Employee" }]);
    mocks.checkCnpsAvailability.mockResolvedValue(true);
    mocks.inviteOrganizationEmployee.mockResolvedValue({
      id: "mem-s",
      organizationId: "org-1",
      userId: "u-alice",
      actorId: "a-alice",
      status: "PENDING",
    });
    mocks.createEmployee.mockResolvedValue({ id: "emp-s", matricule: "EMP000011", actorId: "a-alice", status: "ACTIVE" });
    mocks.markInvitationRequestInvited.mockResolvedValue({ id: "req-1", status: "INVITED" });

    await executeValidatedEmployeeInvite({ ...BASE_INPUT, requestedRoleCode: undefined }, SESSION);
    expect(mocks.inviteOrganizationEmployee).toHaveBeenCalledWith(
      "org-1",
      expect.objectContaining({ roleId: "r-emp-org" }),
      SESSION,
    );
    expect(mocks.createRole).not.toHaveBeenCalled();
  });

  it("creates the EMPLOYEE role in the organization when it is missing, then invites with its id", async () => {
    mocks.listRoles.mockResolvedValue([]);
    mocks.createRole.mockResolvedValue({ id: "r-emp-new", code: "EMPLOYEE", name: "Employee" });
    mocks.checkCnpsAvailability.mockResolvedValue(true);
    mocks.inviteOrganizationEmployee.mockResolvedValue({
      id: "mem-p",
      organizationId: "org-1",
      userId: "u-alice",
      actorId: "a-alice",
      status: "PENDING",
    });
    mocks.createEmployee.mockResolvedValue({ id: "emp-p", matricule: "EMP000012", actorId: "a-alice", status: "ACTIVE" });
    mocks.markInvitationRequestInvited.mockResolvedValue({ id: "req-1", status: "INVITED" });

    await executeValidatedEmployeeInvite({ ...BASE_INPUT, requestedRoleCode: undefined }, SESSION);
    expect(mocks.createRole).toHaveBeenCalledTimes(1);
    const [body, session] = mocks.createRole.mock.calls[0];
    expect(session).toBe(SESSION);
    expect(body).toMatchObject({ code: "EMPLOYEE", scopeType: "ORGANIZATION" });
    expect(body.permissions).toEqual(expect.arrayContaining(["hrm:employee:read", "hrm:leave:create"]));
    expect(body.permissions.every((p: string) => p.startsWith("hrm:"))).toBe(true);
    expect(body.permissions.some((p: string) => /:(approve|manage|terminate|suspend|run)$/.test(p))).toBe(false);
    expect(mocks.inviteOrganizationEmployee).toHaveBeenCalledWith(
      "org-1",
      expect.objectContaining({ roleId: "r-emp-new" }),
      SESSION,
    );
  });

  it("re-reads the roles when the creation is refused, and uses the role created concurrently", async () => {
    mocks.listRoles
      .mockResolvedValueOnce([])
      .mockResolvedValue([{ id: "r-emp-race", code: "EMPLOYEE", name: "Employee" }]);
    mocks.createRole.mockRejectedValue(new Error("409 role already exists"));
    mocks.checkCnpsAvailability.mockResolvedValue(true);
    mocks.inviteOrganizationEmployee.mockResolvedValue({
      id: "mem-r",
      organizationId: "org-1",
      userId: "u-alice",
      actorId: "a-alice",
      status: "PENDING",
    });
    mocks.createEmployee.mockResolvedValue({ id: "emp-r", matricule: "EMP000013", actorId: "a-alice", status: "ACTIVE" });
    mocks.markInvitationRequestInvited.mockResolvedValue({ id: "req-1", status: "INVITED" });

    await executeValidatedEmployeeInvite({ ...BASE_INPUT, requestedRoleCode: undefined }, SESSION);
    expect(mocks.inviteOrganizationEmployee).toHaveBeenCalledWith(
      "org-1",
      expect.objectContaining({ roleId: "r-emp-race" }),
      SESSION,
    );
  });

  it("refuses to invite when the EMPLOYEE role cannot be found or created, instead of creating a role-less member", async () => {
    mocks.listRoles.mockResolvedValue([]);
    mocks.createRole.mockRejectedValue(new Error("403 forbidden"));
    mocks.checkCnpsAvailability.mockResolvedValue(true);

    await expect(executeValidatedEmployeeInvite(BASE_INPUT, SESSION)).rejects.toMatchObject({
      status: 409,
      errorCode: "EMPLOYEE_ROLE_MISSING",
    });
    expect(mocks.inviteOrganizationEmployee).not.toHaveBeenCalled();
    expect(mocks.createEmployee).not.toHaveBeenCalled();
  });

  it("compensates by cancelling invitation when HRM employee creation fails", async () => {
    mocks.checkCnpsAvailability.mockResolvedValue(true);
    mocks.inviteOrganizationEmployee.mockResolvedValue({
      id: "mem-rollback",
      organizationId: "org-1",
      userId: "u-alice",
      actorId: "a-alice",
      status: "PENDING",
    });
    mocks.createEmployee.mockRejectedValue(new Error("DB failure"));
    mocks.cancelEmployeeInvitation.mockResolvedValue(undefined);

    await expect(executeValidatedEmployeeInvite(BASE_INPUT, SESSION)).rejects.toThrow("DB failure");
    expect(mocks.cancelEmployeeInvitation).toHaveBeenCalledWith("mem-rollback", SESSION);
    expect(mocks.markInvitationRequestInvited).not.toHaveBeenCalled();
  });
});
