import { describe, expect, it } from "vitest";

import { entitledSlugs, readOnlyPermissions } from "../roles";

const OWNER = ["OWNER", "SUPER_ADMIN#TENANT"];
const rights = ["accounting:post", "hrm:leave:read", "hrm:leave:create", "hrm:employee:create", "hrm:medical:read"];

describe("system administrator", () => {
  it("starts with administration and employee, even with the accounting right", () => {
    expect(entitledSlugs(OWNER, rights)).toEqual(["admin", "employee"]);
    expect(entitledSlugs(["OWNER"], rights)).toEqual(["admin", "employee"]);
  });

  it("gets one more space with the function they gave themselves", () => {
    expect(entitledSlugs([...OWNER, "HR_ADMIN#ORGANIZATION:x"], rights)).toEqual(["admin", "hr-admin", "employee"]);
  });

  it("may only change what the employee role and that function allow", () => {
    expect(readOnlyPermissions(OWNER, rights, ["hrm:leave:create"])).toEqual([
      "accounting:post",
      "hrm:leave:read",
      "hrm:leave:create",
    ]);
  });

  it("sees the medical module only as occupational doctor", () => {
    expect(readOnlyPermissions(OWNER, rights)).not.toContain("hrm:medical:read");
    expect(readOnlyPermissions([...OWNER, "OCCUPATIONAL_DOCTOR"], rights)).toContain("hrm:medical:read");
  });

  it("leaves other accounts unchanged", () => {
    expect(readOnlyPermissions(["HR_ADMIN"], rights)).toEqual(rights);
  });
});
