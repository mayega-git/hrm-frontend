import { beforeEach, describe, expect, it, vi } from "vitest";

import type { LoginResponse, UserOrganizationAccess } from "@ksm/shared/server/ksm/modules/auth";

const logger = vi.hoisted(() => ({ info: vi.fn(), error: vi.fn(), warn: vi.fn() }));

vi.mock("server-only", () => ({}));
vi.mock("@ksm/shared/server/logger", () => ({ logger }));
vi.mock("@ksm/shared/server/ksm/modules/actors", () => ({ getMyBusinessActor: vi.fn() }));

const { buildSession, pickPrimaryOrganization } = await import("../auth-flow");

const org = (organizationId: string, tenantId: string, name: string, roleCodes: string[]): UserOrganizationAccess => ({
  organizationId,
  tenantId,
  organizationName: name,
  roleCodes,
});

const EDUCATION = org("org-edu", "t-edu", "Yowyob Education", ["NEWSLETTER_EDITOR"]);
const JULES = org("org-jules", "t-jules", "JULES&CIE", ["EMPLOYEE"]);

const login = (organizations: UserOrganizationAccess[], authorities: string[] = []): LoginResponse =>
  ({
    id: "u1",
    tenantId: "t-edu",
    actorId: "a1",
    username: "maybalock",
    email: "may@example.test",
    accessToken: "token",
    expiresInSeconds: 900,
    authorities,
    organizations,
  }) as unknown as LoginResponse;

describe("pickPrimaryOrganization", () => {
  it("takes the first organization when nothing was chosen", () => {
    expect(pickPrimaryOrganization([EDUCATION, JULES])).toBe(EDUCATION);
  });

  it("takes the chosen organization even when it is not first", () => {
    expect(pickPrimaryOrganization([EDUCATION, JULES], { organizationId: "org-jules", tenantId: "t-jules" })).toBe(JULES);
  });

  it("falls back to the first organization of the chosen tenant when no organization was chosen", () => {
    expect(pickPrimaryOrganization([EDUCATION, JULES], { tenantId: "t-jules" })).toBe(JULES);
  });

  it("returns nothing when the chosen organization is absent, instead of another one", () => {
    expect(pickPrimaryOrganization([EDUCATION], { organizationId: "org-jules", tenantId: "t-jules" })).toBeUndefined();
  });

  it("returns nothing when no organization belongs to the chosen tenant", () => {
    expect(pickPrimaryOrganization([EDUCATION], { tenantId: "t-jules" })).toBeUndefined();
  });
});

describe("buildSession", () => {
  beforeEach(() => vi.clearAllMocks());

  it("uses the name and roles of the chosen organization, not those of the first one", () => {
    const session = buildSession(login([EDUCATION, JULES]), "t-jules", "org-jules");
    expect(session.workspace).toMatchObject({ tenantId: "t-jules", organizationId: "org-jules", organizationName: "JULES&CIE" });
    expect(session.user.roles).toEqual(["EMPLOYEE"]);
  });

  it("does not borrow the name or roles of another organization when the chosen one is not in the profile", () => {
    const session = buildSession(login([EDUCATION], ["hrm:leave:create#ORGANIZATION:org-jules"]), "t-jules", "org-jules");
    expect(session.workspace?.organizationId).toBe("org-jules");
    expect(session.workspace?.organizationName).toBeUndefined();
    expect(session.user.roles).toEqual([]);
    expect(session.user.permissions).toEqual(["hrm:leave:create#ORGANIZATION:org-jules"]);
    expect(logger.info).toHaveBeenCalledWith(
      expect.objectContaining({ event: "organization_not_in_profile", organizationId: "org-jules" }),
      "auth.organization_not_in_profile",
    );
  });

  it("matches the chosen tenant when the portal sent no organization", () => {
    const session = buildSession(login([EDUCATION, JULES]), "t-jules", undefined);
    expect(session.workspace).toMatchObject({ organizationId: "org-jules", organizationName: "JULES&CIE" });
    expect(session.user.roles).toEqual(["EMPLOYEE"]);
  });

  it("keeps the first organization when no tenant or organization is given", () => {
    const session = buildSession(login([EDUCATION, JULES]));
    expect(session.workspace).toMatchObject({ organizationId: "org-edu", organizationName: "Yowyob Education" });
  });
});
