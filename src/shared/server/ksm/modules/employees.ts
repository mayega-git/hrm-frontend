import "server-only";

import { callKsm } from "@ksm/shared/server/ksm/client";
import type { AppSession } from "@ksm/shared/lib/types/auth";

/* ============================== Enums ============================== */

export type EmployeeStatus = "ACTIVE" | "ON_LEAVE" | "SUSPENDED" | "TERMINATED";
export type ContractType = "CDI" | "CDD" | "STAGE" | "INTERIM";
export type ContractStatusValue = "ACTIVE" | "TRIAL" | "EXPIRED" | "TERMINATED" | "RENEWED";
export type PaymentChannel = "BANK_TRANSFER" | "MTN_MOBILE_MONEY" | "ORANGE_MONEY" | "CASH";
export type MobileOperator = "MTN" | "ORANGE";
export type LeaveType = "ANNUAL" | "SICK" | "MATERNITY" | "PATERNITY" | "UNPAID" | "SPECIAL";

/* ============================== DTOs ============================== */

export type EmployeeResponse = {
  id: string;
  organizationId: string;
  agencyId?: string | null;
  actorId: string;
  managerId?: string | null;
  matricule: string;
  numCnps?: string | null;
  categorie: number;
  echelon?: string | null;
  dateEmbauche: string;
  status: EmployeeStatus;
  departmentCode?: string | null;
  modePaiement?: PaymentChannel | null;
  compteBancaire?: string | null;
  numMobileMoney?: string | null;
  operateurMm?: MobileOperator | null;
  actorDisplayName?: string | null;
  /** file-core file id of the profile photo (nullable). Rendered via /api/files/{id}. */
  photoFileId?: string | null;
};

export type ContractResponse = {
  id: string;
  employeeId: string;
  type: ContractType;
  position?: string | null;
  dateDebut: string;
  dateFin?: string | null;
  salaireBase: number | string;
  avantagesNature?: number | string | null;
  periodeEssai?: number | null;
  status: ContractStatusValue;
  motifFin?: string | null;
  documentFileId?: string | null;
};

export type DependentResponse = {
  id: string;
  employeeId: string;
  nom: string;
  prenom: string;
  dateNaissance: string;
  lienParente: string;
  certificatFileId?: string | null;
};

export type LeaveBalanceResponse = {
  id: string;
  employeeId: string;
  type: LeaveType;
  acquis: number | string;
  pris: number | string;
  soldeRestant: number | string;
  annee: number;
};

/* ============================== Requests ============================== */

export type CreateEmployeeRequest = {
  /** Existing actor linked to an existing yowauth account (required). */
  actorId: string;
  id?: string;
  managerId?: string;
  numCnps?: string;
  categorie: number;
  echelon?: string;
  dateEmbauche: string;
  departmentCode?: string;
  modePaiement?: PaymentChannel;
  compteBancaire?: string;
  numMobileMoney?: string;
  operateurMm?: MobileOperator;
};

export type UpdateEmployeeRequest = {
  numCnps?: string;
  categorie: number;
  echelon?: string;
  departmentCode?: string;
  modePaiement?: PaymentChannel;
  compteBancaire?: string;
  numMobileMoney?: string;
  operateurMm?: MobileOperator;
  managerId?: string | null;
};

export type TerminateEmployeeRequest = { terminationDate: string; reason: string };
export type SuspendEmployeeRequest = { reason: string };

export type AddContractRequest = {
  type: ContractType;
  position?: string;
  dateDebut: string;
  dateFin?: string;
  salaireBase: number;
  avantagesNature?: number;
  periodeEssai?: number;
  documentFileId?: string;
};

export type UpdateContractRequest = {
  type: ContractType;
  position?: string;
  dateDebut: string;
  dateFin?: string;
  salaireBase: number;
  avantagesNature?: number;
  periodeEssai?: number;
};

export type TerminateContractRequest = { motif: string };
export type RenewContractRequest = { newDateFin: string };

export type AddDependentRequest = {
  nom: string;
  prenom: string;
  dateNaissance: string;
  lienParente: string;
};

/* ============================== Calls ============================== */

export function listEmployees(
  session: AppSession,
  filters?: { organizationId?: string; agencyId?: string },
) {
  const orgId = filters?.organizationId ?? session.workspace?.organizationId;
  if (!orgId) {
    throw new Error("organizationId is required to list employees");
  }
  const params = new URLSearchParams({ organizationId: orgId });
  if (filters?.agencyId ?? session.workspace?.agencyId) {
    params.set("agencyId", filters?.agencyId ?? session.workspace!.agencyId!);
  }
  return callKsm<EmployeeResponse[]>(`/api/v1/hrm/employees?${params}`, {}, { session });
}

export function getEmployee(employeeId: string, session: AppSession) {
  return callKsm<EmployeeResponse>(`/api/v1/hrm/employees/${employeeId}`, {}, { session });
}

/**
 * Cree une fiche employe. Le noyau pose l'agence de la fiche depuis l'en-tete X-Agency-Id :
 * `agencyId` la force (ex. agence de la demande d'invitation), sinon l'agence du workspace est utilisee.
 */
export function createEmployee(
  body: CreateEmployeeRequest,
  session: AppSession,
  agencyId?: string | null,
) {
  return callKsm<EmployeeResponse>(
    "/api/v1/hrm/employees",
    { method: "POST", body, ...(agencyId ? { agencyId } : {}) },
    { session },
  );
}

export function updateEmployee(
  employeeId: string,
  body: UpdateEmployeeRequest,
  session: AppSession,
) {
  return callKsm<EmployeeResponse>(
    `/api/v1/hrm/employees/${employeeId}`,
    { method: "PUT", body },
    { session },
  );
}

/** HR-admin: set/clear a given employee's profile photo (fileId from file-core; null clears). */
export function setEmployeePhoto(
  employeeId: string,
  fileId: string | null,
  session: AppSession,
) {
  return callKsm<EmployeeResponse>(
    `/api/v1/hrm/employees/${employeeId}/photo`,
    { method: "PUT", body: { fileId } },
    { session },
  );
}

/** Self-service: the current user sets/clears the photo on their own employee record. */
export function setOwnEmployeePhoto(fileId: string | null, session: AppSession) {
  return callKsm<EmployeeResponse>(
    "/api/v1/hrm/employees/me/photo",
    { method: "PUT", body: { fileId } },
    { session },
  );
}

export function terminateEmployee(
  employeeId: string,
  body: TerminateEmployeeRequest,
  session: AppSession,
) {
  return callKsm<EmployeeResponse>(
    `/api/v1/hrm/employees/${employeeId}/terminate`,
    { method: "PUT", body },
    { session },
  );
}

export function suspendEmployee(
  employeeId: string,
  body: SuspendEmployeeRequest,
  session: AppSession,
) {
  return callKsm<EmployeeResponse>(
    `/api/v1/hrm/employees/${employeeId}/suspend`,
    { method: "PUT", body },
    { session },
  );
}

export function reactivateEmployee(employeeId: string, session: AppSession) {
  return callKsm<EmployeeResponse>(
    `/api/v1/hrm/employees/${employeeId}/reactivate`,
    { method: "PUT" },
    { session },
  );
}

export function listContracts(employeeId: string, session: AppSession) {
  return callKsm<ContractResponse[]>(
    `/api/v1/hrm/employees/${employeeId}/contracts`,
    {},
    { session },
  );
}

export function addContract(
  employeeId: string,
  body: AddContractRequest,
  session: AppSession,
) {
  return callKsm<ContractResponse>(
    `/api/v1/hrm/employees/${employeeId}/contracts`,
    { method: "POST", body },
    { session },
  );
}

export function getContract(employeeId: string, contractId: string, session: AppSession) {
  return callKsm<ContractResponse>(
    `/api/v1/hrm/employees/${employeeId}/contracts/${contractId}`,
    {},
    { session },
  );
}

export function updateContract(
  employeeId: string,
  contractId: string,
  body: UpdateContractRequest,
  session: AppSession,
) {
  return callKsm<ContractResponse>(
    `/api/v1/hrm/employees/${employeeId}/contracts/${contractId}`,
    { method: "PUT", body },
    { session },
  );
}

export function terminateContract(
  employeeId: string,
  contractId: string,
  body: TerminateContractRequest,
  session: AppSession,
) {
  return callKsm<ContractResponse>(
    `/api/v1/hrm/employees/${employeeId}/contracts/${contractId}/terminate`,
    { method: "PUT", body },
    { session },
  );
}

export function renewContract(
  employeeId: string,
  contractId: string,
  body: RenewContractRequest,
  session: AppSession,
) {
  return callKsm<ContractResponse>(
    `/api/v1/hrm/employees/${employeeId}/contracts/${contractId}/renew`,
    { method: "POST", body },
    { session },
  );
}

export function listDependents(employeeId: string, session: AppSession) {
  return callKsm<DependentResponse[]>(
    `/api/v1/hrm/employees/${employeeId}/dependents`,
    {},
    { session },
  );
}

export function addDependent(
  employeeId: string,
  body: AddDependentRequest,
  session: AppSession,
) {
  return callKsm<DependentResponse>(
    `/api/v1/hrm/employees/${employeeId}/dependents`,
    { method: "POST", body },
    { session },
  );
}

export function listLeaveBalances(employeeId: string, annee: number, session: AppSession) {
  return callKsm<LeaveBalanceResponse[]>(
    `/api/v1/hrm/employees/${employeeId}/leave-balances?annee=${annee}`,
    {},
    { session },
  );
}

export function checkCnpsAvailability(value: string, session: AppSession) {
  return callKsm<boolean>(
    `/api/v1/hrm/employees/check-cnps?value=${encodeURIComponent(value)}`,
    {},
    { session },
  );
}

export type OrganizationMembershipResponse = {
  id: string;
  organizationId: string;
  userId?: string | null;
  actorId?: string | null;
  email?: string | null;
  firstName?: string | null;
  lastName?: string | null;
  roleId?: string | null;
  roleName?: string | null;
  status: "PENDING" | "ACTIVE" | "REMOVED" | string;
  matricule?: string | null;
  joinedAt?: string | null;
};

export type InviteOrganizationEmployeeRequest = {
  email: string;
  roleId?: string | null;
  matricule?: string | null;
};

export function listOrganizationMemberships(organizationId: string, session: AppSession) {
  return callKsm<OrganizationMembershipResponse[]>(
    `/api/employees?organizationId=${encodeURIComponent(organizationId)}`,
    {},
    { session },
  );
}

export function inviteOrganizationEmployee(
  organizationId: string,
  body: InviteOrganizationEmployeeRequest,
  session: AppSession,
) {
  return callKsm<OrganizationMembershipResponse>(
    `/api/employees/invite?organizationId=${encodeURIComponent(organizationId)}`,
    { method: "POST", body },
    { session },
  );
}

export function resendEmployeeInvitation(membershipId: string, session: AppSession) {
  return callKsm<OrganizationMembershipResponse>(
    `/api/employees/${membershipId}/resend-invitation`,
    { method: "POST" },
    { session },
  );
}

export function cancelEmployeeInvitation(membershipId: string, session: AppSession) {
  return callKsm<void>(`/api/employees/${membershipId}`, { method: "DELETE" }, { session });
}

export type EmployeeInvitationRequestStatus =
  | "PENDING_ADMIN_VALIDATION"
  | "INVITED"
  | "REJECTED"
  | "CANCELLED";

export type EmployeeInvitationRequestResponse = {
  id: string;
  organizationId: string;
  agencyId: string | null;
  managerId: string | null;
  email: string;
  firstName: string | null;
  lastName: string | null;
  phoneNumber: string | null;
  cnpsNumber: string;
  matricule: string | null;
  requestedRoleCode: string | null;
  hireDate: string;
  department: string | null;
  jobTitle: string | null;
  category: string | null;
  echelon: string | null;
  contractType: string | null;
  baseSalary: number | null;
  paymentChannel: string | null;
  bankName: string | null;
  iban: string | null;
  mobileOperator: string | null;
  mobileNumber: string | null;
  status: EmployeeInvitationRequestStatus | string;
  requestedByUserId: string;
  requestedByActorId: string | null;
  validatedByUserId: string | null;
  rejectionReason: string | null;
  organizationMembershipId: string | null;
  hrmEmployeeId: string | null;
  createdAt: string;
  updatedAt: string;
};

export type InitiateEmployeeInvitationRequestBody = {
  agencyId?: string | null;
  managerId?: string | null;
  email: string;
  firstName?: string | null;
  lastName?: string | null;
  phoneNumber?: string | null;
  cnpsNumber: string;
  matricule?: string | null;
  requestedRoleCode?: string | null;
  hireDate: string;
  department?: string | null;
  jobTitle?: string | null;
  category?: string | null;
  echelon?: string | null;
  contractType?: string | null;
  baseSalary?: number | null;
  paymentChannel?: string | null;
  bankName?: string | null;
  iban?: string | null;
  mobileOperator?: string | null;
  mobileNumber?: string | null;
};

export function listEmployeeInvitationRequests(
  session: AppSession,
  status?: EmployeeInvitationRequestStatus,
) {
  const qs = status ? `?status=${encodeURIComponent(status)}` : "";
  return callKsm<EmployeeInvitationRequestResponse[]>(
    `/api/v1/hrm/employee-invitation-requests${qs}`,
    {},
    { session },
  );
}

export function getEmployeeInvitationRequest(requestId: string, session: AppSession) {
  return callKsm<EmployeeInvitationRequestResponse>(
    `/api/v1/hrm/employee-invitation-requests/${requestId}`,
    {},
    { session },
  );
}

export function createEmployeeInvitationRequest(
  body: InitiateEmployeeInvitationRequestBody,
  session: AppSession,
) {
  return callKsm<EmployeeInvitationRequestResponse>(
    "/api/v1/hrm/employee-invitation-requests",
    { method: "POST", body },
    { session },
  );
}

export function markInvitationRequestInvited(
  requestId: string,
  body: { organizationMembershipId?: string | null; hrmEmployeeId?: string | null },
  session: AppSession,
) {
  return callKsm<EmployeeInvitationRequestResponse>(
    `/api/v1/hrm/employee-invitation-requests/${requestId}/mark-invited`,
    { method: "POST", body },
    { session },
  );
}

export function rejectInvitationRequest(
  requestId: string,
  reason: string | undefined,
  session: AppSession,
) {
  return callKsm<EmployeeInvitationRequestResponse>(
    `/api/v1/hrm/employee-invitation-requests/${requestId}/reject`,
    { method: "POST", body: { reason: reason ?? null } },
    { session },
  );
}

export function cancelInvitationRequest(requestId: string, session: AppSession) {
  return callKsm<EmployeeInvitationRequestResponse>(
    `/api/v1/hrm/employee-invitation-requests/${requestId}`,
    { method: "DELETE" },
    { session },
  );
}
