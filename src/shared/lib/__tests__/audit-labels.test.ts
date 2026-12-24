import { describe, expect, it } from "vitest";

import { describeAuditEntry } from "../audit-labels";
import { entitledSlugs, readOnlyPermissions } from "../roles";

const names = {
  users: new Map([
    ["u1", "admin@example.test"],
    ["u2", "rh@example.test"],
  ]),
  roles: new Map([["r1", "Gestionnaire de paie"]]),
};

describe("audit sentences", () => {
  it("says who removed which role from whom", () => {
    expect(
      describeAuditEntry(
        { action: "ROLE_REVOKED", actorUserId: "u1", payloadSummary: "userId=u2, roleId=r1" },
        names,
      ),
    ).toEqual({
      summary: "Rôle « Gestionnaire de paie » retiré à rh@example.test",
      actorName: "admin@example.test",
    });
  });

  it("never shows a technical code", () => {
    expect(describeAuditEntry({ action: "SOMETHING_NEW" }, names)).toEqual({
      summary: "Action d’administration",
      actorName: "Système",
    });
  });
});

describe("system administrator", () => {
  it("keeps reading and administering, loses every HRM write", () => {
    const rights = ["hrm:leave:read", "hrm:leave:approve", "tenant:admin", "administration:roles:write"];
    expect(readOnlyPermissions(["SUPER_ADMIN#TENANT"], rights)).toEqual([
      "hrm:leave:read",
      "tenant:admin",
      "administration:roles:write",
    ]);
    expect(readOnlyPermissions(["HR_ADMIN"], rights)).toEqual(rights);
    expect(readOnlyPermissions(["SUPER_ADMIN"], ["hrm:medical:read"])).toEqual([]);
    expect(entitledSlugs(["SUPER_ADMIN", "HR_ADMIN", "EMPLOYEE"], rights)).toEqual(["admin", "hr-admin", "employee"]);
  });
});
