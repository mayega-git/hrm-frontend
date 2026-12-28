import "server-only";

import { HttpError } from "@ksm/shared/lib/types/api";
import type { AppSession } from "@ksm/shared/lib/types/auth";
import { logger } from "@ksm/shared/server/logger";
import { normalizeRoleCode } from "@ksm/shared/lib/roles";
import { assignRole, createRole, listRoles } from "@ksm/shared/server/ksm/modules/admin";
import {
  addDependent,
  cancelEmployeeInvitation,
  checkCnpsAvailability,
  createEmployee,
  createEmployeeInvitationRequest,
  inviteOrganizationEmployee,
  markInvitationRequestInvited,
  type EmployeeInvitationRequestResponse,
  type EmployeeResponse,
  type MobileOperator,
  type PaymentChannel,
} from "@ksm/shared/server/ksm/modules/employees";
import { upsertPersonalInfo } from "@ksm/shared/server/ksm/modules/employee-profile";
import { listDocumentSequences, upsertDocumentSequence } from "@ksm/shared/server/ksm/modules/settings";

const MATRICULE_DOCUMENT_TYPE = "HRM_MATRICULE";
const ALLOWED_BUSINESS_ROLES = new Set(["HR_ADMIN", "HR_DIRECTOR", "MANAGER", "PAYROLL_MANAGER"]);

async function ensureMatriculeSequence(session: AppSession, organizationId: string): Promise<void> {
  try {
    const sequences = await listDocumentSequences(organizationId, session);
    if (sequences.some((s) => s.documentType === MATRICULE_DOCUMENT_TYPE)) return;
    await upsertDocumentSequence(
      {
        organizationId,
        agencyId: null,
        documentType: MATRICULE_DOCUMENT_TYPE,
        prefix: "EMP",
        suffix: null,
        paddingWidth: 6,
        nextNumber: 1,
      },
      session,
    );
    logger.info({ organizationId }, "orchestration.matricule_sequence_provisioned");
  } catch (cause) {
    logger.error(
      { organizationId, cause: String(cause) },
      "orchestration.matricule_sequence_ensure_failed",
    );
  }
}

export type MaritalStatus = "SINGLE" | "MARRIED" | "DIVORCED" | "WIDOWED";

export type CreateEmployeeOrchestratedInput = {
  requestId?: string;
  agencyId?: string | null;
  managerId?: string | null;
  firstName: string;
  lastName: string;
  email: string;
  phoneNumber?: string;
  gender?: string;
  nationality?: string;
  birthDate?: string;
  numCnps: string;
  matricule?: string;
  requestedRoleCode?: string | null;
  categorie: number;
  echelon?: string;
  dateEmbauche: string;
  departmentCode?: string;
  situationMatrimoniale?: MaritalStatus;
  dependents?: Array<{
    prenom: string;
    nom: string;
    dateNaissance: string;
    lienParente: string;
  }>;
  modePaiement?: PaymentChannel;
  compteBancaire?: string;
  numMobileMoney?: string;
  operateurMm?: MobileOperator;
  contractType?: string;
  jobTitle?: string;
  salaireBase?: number;
};

export type InitiateInvitationResult =
  | {
      mode: "PENDING_ADMIN_VALIDATION";
      request: EmployeeInvitationRequestResponse;
    }
  | {
      /** L'email n'a pas de compte Yowyob : rien n'est enregistre, la personne doit creer son compte. */
      mode: "ACCOUNT_NOT_FOUND";
      email: string;
    };

export type ValidatedInviteResult = {
  mode: "INVITED";
  membershipId: string;
  actorId: string;
  employeeId: string;
  matricule: string;
  invitationStatus: string;
  employee: EmployeeResponse;
  /** Role EMPLOYEE porte par l'invitation : le noyau l'attribue quand la personne accepte. */
  invitationRoleId: string;
  warnings: string[];
};

const EMPLOYEE_ROLE_CODE = "EMPLOYEE";

/**
 * Droits de self-service du role EMPLOYEE : ceux de la migration de reference du noyau (V68) et de
 * ses complements (V72 missions, V75 onboarding, V93 formations). Lecture de son propre dossier et
 * creation de ses propres demandes, jamais de validation.
 */
const EMPLOYEE_ROLE_PERMISSIONS = [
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

/**
 * Role EMPLOYEE de l'organisation, a faire porter par l'invitation. Sans `roleId`, le noyau
 * rattache la personne a l'organisation sans aucun role : son jeton n'a alors aucun droit et la
 * connexion echoue. Le noyau ne cree ce role que pour son tenant de demonstration : on le verifie
 * a chaque invitation et on le cree ici, une seule fois par organisation, s'il manque.
 */
async function resolveEmployeeRoleId(session: AppSession): Promise<string> {
  const find = (roles: Awaited<ReturnType<typeof listRoles>>) =>
    roles.find((role) => normalizeRoleCode(role.code) === EMPLOYEE_ROLE_CODE);

  let role = find(await listRoles(session));
  if (!role) {
    try {
      role = await createRole(
        {
          code: EMPLOYEE_ROLE_CODE,
          name: "Employee",
          scopeType: "ORGANIZATION",
          permissions: EMPLOYEE_ROLE_PERMISSIONS,
        },
        session,
      );
      logger.info({ roleId: role.id }, "orchestration.employee_role_created");
    } catch (cause) {
      // Refus du noyau, ou creation concurrente d'une autre invitation : on relit avant de conclure.
      logger.warn({ cause: String(cause) }, "orchestration.employee_role_creation_failed");
      role = find(await listRoles(session));
    }
  }
  if (!role) {
    throw new HttpError({
      status: 409,
      errorCode: "EMPLOYEE_ROLE_MISSING",
      message:
        "Le role EMPLOYEE est introuvable et n'a pas pu etre cree dans l'organisation : l'invitation n'a pas ete envoyee.",
    });
  }
  return role.id;
}

function normalizeBusinessRoleCode(code?: string | null): string | null {
  if (!code) return null;
  const trimmed = code.trim().toUpperCase();
  if (!trimmed || trimmed === "EMPLOYEE") return null;
  if (!ALLOWED_BUSINESS_ROLES.has(trimmed)) {
    throw new HttpError({
      status: 400,
      errorCode: "INVALID_ROLE_CODE",
      message: `Role metier non autorise : ${trimmed}`,
    });
  }
  return trimmed;
}

/**
 * Etape 1 (HR_ADMIN / HR_DIRECTOR) : soumet une demande d'invitation a valider
 * par l'administrateur systeme. Le backend verifie l'unicite CNPS, l'unicite de l'email
 * en attente et la presence d'un compte yowauth existant. Sans compte, le backend repond 200 avec
 * status ACCOUNT_NOT_FOUND (rien n'est enregistre) : ce n'est pas une erreur, voir mode ACCOUNT_NOT_FOUND.
 */
export async function initiateEmployeeInvitationRequest(
  input: CreateEmployeeOrchestratedInput,
  session: AppSession,
): Promise<InitiateInvitationResult> {
  const cnpsNumber = input.numCnps?.trim() ?? "";
  if (!cnpsNumber) {
    throw new HttpError({
      status: 400,
      errorCode: "VALIDATION_ERROR",
      message: "Le numero CNPS est obligatoire.",
    });
  }
  const normalizedRole = normalizeBusinessRoleCode(input.requestedRoleCode);
  const managerId = input.managerId?.trim() || undefined;

  const request = await createEmployeeInvitationRequest(
    {
      agencyId: input.agencyId ?? session.workspace?.agencyId ?? null,
      ...(managerId ? { managerId } : {}),
      email: input.email.trim(),
      firstName: input.firstName.trim(),
      lastName: input.lastName.trim(),
      phoneNumber: input.phoneNumber?.trim() || null,
      cnpsNumber,
      matricule: input.matricule?.trim() || null,
      requestedRoleCode: normalizedRole,
      hireDate: input.dateEmbauche,
      department: input.departmentCode?.trim() || null,
      jobTitle: input.jobTitle?.trim() || null,
      category: String(input.categorie),
      echelon: input.echelon?.trim() || null,
      contractType: input.contractType?.trim() || null,
      baseSalary: typeof input.salaireBase === "number" ? input.salaireBase : null,
      paymentChannel: input.modePaiement ?? null,
      iban: input.compteBancaire?.trim() || null,
      mobileOperator: input.operateurMm ?? null,
      mobileNumber: input.numMobileMoney?.trim() || null,
    },
    session,
  );

  if (request.status === "ACCOUNT_NOT_FOUND") {
    return { mode: "ACCOUNT_NOT_FOUND", email: input.email.trim().toLowerCase() };
  }

  return {
    mode: "PENDING_ADMIN_VALIDATION",
    request,
  };
}

/**
 * Etape 2 (Administrateur systeme / proprietaire d'organisation) : execution en 4 temps :
 *   1. Verification unicite CNPS (checkCnpsAvailability)
 *   2. Envoi invitation organisation (POST /api/employees/invite)
 *   3. Creation fiche employe HRM + enrichissements + roles (EMPLOYEE + au plus 1 fonction metier)
 *   4. En cas d'echec a l'etape 3, annulation compensatoire de l'invitation (DELETE /api/employees/{id})
 */
export async function executeValidatedEmployeeInvite(
  input: CreateEmployeeOrchestratedInput,
  session: AppSession,
): Promise<ValidatedInviteResult> {
  const organizationId = session.workspace?.organizationId;
  if (!organizationId) {
    throw new HttpError({
      status: 400,
      errorCode: "ORGANIZATION_CONTEXT_REQUIRED",
      message: "Aucune organisation active dans la session.",
    });
  }
  const cnpsNumber = input.numCnps?.trim() ?? "";
  if (!cnpsNumber) {
    throw new HttpError({
      status: 400,
      errorCode: "VALIDATION_ERROR",
      message: "Le numero CNPS est obligatoire.",
    });
  }
  const normalizedRole = normalizeBusinessRoleCode(input.requestedRoleCode);
  const warnings: string[] = [];

  // Temps 1 : verification CNPS
  const cnpsAvailable = await checkCnpsAvailability(cnpsNumber, session);
  if (!cnpsAvailable) {
    throw new HttpError({
      status: 409,
      errorCode: "DUPLICATE_CNPS",
      message: "Ce numero CNPS est deja attribue a un employe.",
    });
  }

  // Temps 2 : envoi de l'invitation via organization-core, qui porte le role EMPLOYEE
  const employeeRoleId = await resolveEmployeeRoleId(session);
  const membership = await inviteOrganizationEmployee(
    organizationId,
    {
      email: input.email.trim(),
      roleId: employeeRoleId,
      matricule: input.matricule?.trim() || null,
    },
    session,
  );

  if (!membership.actorId) {
    await cancelEmployeeInvitation(membership.id, session).catch(() => {});
    throw new HttpError({
      status: 409,
      errorCode: "EMPLOYEE_ACCOUNT_REQUIRED",
      message: "Aucun compte yowauth rattache a cet email.",
    });
  }

  // Temps 3 + Temps 4 (compensation si la creation de la fiche HRM echoue)
  let employee: EmployeeResponse;
  try {
    await ensureMatriculeSequence(session, organizationId);
    const managerId = input.managerId?.trim() || undefined;

    employee = await createEmployee(
      {
        actorId: membership.actorId,
        ...(managerId ? { managerId } : {}),
        numCnps: cnpsNumber,
        categorie: input.categorie,
        echelon: input.echelon?.trim() || undefined,
        dateEmbauche: input.dateEmbauche,
        departmentCode: input.departmentCode?.trim() || undefined,
        modePaiement: input.modePaiement,
        compteBancaire: input.compteBancaire?.trim() || undefined,
        numMobileMoney: input.numMobileMoney?.trim() || undefined,
        operateurMm: input.operateurMm,
      },
      session,
    );

    if (input.requestId) {
      await markInvitationRequestInvited(
        input.requestId,
        {
          organizationMembershipId: membership.id,
          hrmEmployeeId: employee.id,
        },
        session,
      );
    }
  } catch (cause) {
    await cancelEmployeeInvitation(membership.id, session).catch((rollbackErr) => {
      logger.error(
        { membershipId: membership.id, cause: String(rollbackErr) },
        "orchestration.invite_rollback_failed",
      );
    });
    throw cause;
  }

  // Enrichissements secondaires (best-effort apres creation HRM validee)
  if (input.situationMatrimoniale || input.phoneNumber || input.email) {
    try {
      await upsertPersonalInfo(
        employee.id,
        {
          situationMatrimoniale: input.situationMatrimoniale,
          telephoneDomicile: input.phoneNumber,
          emailPersonnel: input.email,
        },
        session,
      );
    } catch (cause) {
      warnings.push(`Profil personnel non enregistre : ${cause instanceof Error ? cause.message : String(cause)}`);
    }
  }

  if (input.dependents && input.dependents.length > 0) {
    for (const dep of input.dependents) {
      try {
        await addDependent(employee.id, dep, session);
      } catch (cause) {
        warnings.push(`Ayant droit "${dep.prenom}" non ajoute : ${cause instanceof Error ? cause.message : String(cause)}`);
      }
    }
  }

  // Fonction metier demandee (HR_ADMIN, ...) : le noyau n'attribue qu'un role par invitation (EMPLOYEE),
  // l'attribution directe n'aboutit qu'une fois la personne membre. Au mieux, sinon a faire apres acceptation.
  if (normalizedRole) {
    const pendingBusinessRole = `Fonction ${normalizedRole} a attribuer apres l'acceptation de l'invitation.`;
    if (!membership.userId) {
      warnings.push(pendingBusinessRole);
    } else {
      try {
        const role = (await listRoles(session)).find((r) => normalizeRoleCode(r.code) === normalizedRole);
        if (!role) {
          warnings.push(`Role ${normalizedRole} introuvable dans l'organisation.`);
        } else {
          await assignRole(
            membership.userId,
            {
              roleId: role.id,
              scope: `ORGANIZATION:${organizationId}`,
              scopeType: "ORGANIZATION",
              scopeId: organizationId,
            },
            session,
          );
        }
      } catch {
        warnings.push(pendingBusinessRole);
      }
    }
  }

  return {
    mode: "INVITED",
    membershipId: membership.id,
    actorId: membership.actorId,
    employeeId: employee.id,
    matricule: employee.matricule,
    invitationStatus: membership.status,
    employee,
    invitationRoleId: employeeRoleId,
    warnings,
  };
}
