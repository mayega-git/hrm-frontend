import { describe, expect, it } from "vitest";

import {
  entitledSlugs,
  normalizeRoleCode,
  resolveCrossAppOrigin,
  resolveLandingDestination,
  roleCodeToSlug,
  roleHomePath,
  roleSlug,
} from "@ksm/shared/lib/roles";

const HR_DIRECTOR_PERMISSIONS = [
  "hrm:budget:create#ORGANIZATION:org-1",
  "hrm:budget:manage#ORGANIZATION:org-1",
  "hrm:budget:read#ORGANIZATION:org-1",
  "hrm:contract:read#ORGANIZATION:org-1",
  "hrm:declaration:read#ORGANIZATION:org-1",
  "hrm:dependent:read#ORGANIZATION:org-1",
  "hrm:employee:read#ORGANIZATION:org-1",
  "hrm:kpi:create#ORGANIZATION:org-1",
  "hrm:kpi:read#ORGANIZATION:org-1",
  "hrm:leave:read#ORGANIZATION:org-1",
  "hrm:medical:fitness#ORGANIZATION:org-1",
  "hrm:onboarding:create#ORGANIZATION:org-1",
  "hrm:onboarding:manage#ORGANIZATION:org-1",
  "hrm:onboarding:read#ORGANIZATION:org-1",
  "hrm:payroll:read#ORGANIZATION:org-1",
  "hrm:recruitment:create#ORGANIZATION:org-1",
  "hrm:recruitment:manage#ORGANIZATION:org-1",
  "hrm:recruitment:read#ORGANIZATION:org-1",
  "hrm:review:create#ORGANIZATION:org-1",
  "hrm:review:manage#ORGANIZATION:org-1",
  "hrm:review:read#ORGANIZATION:org-1",
  "hrm:skill:create#ORGANIZATION:org-1",
  "hrm:skill:read#ORGANIZATION:org-1",
  "hrm:timesheet:read#ORGANIZATION:org-1",
  "hrm:training:create#ORGANIZATION:org-1",
  "hrm:training:manage#ORGANIZATION:org-1",
  "hrm:training:read#ORGANIZATION:org-1",
];

describe("normalizeRoleCode & roleCodeToSlug", () => {
  it("strips scope suffix after the first #", () => {
    expect(normalizeRoleCode("HR_DIRECTOR#ORGANIZATION:1234-abcd")).toBe("HR_DIRECTOR");
    expect(normalizeRoleCode("SUPER_ADMIN#TENANT")).toBe("SUPER_ADMIN");
    expect(normalizeRoleCode("EMPLOYEE#AGENCY:ag-1#EXTRA")).toBe("EMPLOYEE");
    expect(normalizeRoleCode("HR_ADMIN")).toBe("HR_ADMIN");
  });

  it("maps scoped codes to their workspace slug", () => {
    expect(roleCodeToSlug("HR_DIRECTOR#ORGANIZATION:1234-abcd")).toBe("hr-director");
    expect(roleCodeToSlug("SUPER_ADMIN#TENANT")).toBe("admin");
    expect(roleCodeToSlug("EMPLOYEE#ORGANIZATION:1234-abcd")).toBe("employee");
    expect(roleCodeToSlug("ACCOUNTANT#ORGANIZATION:1234-abcd")).toBeUndefined();
  });
});

describe("roleSlug & entitledSlugs", () => {
  it("returns ['hr-director', 'employee'] for HR_DIRECTOR with scope suffix", () => {
    expect(
      entitledSlugs(["HR_DIRECTOR#ORGANIZATION:org-1"], HR_DIRECTOR_PERMISSIONS),
    ).toEqual(["hr-director", "employee"]);

    expect(
      entitledSlugs(
        ["EMPLOYEE#ORGANIZATION:org-1", "HR_DIRECTOR#ORGANIZATION:org-1"],
        HR_DIRECTOR_PERMISSIONS,
      ),
    ).toEqual(["hr-director", "employee"]);

    expect(
      roleSlug(
        ["EMPLOYEE#ORGANIZATION:org-1", "HR_DIRECTOR#ORGANIZATION:org-1"],
        HR_DIRECTOR_PERMISSIONS,
      ),
    ).toBe("hr-director");
  });

  it("maps SUPER_ADMIN#TENANT to admin", () => {
    expect(roleSlug(["SUPER_ADMIN#TENANT"], ["tenant:admin"])).toBe("admin");
  });

  it("keeps permission inference coherent for ACCOUNTANT and RECRUITER with EMPLOYEE", () => {
    expect(
      entitledSlugs(
        ["ACCOUNTANT#ORGANIZATION:org-1", "EMPLOYEE#ORGANIZATION:org-1"],
        ["hrm:payroll:validate#ORGANIZATION:org-1", "accounting:post#ORGANIZATION:org-1"],
      ),
    ).toEqual(["payroll-manager", "employee"]);

    expect(
      entitledSlugs(
        ["RECRUITER#ORGANIZATION:org-1", "EMPLOYEE#ORGANIZATION:org-1"],
        ["hrm:employee:create#ORGANIZATION:org-1", "hrm:recruitment:manage#ORGANIZATION:org-1"],
      ),
    ).toEqual(["hr-admin", "employee"]);
  });

  it("does not broaden plain EMPLOYEE rights", () => {
    expect(
      entitledSlugs(["EMPLOYEE#ORGANIZATION:org-1"], ["hrm:leave:create#ORGANIZATION:org-1"]),
    ).toEqual(["employee"]);
  });

  it("redirects accountant@yowyob.com from HRM (3002) to Payroll app (3001) without 404", () => {
    const roles = ["ACCOUNTANT#ORGANIZATION:00000000-0000-0000-0000-0000000a0002"];
    const permissions = [
      "hrm:employee:read#ORGANIZATION:00000000-0000-0000-0000-0000000a0002",
      "accounting:post#ORGANIZATION:00000000-0000-0000-0000-0000000a0002",
    ];
    expect(roleHomePath(roles, permissions)).toBe("/payroll-manager/dashboard");
    expect(resolveLandingDestination(roles, permissions, false)).toEqual({
      home: "/payroll-manager/dashboard",
      crossApp: true,
    });
    expect(resolveLandingDestination(roles, permissions, true)).toEqual({
      home: "/payroll-manager/dashboard",
      crossApp: false,
    });
    expect(resolveCrossAppOrigin(true, "http://localhost:3002")).toBe("http://localhost:3001");
    expect(resolveCrossAppOrigin(false, "http://localhost:3001")).toBe("http://localhost:3002");
  });
});
